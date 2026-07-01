/**
 * js/main.js
 * ==========
 * Homepage & shared nav logic.
 * Drives: terminal feed, unit cards, live stats, nav scroll.
 */

// ── Nav scroll effect ──────────────────────────────────────────────────────────
const nav = document.getElementById("nav");
window.addEventListener("scroll", () => {
  nav && nav.classList.toggle("scrolled", window.scrollY > 40);
});

// ── Mobile hamburger ───────────────────────────────────────────────────────────
const hamburger = document.getElementById("hamburger");
hamburger && hamburger.addEventListener("click", () => {
  const links = document.querySelector(".nav-links");
  links && links.classList.toggle("open");
});

// ── Unit card data map ─────────────────────────────────────────────────────────
const CARD_IDS = {
  "Reactor Unit":  { temp:"rv-temp", pres:"rv-pres", ph:"rv-ph", flow:"rv-flow", status:"rs-reactor"  },
  "Boiler Unit":   { temp:"bv-temp", pres:"bv-pres", ph:"bv-ph", flow:"bv-flow", status:"rs-boiler"   },
  "Cooling Unit":  { temp:"cv-temp", pres:"cv-pres", ph:"cv-ph", flow:"cv-flow", status:"rs-cooling"  },
  "Storage Tank":  { temp:"sv-temp", pres:"sv-pres", ph:"sv-ph", flow:"sv-flow", status:"rs-storage"  },
};

// ── Terminal feed ──────────────────────────────────────────────────────────────
const termFeed = document.getElementById("termFeed");
const TERM_LINES = [];

function addTermLine(cls, text) {
  if (!termFeed) return;
  const ts = `[${timeStr()}]`;
  TERM_LINES.push(`<div class="tline-${cls}"><span class="tline-ts">${ts}</span>${text}</div>`);
  if (TERM_LINES.length > 60) TERM_LINES.shift();
  termFeed.innerHTML = TERM_LINES.join("");
  termFeed.scrollTop = termFeed.scrollHeight;
}

// ── Update all homepage unit cards ─────────────────────────────────────────────
function updateHomepageCards(store) {
  for (const sec of ALL_SECTIONS) {
    const vals   = store.unitValues[sec] || simulateValues(sec, "normal", 1.0);
    const ids    = CARD_IDS[sec];
    const status = getStatus(vals, sec);
    const card   = document.querySelector(`.unit-card[data-unit="${sec.split(" ")[0].toLowerCase()}"]`);

    if (!ids) continue;

    // Parameter values
    setTxt(ids.temp, `${vals.temperature} °C`,  statusClass(getParamStatuses(vals,sec)["Temperature"]));
    setTxt(ids.pres, `${vals.pressure} bar`,     statusClass(getParamStatuses(vals,sec)["Pressure"]));
    setTxt(ids.ph,   `${vals.ph}`,               statusClass(getParamStatuses(vals,sec)["pH"]));
    setTxt(ids.flow, `${vals.flow_rate} L/min`,  statusClass(getParamStatuses(vals,sec)["Flow Rate"]));

    // Status badge
    const sdiv = document.getElementById(ids.status);
    if (sdiv) {
      const dot = sdiv.querySelector(".sdot");
      const txt = sdiv.querySelector("span:last-child");
      if (dot) { dot.className = "sdot " + status.toLowerCase(); }
      if (txt) {
        txt.textContent = status;
        sdiv.className  = "uc-status " + (status === "NORMAL" ? "" : status.toLowerCase());
      }
    }

    // Card border colour
    if (card) {
      card.className = `unit-card status-${status.toLowerCase()}`;
    }
  }
}

function setTxt(id, val, cls = "") {
  const el = document.getElementById(id);
  if (el) { el.textContent = val; el.className = "pval " + cls; }
}

function statusClass(s) {
  return s === "CRITICAL" ? "crit" : s === "WARNING" ? "warn" : "";
}

// ── Hero live stats ────────────────────────────────────────────────────────────
function updateHeroStats(store) {
  const all = ALL_SECTIONS.map(s => store.unitValues[s] || {temperature:0,pressure:0,ph:7,flow_rate:0});
  const avg = arr => (arr.reduce((a,b)=>a+b,0)/arr.length).toFixed(1);

  setTxtById("hstat-temp",     avg(all.map(v=>v.temperature)));
  setTxtById("hstat-pressure", avg(all.map(v=>v.pressure)));
  setTxtById("hstat-ph",       avg(all.map(v=>v.ph)));
}

function setTxtById(id, val) {
  const el = document.getElementById(id); if (el) el.textContent = val;
}

// ── Auto-simulate loop on homepage ─────────────────────────────────────────────
function homepageTick() {
  const store = loadStore();
  initUnitValues(store);

  // Gently re-simulate all units in normal mode for live feel
  for (const sec of ALL_SECTIONS) {
    store.unitValues[sec] = simulateValues(sec, "normal", 0.8);
  }
  saveStore(store);

  updateHomepageCards(store);
  updateHeroStats(store);

  // Pick a random section to log in terminal
  const sec    = ALL_SECTIONS[Math.floor(Math.random() * ALL_SECTIONS.length)];
  const vals   = store.unitValues[sec];
  const status = getStatus(vals, sec);
  const alerts = checkAlerts(vals, sec);

  if (alerts.length) {
    const a   = alerts[0];
    const cls = a.level === "CRITICAL" ? "crit" : "warn";
    addTermLine(cls, `[${sec}] ${a.level}: ${a.msg}`);
  } else {
    addTermLine("ok", `[${sec}] T=${vals.temperature}°C P=${vals.pressure}bar pH=${vals.ph} F=${vals.flow_rate}L/m — NORMAL`);
  }
}

// ── Init on homepage ───────────────────────────────────────────────────────────
if (document.getElementById("termFeed") || document.getElementById("hstat-temp")) {
  // Boot terminal
  addTermLine("info", "CHEMMONITOR PRO v3.0 INITIALISED");
  addTermLine("info", "4 PLANT UNITS ONLINE · SCADA MONITORING ACTIVE");
  addTermLine("ok",   "DATABASE CONNECTED · SQLite · chemmonitor.db");
  addTermLine("info", "AUTO-REFRESH ENABLED · 5s INTERVAL");

  homepageTick();
  setInterval(homepageTick, 4000);
}
