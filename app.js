/* Jurnal Barber — datele sunt salvate local pe telefon (localStorage). */
const STORAGE_KEY = "barberJournalData_v1";

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

const DEFAULT_DATA = {
  settings: { threshold: 200, keepUnder: 100, percentOver: 50, tipsPercent: 100 },
  services: [
    { id: uid(), name: "Fade", price: 80 },
    { id: uid(), name: "Clasic", price: 70 },
    { id: uid(), name: "Tuns + Barbă", price: 100 }
  ],
  cuts: []
};

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_DATA);
    const p = JSON.parse(raw);
    return {
      settings: Object.assign({}, DEFAULT_DATA.settings, p.settings || {}),
      services: Array.isArray(p.services) ? p.services : DEFAULT_DATA.services,
      cuts: Array.isArray(p.cuts) ? p.cuts : []
    };
  } catch (e) { return structuredClone(DEFAULT_DATA); }
}
let DATA = loadData();
function saveData() { localStorage.setItem(STORAGE_KEY, JSON.stringify(DATA)); }

/* ---------- Calcul ---------- */
function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
function calcSplit(price, tips) {
  const { threshold, keepUnder, percentOver, tipsPercent } = DATA.settings;
  price = Number(price) || 0; tips = Number(tips) || 0;
  let mineSvc, bossSvc;
  if (price <= threshold) { mineSvc = Math.min(price, keepUnder); bossSvc = price - mineSvc; }
  else { mineSvc = round2(price * (percentOver / 100)); bossSvc = round2(price - mineSvc); }
  const tipsMine = round2(tips * (tipsPercent / 100));
  const tipsBoss = round2(tips - tipsMine);
  return { mine: round2(mineSvc + tipsMine), boss: round2(bossSvc + tipsBoss), total: round2(price + tips) };
}
function money(n) {
  n = round2(n || 0);
  return (Math.abs(n - Math.round(n)) < 0.001 ? Math.round(n) : n.toFixed(2)) + " lei";
}
function pad(n) { return n < 10 ? "0" + n : "" + n; }
function dateToISO(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function todayISO() { return dateToISO(new Date()); }
function isoToLabel(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const yest = new Date(); yest.setDate(yest.getDate() - 1);
  if (iso === todayISO()) return "Azi";
  if (iso === dateToISO(yest)) return "Ieri";
  const days = ["Duminică","Luni","Marți","Miercuri","Joi","Vineri","Sâmbătă"];
  const months = ["ian","feb","mar","apr","mai","iun","iul","aug","sep","oct","nov","dec"];
  return `${days[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]}`;
}
function escapeHtml(s) { const d = document.createElement("div"); d.textContent = s; return d.innerHTML; }
function timeOf(cut) { return new Date(cut.createdAt).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" }); }

function cutRow(cut) {
  const row = document.createElement("div");
  row.className = "cut-row";
  const sub = [money(cut.price)];
  if (cut.tips > 0) sub.push(`+ ${money(cut.tips)} tips`);
  row.innerHTML = `
    <div class="cut-row-left">
      <span class="cut-row-name">${escapeHtml(cut.serviceName)}</span>
      <span class="cut-row-sub">${sub.join(" ")}</span>
    </div>
    <div class="cut-row-right">
      <div class="cut-row-mine">${money(cut.mine)}</div>
      <div class="cut-row-time">${timeOf(cut)}</div>
    </div>`;
  row.addEventListener("click", () => openCutSheet({ mode: "edit", cut }));
  return row;
}

/* ---------- AZI ---------- */
function renderHome() {
  const iso = todayISO();
  const cuts = DATA.cuts.filter(c => c.date === iso).sort((a, b) => b.createdAt - a.createdAt);
  let sv = 0, tp = 0, mi = 0, bo = 0;
  cuts.forEach(c => { sv += c.price; tp += c.tips; mi += c.mine; bo += c.boss; });
  document.getElementById("sumMineToday").textContent = money(mi);
  document.getElementById("sumServicesToday").textContent = money(sv);
  document.getElementById("sumTipsToday").textContent = money(tp);
  document.getElementById("sumTotalToday").textContent = money(sv + tp);
  document.getElementById("sumBossToday").textContent = money(bo);

  const grid = document.getElementById("quickAddGrid");
  grid.innerHTML = "";
  DATA.services.forEach(svc => {
    const b = document.createElement("button");
    b.className = "quickadd-btn";
    b.innerHTML = `<span class="quickadd-btn-name">${escapeHtml(svc.name)}</span><span class="quickadd-btn-price">${money(svc.price)}</span>`;
    b.addEventListener("click", () => openCutSheet({ mode: "new", service: svc }));
    grid.appendChild(b);
  });
  const other = document.createElement("button");
  other.className = "quickadd-btn other";
  other.innerHTML = `<span class="quickadd-btn-name">Alt preț</span>`;
  other.addEventListener("click", () => openCutSheet({ mode: "new", service: null }));
  grid.appendChild(other);

  const list = document.getElementById("cutsListToday");
  list.querySelectorAll(".cut-row").forEach(el => el.remove());
  document.getElementById("emptyToday").hidden = cuts.length > 0;
  cuts.forEach(c => list.appendChild(cutRow(c)));
}

/* ---------- ISTORIC (cu selector de lună) ---------- */
function currentMonthKey() { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1); }
let istoricMonth = currentMonthKey();
function shiftMonth(key, delta) {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return d.getFullYear() + "-" + pad(d.getMonth() + 1);
}
function monthLabel(key) {
  const [y, m] = key.split("-").map(Number);
  const names = ["ianuarie","februarie","martie","aprilie","mai","iunie","iulie","august","septembrie","octombrie","noiembrie","decembrie"];
  return names[m - 1] + " " + y;
}

let istoricDay = null; // "YYYY-MM-DD" sau null (= toată luna)

function renderCalendar(monthCuts) {
  const grid = document.getElementById("calGrid");
  grid.innerHTML = "";
  const [y, m] = istoricMonth.split("-").map(Number);
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7; // luni = 0
  const daysInMonth = new Date(y, m, 0).getDate();
  const withCuts = new Set(monthCuts.map(c => c.date));
  const today = todayISO();

  for (let i = 0; i < offset; i++) {
    const b = document.createElement("button");
    b.className = "cal-day empty"; b.disabled = true;
    grid.appendChild(b);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = istoricMonth + "-" + pad(d);
    const b = document.createElement("button");
    b.className = "cal-day";
    if (iso === today) b.classList.add("today");
    if (iso === istoricDay) b.classList.add("selected");
    if (iso > today) { b.classList.add("future"); b.disabled = true; }
    b.innerHTML = `<span>${d}</span><span class="cal-dot ${withCuts.has(iso) ? "" : "none"}"></span>`;
    b.addEventListener("click", () => {
      istoricDay = (istoricDay === iso) ? null : iso;
      renderIstoric();
    });
    grid.appendChild(b);
  }
}

function summaryHtml(label, cuts) {
  let sv = 0, tp = 0, mi = 0, bo = 0;
  cuts.forEach(c => { sv += c.price; tp += c.tips; mi += c.mine; bo += c.boss; });
  return `
    <div class="summary-hero" style="grid-column: 1 / -1; margin-bottom: 4px;">
      <span class="summary-hero-label">${label}</span>
      <span class="summary-hero-value">${money(mi)}</span>
    </div>
    <div class="summary-item"><span class="summary-item-label">Tunsuri (${cuts.length})</span><span class="summary-item-value">${money(sv)}</span></div>
    <div class="summary-item"><span class="summary-item-label">Tips</span><span class="summary-item-value">${money(tp)}</span></div>
    <div class="summary-item"><span class="summary-item-label">Total</span><span class="summary-item-value">${money(sv + tp)}</span></div>
    <div class="summary-item"><span class="summary-item-label">Șef</span><span class="summary-item-value">${money(bo)}</span></div>`;
}

function renderIstoric() {
  const container = document.getElementById("istoricList");
  const empty = document.getElementById("emptyIstoric");
  container.innerHTML = "";
  document.getElementById("monthLabel").textContent = monthLabel(istoricMonth);
  document.getElementById("monthNext").disabled = istoricMonth >= currentMonthKey();

  // ziua selectată trebuie să fie din luna afișată
  if (istoricDay && !istoricDay.startsWith(istoricMonth)) istoricDay = null;

  const monthCuts = DATA.cuts.filter(c => c.date.startsWith(istoricMonth));
  renderCalendar(monthCuts);

  const shown = istoricDay ? monthCuts.filter(c => c.date === istoricDay) : monthCuts;
  const label = istoricDay
    ? "Al tău · " + isoToLabel(istoricDay)
    : "Al tău în " + monthLabel(istoricMonth);
  document.getElementById("monthSummary").innerHTML = summaryHtml(label, shown);

  empty.textContent = istoricDay ? "Niciun tuns în această zi." : "Niciun tuns înregistrat în această lună.";
  empty.hidden = shown.length > 0;
  if (shown.length === 0) return;

  const byDate = {};
  shown.forEach(c => (byDate[c.date] = byDate[c.date] || []).push(c));
  Object.keys(byDate).sort((a, b) => b.localeCompare(a)).forEach(iso => {
    const cuts = byDate[iso].sort((a, b) => b.createdAt - a.createdAt);
    const dayMine = cuts.reduce((s, c) => s + c.mine, 0);
    const group = document.createElement("div");
    group.className = "day-group";
    if (!istoricDay) {
      group.innerHTML = `<div class="day-header"><span class="day-header-date">${isoToLabel(iso)}</span><span class="day-header-total">Tu: ${money(dayMine)}</span></div>`;
    }
    const wrap = document.createElement("div");
    wrap.className = "cuts-list";
    cuts.forEach(c => wrap.appendChild(cutRow(c)));
    group.appendChild(wrap);
    container.appendChild(group);
  });
}

/* ---------- PROFIL ---------- */
function renderProfil() {
  const list = document.getElementById("servicesList");
  list.innerHTML = "";
  DATA.services.forEach(svc => {
    const row = document.createElement("div");
    row.className = "service-row";
    row.innerHTML = `<span class="service-row-name">${escapeHtml(svc.name)}</span><span class="service-row-price">${money(svc.price)}</span>`;
    row.addEventListener("click", () => openServiceSheet(svc));
    list.appendChild(row);
  });
  const s = DATA.settings;
  document.getElementById("cfgThreshold").value = s.threshold;
  document.getElementById("cfgKeepUnder").value = s.keepUnder;
  document.getElementById("cfgPercentOver").value = s.percentOver;
  document.getElementById("cfgTipsPercent").value = s.tipsPercent;
  renderRulePreview();
}
function renderRulePreview() {
  const s = DATA.settings;
  document.getElementById("rulePreview").textContent =
    `Până la ${s.threshold} lei păstrezi ${s.keepUnder} lei, restul e al șefului. ` +
    `Peste ${s.threshold} lei împărțiți ${s.percentOver}% / ${100 - s.percentOver}%. ` +
    `Din tips păstrezi ${s.tipsPercent}%.`;
}

/* ---------- SHEET TUNS ---------- */
let sheetState = { mode: "new", cutId: null };
function openCutSheet({ mode, service = null, cut = null }) {
  sheetState = { mode, cutId: cut ? cut.id : null };
  const name = document.getElementById("sheetServiceName");
  const price = document.getElementById("sheetPrice");
  const tips = document.getElementById("sheetTips");
  if (mode === "new") {
    name.value = service ? service.name : "";
    price.value = service ? service.price : 0;
    tips.value = 0;
    document.getElementById("btnDeleteCut").hidden = true;
  } else {
    name.value = cut.serviceName; price.value = cut.price; tips.value = cut.tips;
    document.getElementById("btnDeleteCut").hidden = false;
  }
  setActiveChip(Number(tips.value));
  updateSheetPreview();
  document.getElementById("sheetOverlay").hidden = false;
}
function closeCutSheet() { document.getElementById("sheetOverlay").hidden = true; }
function updateSheetPreview() {
  const { mine, boss, total } = calcSplit(document.getElementById("sheetPrice").value, document.getElementById("sheetTips").value);
  document.getElementById("previewTotal").textContent = money(total);
  document.getElementById("previewMine").textContent = money(mine);
  document.getElementById("previewBoss").textContent = money(boss);
}
function setActiveChip(v) {
  document.querySelectorAll("#tipChips .chip").forEach(c => c.classList.toggle("active", Number(c.dataset.tip) === v));
}
function saveCutFromSheet() {
  const name = document.getElementById("sheetServiceName").value.trim() || "Tuns";
  const price = Number(document.getElementById("sheetPrice").value) || 0;
  const tips = Number(document.getElementById("sheetTips").value) || 0;
  const { mine, boss } = calcSplit(price, tips);
  if (sheetState.mode === "new") {
    DATA.cuts.push({ id: uid(), date: todayISO(), createdAt: Date.now(), serviceName: name, price, tips, mine, boss });
  } else {
    const c = DATA.cuts.find(x => x.id === sheetState.cutId);
    if (c) Object.assign(c, { serviceName: name, price, tips, mine, boss });
  }
  saveData(); closeCutSheet(); renderAll(); showToast("Salvat");
}
function deleteCutFromSheet() {
  DATA.cuts = DATA.cuts.filter(c => c.id !== sheetState.cutId);
  saveData(); closeCutSheet(); renderAll(); showToast("Șters");
}

/* ---------- SHEET SERVICIU ---------- */
let serviceSheetId = null;
function openServiceSheet(svc = null) {
  serviceSheetId = svc ? svc.id : null;
  document.getElementById("svcName").value = svc ? svc.name : "";
  document.getElementById("svcPrice").value = svc ? svc.price : "";
  document.getElementById("btnDeleteService").hidden = !svc;
  document.getElementById("serviceSheetOverlay").hidden = false;
}
function closeServiceSheet() { document.getElementById("serviceSheetOverlay").hidden = true; }
function saveServiceFromSheet() {
  const name = document.getElementById("svcName").value.trim();
  const price = Number(document.getElementById("svcPrice").value) || 0;
  if (!name) { showToast("Introdu un nume"); return; }
  if (serviceSheetId) {
    const s = DATA.services.find(x => x.id === serviceSheetId);
    if (s) { s.name = name; s.price = price; }
  } else DATA.services.push({ id: uid(), name, price });
  saveData(); closeServiceSheet(); renderAll(); showToast("Salvat");
}
function deleteServiceFromSheet() {
  DATA.services = DATA.services.filter(s => s.id !== serviceSheetId);
  saveData(); closeServiceSheet(); renderAll(); showToast("Șters");
}

/* ---------- NAV / UTIL ---------- */
function switchTab(tab) {
  document.querySelectorAll(".screen").forEach(s => s.hidden = true);
  document.getElementById("screen-" + tab).hidden = false;
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  document.getElementById("topbarTitle").textContent = { azi: "Azi", istoric: "Istoric", profil: "Profil" }[tab];
  document.getElementById("topbarDate").textContent = tab === "azi" ? new Date().toLocaleDateString("ro-RO", { day: "numeric", month: "long" }) : "";
  if (tab === "istoric") renderIstoric();
  if (tab === "profil") renderProfil();
}
let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 1400);
}
function renderAll() {
  renderHome();
  const t = document.querySelector(".tab-btn.active")?.dataset.tab;
  if (t === "istoric") renderIstoric();
  if (t === "profil") renderProfil();
}

/* ---------- EXPORT / IMPORT ---------- */
function exportData() {
  const blob = new Blob([JSON.stringify(DATA, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `jurnal-barber-backup-${todayISO()}.json`;
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}
function importDataFromFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const p = JSON.parse(reader.result);
      if (!p || !Array.isArray(p.cuts) || !Array.isArray(p.services)) throw new Error("invalid");
      DATA = { settings: Object.assign({}, DEFAULT_DATA.settings, p.settings || {}), services: p.services, cuts: p.cuts };
      saveData(); renderAll(); showToast("Date importate");
    } catch (e) { alert("Fișierul nu poate fi importat. Verifică dacă este un backup valid."); }
  };
  reader.readAsText(file);
}

/* ---------- INIT ---------- */
document.addEventListener("DOMContentLoaded", () => {
  renderHome();
  document.querySelectorAll(".tab-btn").forEach(b => b.addEventListener("click", () => switchTab(b.dataset.tab)));

  document.getElementById("monthPrev").addEventListener("click", () => { istoricMonth = shiftMonth(istoricMonth, -1); istoricDay = null; renderIstoric(); });
  document.getElementById("monthNext").addEventListener("click", () => {
    if (istoricMonth < currentMonthKey()) { istoricMonth = shiftMonth(istoricMonth, 1); istoricDay = null; renderIstoric(); }
  });

  document.getElementById("sheetPrice").addEventListener("input", updateSheetPreview);
  document.getElementById("sheetTips").addEventListener("input", () => {
    setActiveChip(Number(document.getElementById("sheetTips").value)); updateSheetPreview();
  });
  document.querySelectorAll("#tipChips .chip").forEach(chip => chip.addEventListener("click", () => {
    document.getElementById("sheetTips").value = chip.dataset.tip;
    setActiveChip(Number(chip.dataset.tip)); updateSheetPreview();
  }));
  document.getElementById("priceMinus").addEventListener("click", () => {
    const i = document.getElementById("sheetPrice"); i.value = Math.max(0, (Number(i.value) || 0) - 5); updateSheetPreview();
  });
  document.getElementById("pricePlus").addEventListener("click", () => {
    const i = document.getElementById("sheetPrice"); i.value = (Number(i.value) || 0) + 5; updateSheetPreview();
  });
  document.getElementById("btnSaveCut").addEventListener("click", saveCutFromSheet);
  document.getElementById("btnDeleteCut").addEventListener("click", deleteCutFromSheet);
  document.getElementById("btnCancelSheet").addEventListener("click", closeCutSheet);
  document.getElementById("sheetOverlay").addEventListener("click", e => { if (e.target.id === "sheetOverlay") closeCutSheet(); });

  document.getElementById("btnAddService").addEventListener("click", () => openServiceSheet(null));
  document.getElementById("btnSaveService").addEventListener("click", saveServiceFromSheet);
  document.getElementById("btnDeleteService").addEventListener("click", deleteServiceFromSheet);
  document.getElementById("btnCancelServiceSheet").addEventListener("click", closeServiceSheet);
  document.getElementById("serviceSheetOverlay").addEventListener("click", e => { if (e.target.id === "serviceSheetOverlay") closeServiceSheet(); });

  const map = { cfgThreshold: "threshold", cfgKeepUnder: "keepUnder", cfgPercentOver: "percentOver", cfgTipsPercent: "tipsPercent" };
  Object.entries(map).forEach(([id, key]) => document.getElementById(id).addEventListener("change", e => {
    const v = Number(e.target.value);
    if (!isNaN(v)) DATA.settings[key] = v;
    saveData(); renderRulePreview();
  }));

  document.getElementById("btnExport").addEventListener("click", exportData);
  document.getElementById("btnImport").addEventListener("click", () => document.getElementById("importFile").click());
  document.getElementById("importFile").addEventListener("change", e => {
    if (e.target.files[0]) importDataFromFile(e.target.files[0]);
    e.target.value = "";
  });
  document.getElementById("btnReset").addEventListener("click", () => {
    if (confirm("Ștergi toate datele de pe acest telefon? Nu se poate anula.")) {
      DATA = structuredClone(DEFAULT_DATA); saveData(); renderAll(); showToast("Toate datele au fost șterse");
    }
  });
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
