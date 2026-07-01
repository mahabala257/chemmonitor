/**
 * js/data.js
 * ==========
 * Shared simulation engine, alert logic, and localStorage persistence.
 * Loaded on every page before page-specific scripts.
 */

// ── Section base operating points ────────────────────────────────────────────
const SECTION_BASE = {
  "Reactor Unit":  { temp:80,  pres:5.0, ph:7.2, flow:60  },
  "Boiler Unit":   { temp:120, pres:8.0, ph:7.5, flow:45  },
  "Cooling Unit":  { temp:25,  pres:2.0, ph:6.8, flow:80  },
  "Storage Tank":  { temp:30,  pres:1.5, ph:7.0, flow:30  },
};

const ALL_SECTIONS = ["Reactor Unit","Boiler Unit","Cooling Unit","Storage Tank"];

// ── Thresholds (default + per-section overrides) ──────────────────────────────
const THRESHOLDS = {
  "Reactor Unit":  { temp:{lo:60,hi:110,warn:110,crit:130}, pres:{lo:2,hi:8,warn:8,crit:12},  ph:{lcrit:4,lwarn:5,hwarn:9,hcrit:10}, flow:{clLo:10,wLo:20,wHi:100,cHi:130} },
  "Boiler Unit":   { temp:{lo:80,hi:150,warn:150,crit:180},pres:{lo:3,hi:10,warn:10,crit:14}, ph:{lcrit:4,lwarn:5,hwarn:9,hcrit:10}, flow:{clLo:10,wLo:20,wHi:100,cHi:130} },
  "Cooling Unit":  { temp:{lo:5, hi:40, warn:40, crit:55},  pres:{lo:1,hi:5, warn:5, crit:8},  ph:{lcrit:4,lwarn:5,hwarn:9,hcrit:10}, flow:{clLo:10,wLo:20,wHi:100,cHi:130} },
  "Storage Tank":  { temp:{lo:40,hi:90, warn:90, crit:100}, pres:{lo:1,hi:5, warn:5, crit:8},  ph:{lcrit:4,lwarn:5,hwarn:9,hcrit:10}, flow:{clLo:0, wLo:5, wHi:60, cHi:80}  },
};

// ── Simulate sensor values ─────────────────────────────────────────────────────
function simulateValues(section, mode = "normal", speed = 1.0) {
  const base  = SECTION_BASE[section] || SECTION_BASE["Reactor Unit"];
  const n     = speed;
  let temp, pres, ph, flow;

  if (mode === "normal") {
    temp = base.temp + rand(-5*n, 5*n);
    pres = base.pres + rand(-0.4*n, 0.4*n);
    ph   = base.ph   + rand(-0.4*n, 0.4*n);
    flow = base.flow + rand(-6*n, 6*n);

  } else if (mode === "fault") {
    temp = base.temp + rand(-2, 2);
    pres = base.pres + rand(-0.2, 0.2);
    ph   = base.ph   + rand(-0.2, 0.2);
    flow = base.flow + rand(-2, 2);
    const faults = ["temp","pres","ph","flow"];
    const fault  = faults[Math.floor(Math.random() * faults.length)];
    if      (fault === "temp") temp += (Math.random()<.5?-1:1) * rand(30, 60);
    else if (fault === "pres") pres += (Math.random()<.5?-1:1) * rand(5, 9);
    else if (fault === "ph")   ph    = Math.random()<.5 ? rand(2,3.8) : rand(10.5,12);
    else                       flow  = Math.random()<.5 ? rand(0,7)   : rand(125,165);

  } else { // degraded
    temp = base.temp + rand(0, 18*n);
    pres = base.pres + rand(0, 2.5*n);
    ph   = base.ph   + rand(-2*n, 2*n);
    flow = base.flow + rand(-18*n, 0);
  }

  return {
    temperature: +Math.max(0, temp).toFixed(2),
    pressure:    +Math.max(0, pres).toFixed(2),
    ph:          +Math.min(14, Math.max(0, ph)).toFixed(2),
    flow_rate:   +Math.max(0, flow).toFixed(2),
  };
}

function rand(min, max) { return Math.random() * (max - min) + min; }

// ── Alert engine ──────────────────────────────────────────────────────────────
function checkAlerts(vals, section) {
  const t  = vals.temperature, p = vals.pressure,
        h  = vals.ph,          f = vals.flow_rate;
  const th = THRESHOLDS[section] || THRESHOLDS["Reactor Unit"];
  const alerts = [];

  // Temperature
  if      (t > th.temp.crit)  alerts.push({level:"CRITICAL",param:"Temperature",msg:`Temperature ${t}°C exceeds critical limit (${th.temp.crit}°C)!`});
  else if (t > th.temp.warn)  alerts.push({level:"WARNING", param:"Temperature",msg:`Temperature ${t}°C above safe range (${th.temp.hi}°C).`});
  else if (t < th.temp.lo)    alerts.push({level:"WARNING", param:"Temperature",msg:`Temperature ${t}°C below minimum (${th.temp.lo}°C).`});
  // Pressure
  if      (p > th.pres.crit)  alerts.push({level:"CRITICAL",param:"Pressure",   msg:`Pressure ${p} bar exceeds critical limit (${th.pres.crit} bar)!`});
  else if (p > th.pres.warn)  alerts.push({level:"WARNING", param:"Pressure",   msg:`Pressure ${p} bar above safe range (${th.pres.hi} bar).`});
  else if (p < th.pres.lo)    alerts.push({level:"WARNING", param:"Pressure",   msg:`Pressure ${p} bar below minimum (${th.pres.lo} bar).`});
  // pH
  if      (h < th.ph.lcrit)   alerts.push({level:"CRITICAL",param:"pH",         msg:`pH ${h} dangerously acidic — below ${th.ph.lcrit}!`});
  else if (h < th.ph.lwarn)   alerts.push({level:"WARNING", param:"pH",         msg:`pH ${h} acidic. Safe range: ${th.ph.lwarn}–${th.ph.hwarn}.`});
  else if (h > th.ph.hcrit)   alerts.push({level:"CRITICAL",param:"pH",         msg:`pH ${h} dangerously alkaline — above ${th.ph.hcrit}!`});
  else if (h > th.ph.hwarn)   alerts.push({level:"WARNING", param:"pH",         msg:`pH ${h} alkaline. Safe range: ${th.ph.lwarn}–${th.ph.hwarn}.`});
  // Flow
  if      (f < th.flow.clLo)  alerts.push({level:"CRITICAL",param:"Flow Rate",  msg:`Flow Rate ${f} L/min critically low — pump failure risk!`});
  else if (f < th.flow.wLo)   alerts.push({level:"WARNING", param:"Flow Rate",  msg:`Flow Rate ${f} L/min below minimum (${th.flow.wLo} L/min).`});
  else if (f > th.flow.cHi)   alerts.push({level:"CRITICAL",param:"Flow Rate",  msg:`Flow Rate ${f} L/min critically high — pipe rupture risk!`});
  else if (f > th.flow.wHi)   alerts.push({level:"WARNING", param:"Flow Rate",  msg:`Flow Rate ${f} L/min above maximum (${th.flow.wHi} L/min).`});

  return alerts;
}

function getStatus(vals, section) {
  const a = checkAlerts(vals, section);
  if (!a.length) return "NORMAL";
  if (a.some(x => x.level === "CRITICAL")) return "CRITICAL";
  return "WARNING";
}

function getParamStatuses(vals, section) {
  const alerts = checkAlerts(vals, section);
  const res = {Temperature:"NORMAL",Pressure:"NORMAL",pH:"NORMAL","Flow Rate":"NORMAL"};
  for (const a of alerts) {
    if (a.param in res) {
      if (a.level === "CRITICAL" || res[a.param] === "NORMAL") res[a.param] = a.level;
    }
  }
  return res;
}

// ── localStorage persistence ──────────────────────────────────────────────────
const STORE_KEY = "chemmonitor_data";

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch(e) {}
  return { readings: [], alerts: [], maintenance: [], unitValues: {} };
}

function saveStore(store) {
  // Keep max 500 readings + 300 alerts to avoid bloat
  if (store.readings.length > 500)    store.readings    = store.readings.slice(-500);
  if (store.alerts.length   > 300)    store.alerts      = store.alerts.slice(-300);
  if (store.maintenance.length > 100) store.maintenance = store.maintenance.slice(-100);
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch(e) {}
}

function clearStore() {
  localStorage.removeItem(STORE_KEY);
}

// Initialise unit values if none stored
function initUnitValues(store) {
  for (const sec of ALL_SECTIONS) {
    if (!store.unitValues[sec]) {
      store.unitValues[sec] = simulateValues(sec, "normal", 1.0);
    }
  }
  return store;
}

// ── Timestamp helper ──────────────────────────────────────────────────────────
function nowStr() {
  return new Date().toLocaleString("en-GB", {
    day:"2-digit",month:"2-digit",year:"numeric",
    hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false,
  });
}

function timeStr() {
  return new Date().toLocaleTimeString("en-GB",{hour12:false});
}
