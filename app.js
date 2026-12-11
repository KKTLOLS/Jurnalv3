/* ============================================================
   Jurnal Barber — logică aplicație
   Toate datele sunt salvate local, pe acest telefon (localStorage).
   ============================================================ */

const STORAGE_KEY = "barberJournalData_v1";

const DEFAULT_DATA = {
  settings: {
    threshold: 200,
    keepUnder: 100,
    percentOver: 50,
    tipsPercent: 100
  },
  services: [
    { id: uid(), name: "Fade", price: 80 },
    { id: uid(), name: "Clasic", price: 70 },
    { id: uid(), name: "Tuns + Barbă", price: 100 }
  ],
  cuts: []
};

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_DATA);
    const parsed = JSON.parse(raw);
    // merge with defaults so new fields never crash old data
    return {
      settings: Object.assign({}, DEFAULT_DATA.settings, parsed.settings || {}),
      services: Array.isArray(parsed.services) ? parsed.services : DEFAULT_DATA.services,
      cuts: Array.isArray(parsed.cuts) ? parsed.cuts : []
    };
  } catch (e) {
    console.error("Eroare la citirea datelor, se pornește curat.", e);
    return structuredClone(DEFAULT_DATA);
  }
}

let DATA = loadData();

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(DATA));
}

/* ---------- Calcul împărțire ---------- */
function calcSplit(price, tips) {
  const { threshold, keepUnder, percentOver, tipsPercent } = DATA.settings;
  price = Number(price) || 0;
  tips = Number(tips) || 0;

  let mineFromService, bossFromService;
  if (price <= threshold) {
    mineFromService = Math.min(price, keepUnder);
    bossFromService = price - mineFromService;
  } else {
    mineFromService = round2(price * (percentOver / 100));
    bossFromService = round2(price - mineFromService);
  }

  const tipsMine = round2(tips * (tipsPercent / 100));
  const tipsBoss = round2(tips - tipsMine);

  const mine = round2(mineFromService + tipsMine);
  const boss = round2(bossFromService + tipsBoss);

  return { mine, boss, total: round2(price + tips) };
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function money(n) {
  n = round2(n || 0);
  const isInt = Math.abs(n - Math.round(n)) < 0.001;
  return (isInt ? Math.round(n) : n.toFixed(2)) + " lei";
}

function todayISO() {
  const d = new Date();
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
function pad(n) { return n < 10 ? "0" + n : "" + n; }

function isoToLabel(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const todayIso = todayISO();
  const yestDate = new Date();
  yestDate.setDate(yestDate.getDate() - 1);
  const yestIso = yestDate.getFullYear() + "-" + pad(yestDate.getMonth() + 1) + "-" + pad(yestDate.getDate());

  if (iso === todayIso) return "Azi";
  if (iso === yestIso) return "Ieri";

  const days = ["Duminică", "Luni", "Marți", "Miercuri", "Joi", "Vineri", "Sâmbătă"];
  const months = ["ian", "feb", "mar", "apr", "mai", "iun", "iul", "aug", "sep", "oct", "nov", "dec"];
  return `${days[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]}`;
}

/* ============================================================
   RENDER: ACASĂ (AZI)
   ============================================================ */
function renderHome() {
  const iso = todayISO();
  const todayCuts = DATA.cuts.filter(c => c.date === iso).sort((a, b) => b.createdAt - a.createdAt);

  let sumServices = 0, sumTips = 0, sumMine = 0, sumBoss = 0;
  todayCuts.forEach(c => {
    sumServices += c.price;
    sumTips += c.tips;
    sumMine += c.mine;
    sumBoss += c.boss;
  });
  const sumTotal = sumServices + sumTips;

  document.getElementById("sumMineToday").textContent = money(sumMine);
  document.getElementById("sumServicesToday").textContent = money(sumServices);
  document.getElementById("sumTipsToday").textContent = money(sumTips);
  document.getElementById("sumTotalToday").textContent = money(sumTotal);
  document.getElementById("sumBossToday").textContent = money(sumBoss);

  const dateEl = document.getElementById("topbarDate");
  dateEl.textContent = isoToLabel(iso) === "Azi"
    ? new Date().toLocaleDateString("ro-RO", { day: "numeric", month: "long" })
    : isoToLabel(iso);

  renderQuickAdd();
  renderCutsList(todayCuts, "cutsListToday", "emptyToday");
}

function renderQuickAdd() {
  const grid = document.getElementById("quickAddGrid");
  grid.innerHTML = "";
  DATA.services.forEach(svc => {
    const btn = document.createElement("button");
    btn.className = "quickadd-btn";
    btn.innerHTML = `<span class="quickadd-btn-name">${escapeHtml(svc.name)}</span>
                      <span class="quickadd-btn-price">${money(svc.price)}</span>`;
    btn.addEventListener("click", () => openCutSheet({ mode: "new", service: svc }));
    grid.appendChild(btn);
  });
  const other = document.createElement("button");
  other.className = "quickadd-btn other";
  other.innerHTML = `<span class="quickadd-btn-name">Alt preț</span>`;
  other.addEventListener("click", () => openCutSheet({ mode: "new", service: null }));
  grid.appendChild(other);
}

function renderCutsList(cuts, listId, emptyId) {
  const list = document.getElementById(listId);
  const empty = document.getElementById(emptyId);
  list.querySelectorAll(".cut-row").forEach(el => el.remove());

  if (cuts.length === 0) {
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  cuts.forEach(cut => {
    const row = document.createElement("div");
    row.className = "cut-row";
    const time = new Date(cut.createdAt).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
    const subParts = [money(cut.price)];
    if (cut.tips > 0) subParts.push(`+ ${money(cut.tips)} tips`);
    row.innerHTML = `
      <div class="cut-row-left">
        <span class="cut-row-name">${escapeHtml(cut.serviceName)}</span>
        <span class="cut-row-sub">${subParts.join(" ")}</span>
      </div>
      <div class="cut-row-right">
        <div class="cut-row-mine">${money(cut.mine)}</div>
        <div class="cut-row-time">${time}</div>
      </div>`;
    row.addEventListener("click", () => openCutSheet({ mode: "edit", cut }));
    list.appendChild(row);
  });
}

/* ============================================================
   RENDER: ISTORIC
   ============================================================ */
function renderIstoric() {
  const container = document.getElementById("istoricList");
  const empty = document.getElementById("emptyIstoric");
  container.innerHTML = "";

  if (DATA.cuts.length === 0) {
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  const byDate = {};
  DATA.cuts.forEach(c => {
    (byDate[c.date] = byDate[c.date] || []).push(c);
  });
  const dates = Object.keys(byDate).sort((a, b) => b.localeCompare(a));

  dates.forEach(iso => {
    const cuts = byDate[iso].sort((a, b) => b.createdAt - a.createdAt);
    let mine = 0;
    cuts.forEach(c => mine += c.mine);

    const group = document.createElement("div");
    group.className = "day-group";

    const header = document.createElement("div");
    header.className = "day-header";
    header.innerHTML = `<span class="day-header-date">${isoToLabel(iso)}</span>
                         <span class="day-header-total">Tu: ${money(mine)}</span>`;
    group.appendChild(header);

    const listWrap = document.createElement("div");
    listWrap.className = "cuts-list";
    listWrap.id = "istoric-day-" + iso;
    group.appendChild(listWrap);

    container.appendChild(group);

    cuts.forEach(cut => {
      const row = document.createElement("div");
      row.className = "cut-row";
      const time = new Date(cut.createdAt).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
      const subParts = [money(cut.price)];
      if (cut.tips > 0) subParts.push(`+ ${money(cut.tips)} tips`);
      row.innerHTML = `
        <div class="cut-row-left">
          <span class="cut-row-name">${escapeHtml(cut.serviceName)}</span>
          <span class="cut-row-sub">${subParts.join(" ")}</span>
        </div>
        <div class="cut-row-right">
          <div class="cut-row-mine">${money(cut.mine)}</div>
          <div class="cut-row-time">${time}</div>
        </div>`;
      row.addEventListener("click", () => openCutSheet({ mode: "edit", cut }));
      listWrap.appendChild(row);
    });
  });
}

/* ============================================================
   RENDER: PROFIL
   ============================================================ */
function renderProfil() {
  const list = document.getElementById("servicesList");
  list.innerHTML = "";
  DATA.services.forEach(svc => {
    const row = document.createElement("div");
    row.className = "service-row";
    row.innerHTML = `<span class="service-row-name">${escapeHtml(svc.name)}</span>
                      <span class="service-row-price">${money(svc.price)}</span>`;
    row.addEventListener("click", () => openServiceSheet(svc));
    list.appendChild(row);
  });

  document.getElementById("cfgThreshold").value = DATA.settings.threshold;
  document.getElementById("cfgKeepUnder").value = DATA.settings.keepUnder;
  document.getElementById("cfgPercentOver").value = DATA.settings.percentOver;
  document.getElementById("cfgTipsPercent").value = DATA.settings.tipsPercent;

  renderRulePreview();
}

function renderRulePreview() {
  const s = DATA.settings;
  document.getElementById("rulePreview").textContent =
    `Până la ${s.threshold} lei păstrezi ${s.keepUnder} lei, restul e al șefului. ` +
    `Peste ${s.threshold} lei împărțiți ${s.percentOver}% / ${100 - s.percentOver}%. ` +
    `Din tips păstrezi ${s.tipsPercent}%.`;
}

/* ============================================================
   SHEET: ADAUGĂ / EDITEAZĂ TUNS
   ============================================================ */
let sheetState = { mode: "new", cutId: null };

function openCutSheet({ mode, service = null, cut = null }) {
  sheetState = { mode, cutId: cut ? cut.id : null };

  const nameInput = document.getElementById("sheetServiceName");
  const priceInput = document.getElementById("sheetPrice");
  const tipsInput = document.getElementById("sheetTips");
  const deleteBtn = document.getElementById("btnDeleteCut");

  if (mode === "new") {
    nameInput.value = service ? service.name : "";
    nameInput.readOnly = !!service;
    priceInput.value = service ? service.price : 0;
    tipsInput.value = 0;
    deleteBtn.hidden = true;
  } else {
    nameInput.value = cut.serviceName;
    nameInput.readOnly = false;
    priceInput.value = cut.price;
    tipsInput.value = cut.tips;
    deleteBtn.hidden = false;
  }

  setActiveChip(Number(tipsInput.value));
  updateSheetPreview();
  document.getElementById("sheetOverlay").hidden = false;
  if (!nameInput.readOnly && mode === "new") {
    setTimeout(() => priceInput.focus(), 50);
  }
}

function closeCutSheet() {
  document.getElementById("sheetOverlay").hidden = true;
}

function updateSheetPreview() {
  const price = Number(document.getElementById("sheetPrice").value) || 0;
  const tips = Number(document.getElementById("sheetTips").value) || 0;
  const { mine, boss, total } = calcSplit(price, tips);
  document.getElementById("previewTotal").textContent = money(total);
  document.getElementById("previewMine").textContent = money(mine);
  document.getElementById("previewBoss").textContent = money(boss);
}

function setActiveChip(tipValue) {
  document.querySelectorAll("#tipChips .chip").forEach(chip => {
    chip.classList.toggle("active", Number(chip.dataset.tip) === tipValue);
  });
}

function saveCutFromSheet() {
  const name = document.getElementById("sheetServiceName").value.trim() || "Tuns";
  const price = Number(document.getElementById("sheetPrice").value) || 0;
  const tips = Number(document.getElementById("sheetTips").value) || 0;
  const { mine, boss } = calcSplit(price, tips);

  if (sheetState.mode === "new") {
    DATA.cuts.push({
      id: uid(),
      date: todayISO(),
      createdAt: Date.now(),
      serviceName: name,
      price, tips, mine, boss
    });
  } else {
    const cut = DATA.cuts.find(c => c.id === sheetState.cutId);
    if (cut) {
      cut.serviceName = name;
      cut.price = price;
      cut.tips = tips;
      cut.mine = mine;
      cut.boss = boss;
    }
  }
  saveData();
  closeCutSheet();
  renderAll();
  showToast("Salvat");
}

function deleteCutFromSheet() {
  DATA.cuts = DATA.cuts.filter(c => c.id !== sheetState.cutId);
  saveData();
  closeCutSheet();
  renderAll();
  showToast("Șters");
}

/* ============================================================
   SHEET: SERVICII (PROFIL)
   ============================================================ */
let serviceSheetState = { serviceId: null };

function openServiceSheet(svc = null) {
  serviceSheetState.serviceId = svc ? svc.id : null;
  document.getElementById("svcName").value = svc ? svc.name : "";
  document.getElementById("svcPrice").value = svc ? svc.price : "";
  document.getElementById("btnDeleteService").hidden = !svc;
  document.getElementById("serviceSheetOverlay").hidden = false;
}
function closeServiceSheet() {
  document.getElementById("serviceSheetOverlay").hidden = true;
}
function saveServiceFromSheet() {
  const name = document.getElementById("svcName").value.trim();
  const price = Number(document.getElementById("svcPrice").value) || 0;
  if (!name) { showToast("Introdu un nume"); return; }

  if (serviceSheetState.serviceId) {
    const svc = DATA.services.find(s => s.id === serviceSheetState.serviceId);
    if (svc) { svc.name = name; svc.price = price; }
  } else {
    DATA.services.push({ id: uid(), name, price });
  }
  saveData();
  closeServiceSheet();
  renderAll();
  showToast("Salvat");
}
function deleteServiceFromSheet() {
  DATA.services = DATA.services.filter(s => s.id !== serviceSheetState.serviceId);
  saveData();
  closeServiceSheet();
  renderAll();
  showToast("Șters");
}

/* ============================================================
   TAB NAVIGATION
   ============================================================ */
function switchTab(tab) {
  document.querySelectorAll(".screen").forEach(s => s.hidden = true);
  document.getElementById("screen-" + tab).hidden = false;
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));

  const titles = { azi: "Azi", istoric: "Istoric", profil: "Profil" };
  document.getElementById("topbarTitle").textContent = titles[tab];
  document.getElementById("topbarDate").textContent =
    tab === "azi" ? new Date().toLocaleDateString("ro-RO", { day: "numeric", month: "long" }) : "";

  if (tab === "istoric") renderIstoric();
  if (tab === "profil") renderProfil();
}

/* ============================================================
   UTIL
   ============================================================ */
function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 1400);
}

function renderAll() {
  renderHome();
  const activeTab = document.querySelector(".tab-btn.active")?.dataset.tab || "azi";
  if (activeTab === "istoric") renderIstoric();
  if (activeTab === "profil") renderProfil();
}

/* ============================================================
   EXPORT / IMPORT / RESET
   ============================================================ */
function exportData() {
  const blob = new Blob([JSON.stringify(DATA, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `jurnal-barber-backup-${todayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function importDataFromFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!parsed || !Array.isArray(parsed.cuts) || !Array.isArray(parsed.services)) {
        throw new Error("Format invalid");
      }
      DATA = {
        settings: Object.assign({}, DEFAULT_DATA.settings, parsed.settings || {}),
        services: parsed.services,
        cuts: parsed.cuts
      };
      saveData();
      renderAll();
      showToast("Date importate");
    } catch (e) {
      alert("Fișierul nu poate fi importat. Verifică dacă este un backup valid.");
    }
  };
  reader.readAsText(file);
}

/* ============================================================
   EVENT WIRING
   ============================================================ */
document.addEventListener("DOMContentLoaded", () => {
  renderHome();

  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  // Cut sheet
  document.getElementById("sheetPrice").addEventListener("input", updateSheetPreview);
  document.getElementById("sheetTips").addEventListener("input", () => {
    setActiveChip(Number(document.getElementById("sheetTips").value));
    updateSheetPreview();
  });
  document.querySelectorAll("#tipChips .chip").forEach(chip => {
    chip.addEventListener("click", () => {
      document.getElementById("sheetTips").value = chip.dataset.tip;
      setActiveChip(Number(chip.dataset.tip));
      updateSheetPreview();
    });
  });
  document.getElementById("priceMinus").addEventListener("click", () => {
    const input = document.getElementById("sheetPrice");
    input.value = Math.max(0, (Number(input.value) || 0) - 5);
    updateSheetPreview();
  });
  document.getElementById("pricePlus").addEventListener("click", () => {
    const input = document.getElementById("sheetPrice");
    input.value = (Number(input.value) || 0) + 5;
    updateSheetPreview();
  });
  document.getElementById("btnSaveCut").addEventListener("click", saveCutFromSheet);
  document.getElementById("btnDeleteCut").addEventListener("click", deleteCutFromSheet);
  document.getElementById("btnCancelSheet").addEventListener("click", closeCutSheet);
  document.getElementById("sheetOverlay").addEventListener("click", (e) => {
    if (e.target.id === "sheetOverlay") closeCutSheet();
  });

  // Service sheet
  document.getElementById("btnAddService").addEventListener("click", () => openServiceSheet(null));
  document.getElementById("btnSaveService").addEventListener("click", saveServiceFromSheet);
  document.getElementById("btnDeleteService").addEventListener("click", deleteServiceFromSheet);
  document.getElementById("btnCancelServiceSheet").addEventListener("click", closeServiceSheet);
  document.getElementById("serviceSheetOverlay").addEventListener("click", (e) => {
    if (e.target.id === "serviceSheetOverlay") closeServiceSheet();
  });

  // Settings inputs
  const settingsMap = {
    cfgThreshold: "threshold",
    cfgKeepUnder: "keepUnder",
    cfgPercentOver: "percentOver",
    cfgTipsPercent: "tipsPercent"
  };
  Object.entries(settingsMap).forEach(([elId, key]) => {
    document.getElementById(elId).addEventListener("change", (e) => {
      const val = Number(e.target.value);
      DATA.settings[key] = isNaN(val) ? DATA.settings[key] : val;
      saveData();
      renderRulePreview();
    });
  });

  // Data management
  document.getElementById("btnExport").addEventListener("click", exportData);
  document.getElementById("btnImport").addEventListener("click", () => {
    document.getElementById("importFile").click();
  });
  document.getElementById("importFile").addEventListener("change", (e) => {
    if (e.target.files[0]) importDataFromFile(e.target.files[0]);
    e.target.value = "";
  });
  document.getElementById("btnReset").addEventListener("click", () => {
    if (confirm("Ștergi toate datele de pe acest telefon? Nu se poate anula.")) {
      DATA = structuredClone(DEFAULT_DATA);
      saveData();
      renderAll();
      showToast("Toate datele au fost șterse");
    }
  });
});

/* ============================================================
   SERVICE WORKER (offline)
   ============================================================ */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(err => {
      console.warn("Service worker nu a putut fi înregistrat:", err);
    });
  });
}
