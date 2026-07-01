/**
 * js/units.js
 * ===========
 * Plant Units page: tab switching, live gauges, trend charts.
 */

/* ── Tab switching ── */
const tabBtns   = document.querySelectorAll(".upt");
const tabPanels = document.querySelectorAll(".unit-detail-panel");

tabBtns.forEach(btn => {
  btn.addEventListener("click", () => {
    tabBtns.forEach(b   => b.classList.remove("active"));
    tabPanels.forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    const panel = document.getElementById(`udp-${btn.dataset.unit}`);
    if (panel) panel.classList.add("active");
    renderActiveUnit(btn.dataset.unit);
  });
});

/* ── Hash-based tab selection (for direct links) ── */
const hash = window.location.hash.replace("#","");
if (hash && ["reactor","boiler","cooling","storage"].includes(hash)) {
  tabBtns.forEach(b   => b.classList.remove("active"));
  tabPanels.forEach(p => p.classList.remove("active"));
  const matchBtn   = document.querySelector(`.upt[data-unit="${hash}"]`);
  const matchPanel = document.getElementById(`udp-${hash}`);
  if (matchBtn)   matchBtn.classList.add("active");
  if (matchPanel) matchPanel.classList.add("active");
}

/* ── Data ── */
const store2 = loadStore();
initUnitValues(store2);

const UNIT_KEY_MAP = {
  reactor:"Reactor Unit", boiler:"Boiler Unit",
  cooling:"Cooling Unit", storage:"Storage Tank",
};
const UNIT_ID_MAP = {
  "Reactor Unit":"r","Boiler Unit":"b","Cooling Unit":"c","Storage Tank":"s",
};

/* ── Gauge config per unit ── */
const GAUGE_CFG = {
  "Reactor Unit": [
    {key:"temperature",label:"Temp",unit:"°C",  min:0,max:200,w:110,c:130},
    {key:"pressure",   label:"Pres",unit:"bar", min:0,max:20, w:8,  c:12 },
    {key:"ph",         label:"pH",  unit:"",    min:0,max:14, w:9,  c:10 },
    {key:"flow_rate",  label:"Flow",unit:"L/m", min:0,max:200,w:100,c:130},
  ],
  "Boiler Unit": [
    {key:"temperature",label:"Temp",unit:"°C",  min:0,max:250,w:150,c:180},
    {key:"pressure",   label:"Pres",unit:"bar", min:0,max:20, w:10, c:14 },
    {key:"ph",         label:"pH",  unit:"",    min:0,max:14, w:9,  c:10 },
    {key:"flow_rate",  label:"Flow",unit:"L/m", min:0,max:200,w:100,c:130},
  ],
  "Cooling Unit": [
    {key:"temperature",label:"Temp",unit:"°C",  min:0,max:100,w:40, c:55 },
    {key:"pressure",   label:"Pres",unit:"bar", min:0,max:15, w:5,  c:8  },
    {key:"ph",         label:"pH",  unit:"",    min:0,max:14, w:9,  c:10 },
    {key:"flow_rate",  label:"Flow",unit:"L/m", min:0,max:200,w:100,c:130},
  ],
  "Storage Tank": [
    {key:"temperature",label:"Temp",unit:"°C",  min:0,max:150,w:90, c:100},
    {key:"pressure",   label:"Pres",unit:"bar", min:0,max:15, w:5,  c:8  },
    {key:"ph",         label:"pH",  unit:"",    min:0,max:14, w:9,  c:10 },
    {key:"flow_rate",  label:"Flow",unit:"L/m", min:0,max:100,w:60, c:80 },
  ],
};

const DARK = {
  paper_bgcolor:"rgba(0,0,0,0)", plot_bgcolor:"rgba(8,20,40,0.75)",
  font:{color:"#8ab4cc",family:"Barlow Condensed, sans-serif",size:11},
  margin:{l:40,r:10,t:20,b:40},
  xaxis:{gridcolor:"#0d2840"}, yaxis:{gridcolor:"#0d2840"},
};

/* ── Render gauges for active unit ── */
function renderActiveUnit(unitSlug) {
  const sec  = UNIT_KEY_MAP[unitSlug] || "Reactor Unit";
  const id   = UNIT_ID_MAP[sec] || "r";
  const vals = store2.unitValues[sec] || simulateValues(sec,"normal",1);
  const gauges = GAUGE_CFG[sec] || GAUGE_CFG["Reactor Unit"];
  const keys   = ["temp","pres","ph","flow"];

  // Update live value pills
  const pfx = id + "-";
  setEl(`ulv-${pfx}temp`, vals.temperature + " °C");
  setEl(`ulv-${pfx}pres`, vals.pressure    + " bar");
  setEl(`ulv-${pfx}ph`,   vals.ph);
  setEl(`ulv-${pfx}flow`, vals.flow_rate   + " L/min");

  // Status pill
  const status = getStatus(vals, sec);
  const sp = document.getElementById(`up-status-${unitSlug}`);
  if (sp) {
    const dot = sp.querySelector(".sdot");
    if (dot) dot.className = "sdot " + status.toLowerCase();
    sp.childNodes[sp.childNodes.length-1].textContent = " " + status;
  }

  // Gauges
  gauges.forEach((g, i) => {
    const divId = `ug-${id}-${keys[i]}`;
    const value = vals[g.key] ?? 0;
    const color = value >= g.c ? "#ff3333" : value >= g.w ? "#ffaa00" : "#00e676";
    const el = document.getElementById(divId);
    if (!el) return;
    Plotly.newPlot(divId, [{
      type:"indicator", mode:"gauge+number",
      value,
      number:{ suffix:g.unit?" "+g.unit:"", font:{size:14,color:"#e0f4ff",family:"Share Tech Mono"} },
      title:{ text:g.label, font:{size:10,color:"#7eb8d4"} },
      gauge:{
        axis:{ range:[g.min,g.max], tickfont:{color:"#6a9ab8",size:7} },
        bar:{ color, thickness:0.28 },
        bgcolor:"rgba(5,15,30,0.9)", borderwidth:1, bordercolor:"#1a3a5a",
        steps:[
          {range:[g.min,g.w],  color:"rgba(0,80,30,0.25)"},
          {range:[g.w,  g.c],  color:"rgba(80,50,0,0.25)"},
          {range:[g.c,  g.max],color:"rgba(80,0,0,0.25)"},
        ],
        threshold:{ line:{color:"#ff3333",width:2}, thickness:0.75, value:g.c },
      },
    }], { ...DARK, height:155, margin:{l:6,r:6,t:24,b:6} }, {displayModeBar:false, responsive:true});
  });

  // Trend chart
  drawUnitTrend(unitSlug, sec);
}

function drawUnitTrend(slug, sec) {
  const divId   = `utrend-${slug}`;
  const el      = document.getElementById(divId);
  if (!el) return;

  const readings = store2.readings.filter(r=>r.section===sec).slice(-60);
  if (!readings.length) {
    el.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#4a7a9a;font-family:'Share Tech Mono',monospace;font-size:.75rem">No data — go to Dashboard and simulate</div>`;
    return;
  }
  const xs = readings.map(r=>r.ts);
  const ys = readings.map(r=>r.temperature);

  Plotly.newPlot(divId, [
    { x:xs, y:ys, type:"scatter", mode:"lines+markers",
      line:{color:"#ff6b6b",width:2}, marker:{size:4,color:"#ff6b6b"},
      fill:"tozeroy", fillcolor:"rgba(255,107,107,0.07)" },
  ], {
    ...DARK, height:255,
    xaxis:{ ...DARK.xaxis, title:"Time" },
    yaxis:{ ...DARK.yaxis, title:"Temperature (°C)" },
    showlegend:false,
  }, {displayModeBar:false, responsive:true});
}

function setEl(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

/* ── Simulate button ── */
const unitsSimBtn = document.getElementById("unitsSimBtn");
unitsSimBtn && unitsSimBtn.addEventListener("click", () => {
  for (const sec of ALL_SECTIONS) {
    store2.unitValues[sec] = simulateValues(sec, "normal", 1.2);
  }
  saveStore(store2);
  const activeTab = document.querySelector(".upt.active");
  if (activeTab) renderActiveUnit(activeTab.dataset.unit);
});

/* ── Init ── */
const firstTab = document.querySelector(".upt.active");
if (firstTab) renderActiveUnit(firstTab.dataset.unit);

/* ── Auto-refresh every 6s ── */
setInterval(() => {
  for (const sec of ALL_SECTIONS) {
    store2.unitValues[sec] = simulateValues(sec,"normal",0.9);
  }
  saveStore(store2);
  const activeTab2 = document.querySelector(".upt.active");
  if (activeTab2) renderActiveUnit(activeTab2.dataset.unit);
}, 6000);
