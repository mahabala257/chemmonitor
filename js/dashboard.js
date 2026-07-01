/**
 * js/dashboard.js
 * ===============
 * Full SCADA dashboard logic:
 *  - 4-unit live cards
 *  - Plotly gauge charts
 *  - Trend charts
 *  - Status table + alarm console
 *  - Simulation controls
 *  - Auto-refresh
 *  - Reading history
 */

/* ── Plotly dark layout base ── */
const DARK_LAYOUT = {
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor:  "rgba(8,20,40,0.75)",
  font:          { color:"#8ab4cc", family:"Barlow Condensed, sans-serif", size:11 },
  xaxis:         { gridcolor:"#0d2840", linecolor:"#0d2840" },
  yaxis:         { gridcolor:"#0d2840", linecolor:"#0d2840" },
  margin:        { l:40, r:10, t:20, b:40 },
};

/* ── State ── */
let simMode     = "normal";
let simSpeed    = 1.0;
let autoRun     = false;
let autoTimer   = null;
let focusUnit   = "Reactor Unit";
let focusParam  = "temperature";
const store     = loadStore();
initUnitValues(store);
saveStore(store);

/* ── DOM references ── */
const dashClock   = document.getElementById("dashClock");
const dtbStatus   = document.getElementById("dtbStatus");
const unitsGrid   = document.getElementById("dashUnitsGrid");
const alarmConsole= document.getElementById("alarmConsole");
const statusBody  = document.getElementById("statusTableBody");
const historyBody = document.getElementById("historyBody");
const historyEmpty= document.getElementById("historyEmpty");
const sidebarAlerts=document.getElementById("sidebarAlerts");

/* ══════════════════════════════════════════════
   CLOCK
══════════════════════════════════════════════ */
function tickClock() {
  if (dashClock) dashClock.textContent = new Date().toLocaleTimeString("en-GB",{hour12:false});
}
setInterval(tickClock, 1000);
tickClock();

/* ══════════════════════════════════════════════
   SIMULATION CONTROLS (sidebar)
══════════════════════════════════════════════ */
document.querySelectorAll(".smb").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".smb").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    simMode = btn.dataset.mode;
  });
});

const speedSlider = document.getElementById("speedSlider");
const speedVal    = document.getElementById("speedVal");
speedSlider && speedSlider.addEventListener("input", () => {
  simSpeed = parseFloat(speedSlider.value);
  if (speedVal) speedVal.textContent = simSpeed.toFixed(1) + "×";
});

const autoToggle   = document.getElementById("autoRefresh");
const intervalSel  = document.getElementById("refreshInterval");
autoToggle && autoToggle.addEventListener("change", () => {
  autoRun = autoToggle.checked;
  if (autoRun) startAuto(); else stopAuto();
});

function startAuto() {
  stopAuto();
  const ms = parseInt(intervalSel ? intervalSel.value : "5000");
  autoTimer = setInterval(runTick, ms);
}
function stopAuto() {
  if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
}

intervalSel && intervalSel.addEventListener("change", () => {
  if (autoRun) startAuto();
});

const simulateBtn = document.getElementById("simulateBtn");
simulateBtn && simulateBtn.addEventListener("click", runTick);

const clearHistBtn = document.getElementById("clearHistBtn");
clearHistBtn && clearHistBtn.addEventListener("click", () => {
  store.readings = [];
  store.alerts   = [];
  saveStore(store);
  renderHistoryTable();
  drawTrendChart();
  alert("History cleared.");
});

/* ══════════════════════════════════════════════
   FOCUS TABS
══════════════════════════════════════════════ */
document.querySelectorAll(".ftab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".ftab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    focusUnit = {
      reactor:"Reactor Unit", boiler:"Boiler Unit",
      cooling:"Cooling Unit", storage:"Storage Tank",
    }[tab.dataset.unit] || "Reactor Unit";
    updateFocusPanel();
  });
});

/* ══════════════════════════════════════════════
   CHART TABS
══════════════════════════════════════════════ */
document.querySelectorAll(".ctab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".ctab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    focusParam = tab.dataset.param;
    drawTrendChart();
  });
});

/* ══════════════════════════════════════════════
   MAIN TICK — simulate + record + render
══════════════════════════════════════════════ */
function runTick() {
  const ts = nowStr();

  // Simulate all units
  for (const sec of ALL_SECTIONS) {
    store.unitValues[sec] = simulateValues(sec, simMode, simSpeed);
    const vals   = store.unitValues[sec];
    const alerts = checkAlerts(vals, sec);

    // Record reading
    store.readings.push({
      ts, section:sec,
      temperature: vals.temperature,
      pressure:    vals.pressure,
      ph:          vals.ph,
      flow_rate:   vals.flow_rate,
      status:      getStatus(vals, sec),
    });

    // Record alerts
    for (const a of alerts) {
      store.alerts.push({ ts, section:sec, level:a.level, message:a.msg });
    }
  }

  saveStore(store);
  renderAll();
}

/* ══════════════════════════════════════════════
   RENDER EVERYTHING
══════════════════════════════════════════════ */
function renderAll() {
  renderUnitCards();
  updateFocusPanel();
  updateFleetOverview();
  renderHistoryTable();
  drawTrendChart();
  updateBanner();
}

/* ── 4-unit card grid ── */
function renderUnitCards() {
  if (!unitsGrid) return;
  unitsGrid.innerHTML = "";

  for (const sec of ALL_SECTIONS) {
    const vals   = store.unitValues[sec] || simulateValues(sec,"normal",1);
    const status = getStatus(vals, sec);
    const alerts = checkAlerts(vals, sec);
    const sl     = status.toLowerCase();
    const ps     = getParamStatuses(vals, sec);

    const alertStrip = alerts.length
      ? `<div style="margin:0 10px 10px;padding:5px 8px;border-radius:5px;font-family:'Share Tech Mono',monospace;font-size:.65rem;
           background:rgba(${sl==='critical'?'255,51,51':'255,170,0'},.08);
           border-left:3px solid ${sl==='critical'?'#ff3333':'#ffaa00'};
           color:${sl==='critical'?'#ff8888':'#ffd060'};
           ${sl==='critical'?'animation:strip-blink 1.2s ease-in-out infinite':''}">
           ${alerts[0].level}: ${alerts[0].msg.substring(0,60)}${alerts[0].msg.length>60?"…":""}
           ${alerts.length>1?` (+${alerts.length-1} more)`:""}
         </div>`
      : `<div style="margin:0 10px 10px;padding:5px 8px;border-radius:5px;font-family:'Share Tech Mono',monospace;font-size:.65rem;
           background:rgba(0,200,83,.07);border-left:3px solid #00c853;color:#50c878">
           ✔ All parameters within safe range
         </div>`;

    const card = document.createElement("div");
    card.className = `dash-unit-card status-${sl}`;
    card.innerHTML = `
      <div class="duc-bar ${sl}"></div>
      <div class="duc-head">
        <div class="duc-name">${unitIcon(sec)} ${sec}</div>
        <span class="duc-pill ${sl}">${pillText(status)}</span>
      </div>
      <div class="duc-params">
        <div class="duc-row"><span class="duc-lbl">🌡 Temperature</span><span class="duc-val ${vcls(ps.Temperature)}">${vals.temperature} °C</span></div>
        <div class="duc-row"><span class="duc-lbl">💨 Pressure</span>   <span class="duc-val ${vcls(ps.Pressure)}">${vals.pressure} bar</span></div>
        <div class="duc-row"><span class="duc-lbl">🧪 pH Level</span>   <span class="duc-val ${vcls(ps.pH)}">${vals.ph}</span></div>
        <div class="duc-row"><span class="duc-lbl">🌊 Flow Rate</span>  <span class="duc-val ${vcls(ps["Flow Rate"])}">${vals.flow_rate} L/min</span></div>
      </div>
      ${alertStrip}
    `;
    unitsGrid.appendChild(card);
  }
}

function unitIcon(s){return{RU:"⚛️",BU:"🔥",CU:"❄️",ST:"🛢️"}[s.substring(0,2)]||"🏭";}
function pillText(s){return{NORMAL:"● NORMAL",WARNING:"⚠ WARNING",CRITICAL:"✖ CRITICAL"}[s]||s;}
function vcls(s){return s==="CRITICAL"?"crit":s==="WARNING"?"warn":"";}

/* ── Focus panel: metrics, gauges, status table, alarms ── */
function updateFocusPanel() {
  const vals   = store.unitValues[focusUnit] || simulateValues(focusUnit,"normal",1);
  const status = getStatus(vals, focusUnit);
  const ps     = getParamStatuses(vals, focusUnit);
  const alerts = checkAlerts(vals, focusUnit);

  // Metrics
  const readings = store.readings.filter(r=>r.section===focusUnit);
  const prev     = readings.length >= 2 ? readings[readings.length-2] : null;

  setMetric("mc-temp", `${vals.temperature}`, "mcd-temp", prev, vals.temperature, "temperature");
  setMetric("mc-pres", `${vals.pressure}`,    "mcd-pres", prev, vals.pressure,    "pressure");
  setMetric("mc-ph",   `${vals.ph}`,          "mcd-ph",   prev, vals.ph,          "ph");
  setMetric("mc-flow", `${vals.flow_rate}`,   "mcd-flow", prev, vals.flow_rate,   "flow_rate");

  // Gauges
  drawGauge("gauge-temp", vals.temperature, "Temperature",  "°C",    0, 200, 90,  100);
  drawGauge("gauge-pres", vals.pressure,    "Pressure",     "bar",   0,  15,  5,    8);
  drawGauge("gauge-ph",   vals.ph,          "pH Level",     "",      0,  14,  9,   10);
  drawGauge("gauge-flow", vals.flow_rate,   "Flow Rate",    "L/min", 0, 200,100,  130);

  // Status table
  if (statusBody) {
    const params = [
      ["Temperature", `${vals.temperature} °C`],
      ["Pressure",    `${vals.pressure} bar`],
      ["pH",          `${vals.ph}`],
      ["Flow Rate",   `${vals.flow_rate} L/min`],
    ];
    statusBody.innerHTML = params.map(([p,v]) => {
      const s   = ps[p] || "NORMAL";
      const cls = {NORMAL:"st-normal",WARNING:"st-warning",CRITICAL:"st-critical"}[s];
      const ico = {NORMAL:"🟢 NORMAL",WARNING:"🟡 WARNING",CRITICAL:"🔴 CRITICAL"}[s];
      return `<tr><td>${p}</td><td class="mono-val">${v}</td><td><span class="${cls}">${ico}</span></td></tr>`;
    }).join("");
  }

  // Alarm console
  if (alarmConsole) {
    if (!alerts.length) {
      alarmConsole.innerHTML = `<div class="alarm-ok">✅ ALL SYSTEMS NORMAL — No anomalies detected.</div>`;
    } else {
      alarmConsole.innerHTML = alerts.map(a => {
        const cls = a.level === "CRITICAL" ? "alarm-crit" : "alarm-warn";
        const pfx = a.level === "CRITICAL" ? "🔴 CRITICAL" : "⚠️ WARNING";
        return `<div class="${cls}">${pfx} · ${a.msg}</div>`;
      }).join("");
    }
  }

  // Sidebar alerts
  if (sidebarAlerts) {
    const allAlerts = ALL_SECTIONS.flatMap(sec => {
      const v = store.unitValues[sec];
      return v ? checkAlerts(v, sec).map(a => ({...a, sec})) : [];
    });
    if (!allAlerts.length) {
      sidebarAlerts.innerHTML = `<div class="sa-none">✅ All Clear</div>`;
    } else {
      sidebarAlerts.innerHTML = allAlerts.slice(0,6).map(a => {
        const cls = a.level === "CRITICAL" ? "sa-crit" : "sa-warn";
        return `<div class="sa-item ${cls}">[${a.sec.split(" ")[0]}] ${a.msg.substring(0,40)}…</div>`;
      }).join("");
    }
  }
}

function setMetric(valId, val, deltaId, prev, current, key) {
  const el = document.getElementById(valId);
  if (el) el.textContent = val;
  const del = document.getElementById(deltaId);
  if (del && prev) {
    const diff = (current - prev[key]).toFixed(2);
    const sign = diff > 0 ? "▲" : diff < 0 ? "▼" : "—";
    const cls  = diff > 0 ? "up" : diff < 0 ? "down" : "neutral";
    del.textContent = `${sign} ${Math.abs(diff)}`;
    del.className   = `mc-delta ${cls}`;
  }
}

/* ── Plotly Gauge ── */
function drawGauge(divId, value, label, unit, min, max, warnT, critT) {
  const el = document.getElementById(divId);
  if (!el) return;

  const color = value >= critT ? "#ff3333" : value >= warnT ? "#ffaa00" : "#00e676";

  Plotly.newPlot(divId, [{
    type:"indicator", mode:"gauge+number",
    value,
    number:{ suffix:unit?" "+unit:"", font:{size:18,color:"#e0f4ff",family:"Share Tech Mono"} },
    title:{ text:label, font:{size:12,color:"#7eb8d4"} },
    gauge:{
      axis:{ range:[min,max], tickcolor:"#1e5070", tickfont:{color:"#6a9ab8",size:8} },
      bar:{ color, thickness:0.28 },
      bgcolor:"rgba(5,15,30,0.9)",
      borderwidth:1, bordercolor:"#1a3a5a",
      steps:[
        {range:[min,warnT],color:"rgba(0,80,30,0.25)"},
        {range:[warnT,critT],color:"rgba(80,50,0,0.25)"},
        {range:[critT,max],color:"rgba(80,0,0,0.25)"},
      ],
      threshold:{ line:{color:"#ff3333",width:3}, thickness:0.75, value:critT },
    },
  }], {
    ...DARK_LAYOUT,
    height:200, margin:{l:8,r:8,t:28,b:8},
  }, { displayModeBar:false, responsive:true });
}

/* ── Trend chart ── */
const PARAM_CONFIG = {
  temperature: { label:"Temperature (°C)",   color:"#ff6b6b", crit:100 },
  pressure:    { label:"Pressure (bar)",      color:"#4ecdc4", crit:8   },
  ph:          { label:"pH Level",            color:"#45b7d1", crit:10  },
  flow_rate:   { label:"Flow Rate (L/min)",   color:"#96ceb4", crit:130 },
};

function drawTrendChart() {
  const el = document.getElementById("trendChart");
  if (!el) return;

  const readings = store.readings.filter(r => r.section === focusUnit).slice(-80);
  const cfg      = PARAM_CONFIG[focusParam] || PARAM_CONFIG.temperature;

  if (!readings.length) {
    el.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:300px;color:#4a7a9a;font-family:'Share Tech Mono',monospace;font-size:.8rem;">No data — click Simulate All Units to begin</div>`;
    return;
  }

  const xs = readings.map(r => r.ts);
  const ys = readings.map(r => r[focusParam] ?? 0);

  Plotly.newPlot("trendChart", [
    {
      x:xs, y:ys, type:"scatter", mode:"lines+markers",
      name:cfg.label,
      line:{ color:cfg.color, width:2.5 },
      marker:{ size:5, color:cfg.color },
      fill:"tozeroy",
      fillcolor: hexToRgba(cfg.color, 0.08),
    },
    {
      x:[xs[0], xs[xs.length-1]],
      y:[cfg.crit, cfg.crit],
      type:"scatter", mode:"lines",
      name:"Critical Threshold",
      line:{ color:"#ff4444", width:1.5, dash:"dot" },
    }
  ], {
    ...DARK_LAYOUT,
    height:290,
    xaxis:{ ...DARK_LAYOUT.xaxis, title:"Time" },
    yaxis:{ ...DARK_LAYOUT.yaxis, title:cfg.label },
    showlegend:false,
    hovermode:"x unified",
  }, { displayModeBar:false, responsive:true });
}

function hexToRgba(hex, a) {
  const r = parseInt(hex.slice(1,3),16),
        g = parseInt(hex.slice(3,5),16),
        b = parseInt(hex.slice(5,7),16);
  return `rgba(${r},${g},${b},${a})`;
}

/* ── History table ── */
function renderHistoryTable() {
  if (!historyBody) return;
  const rows = store.readings.slice(-50).reverse();
  if (!rows.length) {
    historyBody.innerHTML = "";
    if (historyEmpty) historyEmpty.style.display = "block";
    return;
  }
  if (historyEmpty) historyEmpty.style.display = "none";

  historyBody.innerHTML = rows.map((r, i) => {
    const bdg = r.status === "CRITICAL"
      ? `<span class="badge-crit">CRITICAL</span>`
      : r.status === "WARNING"
      ? `<span class="badge-warn">WARNING</span>`
      : `<span class="badge-norm">NORMAL</span>`;
    return `<tr>
      <td class="mono">${rows.length - i}</td>
      <td class="mono">${r.ts}</td>
      <td>${r.section}</td>
      <td class="mono">${r.temperature}</td>
      <td class="mono">${r.pressure}</td>
      <td class="mono">${r.ph}</td>
      <td class="mono">${r.flow_rate}</td>
      <td>${bdg}</td>
    </tr>`;
  }).join("");
}

/* ── Fleet overview (sidebar counters) ── */
function updateFleetOverview() {
  const statuses = ALL_SECTIONS.map(s => getStatus(store.unitValues[s]||{}, s));
  const ok   = statuses.filter(s=>s==="NORMAL").length;
  const warn = statuses.filter(s=>s==="WARNING").length;
  const crit = statuses.filter(s=>s==="CRITICAL").length;

  setTxtById2("fo-ok",   ok);
  setTxtById2("fo-warn", warn);
  setTxtById2("fo-crit", crit);
}

/* ── Top banner status ── */
function updateBanner() {
  if (!dtbStatus) return;
  const statuses = ALL_SECTIONS.map(s => getStatus(store.unitValues[s]||{}, s));
  const worst = statuses.includes("CRITICAL") ? "CRITICAL"
              : statuses.includes("WARNING")  ? "WARNING" : "NORMAL";
  const dot  = dtbStatus.querySelector(".dts-dot");
  const txt  = dtbStatus.querySelector(".dts-text");
  if (dot) dot.className = "dts-dot " + worst.toLowerCase();
  if (txt) txt.textContent = `PLANT ${worst}`;
}

function setTxtById2(id, val) {
  const el = document.getElementById(id); if (el) el.textContent = val;
}

/* ══════════════════════════════════════════════
   INIT
══════════════════════════════════════════════ */
renderAll();
