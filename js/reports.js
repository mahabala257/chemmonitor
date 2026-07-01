/**
 * js/reports.js
 * =============
 * Reports page: summary stats, Plotly charts, CSV export, maintenance log.
 */

const DARK_R = {
  paper_bgcolor:"rgba(0,0,0,0)", plot_bgcolor:"rgba(8,20,40,0.75)",
  font:{color:"#8ab4cc", family:"Barlow Condensed, sans-serif", size:11},
  xaxis:{gridcolor:"#0d2840"}, yaxis:{gridcolor:"#0d2840"},
  margin:{l:40, r:10, t:20, b:40},
};

/* ── Load store ── */
const storeR = loadStore();
initUnitValues(storeR);

/* ── Summary cards ── */
function renderSummary() {
  const readings = storeR.readings;
  const alerts   = storeR.alerts;
  const critical = alerts.filter(a=>a.level==="CRITICAL").length;
  const normalR  = readings.filter(r=>r.status==="NORMAL").length;
  const pct      = readings.length ? Math.round(normalR/readings.length*100) : 100;

  setEl("rsc-readings", readings.length);
  setEl("rsc-alerts",   alerts.length);
  setEl("rsc-critical", critical);
  setEl("rsc-uptime",   pct + "%");
}

function setEl(id, val) { const e=document.getElementById(id); if(e) e.textContent=val; }

/* ── Alert pie by unit ── */
function drawAlertPie() {
  const el = document.getElementById("rpt-alert-chart");
  if (!el) return;

  const counts = {};
  for (const sec of ALL_SECTIONS) counts[sec] = 0;
  for (const a of storeR.alerts) { if (a.section in counts) counts[a.section]++; }

  const labels = Object.keys(counts);
  const values = Object.values(counts);
  const colors = ["#4fc3f7","#ff6b6b","#00e676","#ffaa00"];

  if (values.every(v=>v===0)) {
    el.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#4a7a9a;font-family:'Share Tech Mono',monospace;font-size:.75rem">No alerts yet — simulate to generate data</div>`;
    return;
  }

  Plotly.newPlot("rpt-alert-chart", [{
    type:"pie", labels, values,
    hole:0.45,
    marker:{ colors, line:{color:"#0a1a30",width:2} },
    textfont:{color:"#e0f4ff"},
  }], { ...DARK_R, height:295, margin:{l:10,r:10,t:10,b:10}, showlegend:true,
    legend:{font:{color:"#8ab4cc"},bgcolor:"rgba(0,0,0,0)"},
  }, {displayModeBar:false, responsive:true});
}

/* ── Avg temperature bar by unit ── */
function drawTempBar() {
  const el = document.getElementById("rpt-temp-chart");
  if (!el) return;

  const avgs = ALL_SECTIONS.map(sec => {
    const rows = storeR.readings.filter(r=>r.section===sec);
    return rows.length ? rows.reduce((s,r)=>s+r.temperature,0)/rows.length : 0;
  });

  if (avgs.every(v=>v===0)) {
    el.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#4a7a9a;font-family:'Share Tech Mono',monospace;font-size:.75rem">No readings yet</div>`;
    return;
  }

  Plotly.newPlot("rpt-temp-chart", [{
    type:"bar",
    x:ALL_SECTIONS.map(s=>s.split(" ")[0]),
    y:avgs.map(v=>+v.toFixed(2)),
    marker:{ color:["#4fc3f7","#ff6b6b","#00e676","#ffaa00"],
             line:{color:"rgba(255,255,255,0.1)",width:1} },
    text:avgs.map(v=>v.toFixed(1)),
    textposition:"outside",
    textfont:{color:"#c0e0ff"},
  }], {
    ...DARK_R, height:295,
    yaxis:{ ...DARK_R.yaxis, title:"Avg Temperature (°C)" },
    showlegend:false,
  }, {displayModeBar:false, responsive:true});
}

/* ── Multi-param average bar ── */
function drawAvgBar() {
  const el = document.getElementById("rpt-avg-chart");
  if (!el) return;

  const readings = storeR.readings;
  if (!readings.length) {
    el.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#4a7a9a;font-family:'Share Tech Mono',monospace;font-size:.75rem">No readings yet — go to Dashboard and simulate</div>`;
    return;
  }

  const avg = key => readings.reduce((s,r)=>s+(r[key]||0),0)/readings.length;
  const labels = ["Temperature (°C)","Pressure (bar)","pH Level","Flow Rate (L/min)"];
  const values = [avg("temperature"),avg("pressure"),avg("ph"),avg("flow_rate")].map(v=>+v.toFixed(2));
  const colors = ["#ff6b6b","#4ecdc4","#45b7d1","#96ceb4"];

  Plotly.newPlot("rpt-avg-chart", [{
    type:"bar", x:labels, y:values,
    marker:{ color:colors, line:{color:"rgba(255,255,255,0.1)",width:1} },
    text:values.map(String), textposition:"outside", textfont:{color:"#c0e0ff"},
  }], {
    ...DARK_R, height:295,
    yaxis:{ ...DARK_R.yaxis, title:"Average Value" },
    showlegend:false,
  }, {displayModeBar:false, responsive:true});
}

/* ── Alert log table ── */
function renderAlertLog() {
  const tbody = document.getElementById("rpt-alert-log");
  const empty = document.getElementById("rpt-alert-empty");
  if (!tbody) return;

  const alerts = storeR.alerts.slice(-50).reverse();
  if (!alerts.length) {
    tbody.innerHTML="";
    if(empty) empty.style.display="block";
    return;
  }
  if(empty) empty.style.display="none";

  tbody.innerHTML = alerts.map((a,i)=>{
    const cls = a.level==="CRITICAL" ? "badge-crit" : "badge-warn";
    return `<tr>
      <td class="mono">${i+1}</td>
      <td class="mono">${a.ts}</td>
      <td>${a.section}</td>
      <td><span class="${cls}">${a.level}</span></td>
      <td>${a.message}</td>
    </tr>`;
  }).join("");
}

/* ── CSV export helpers ── */
function toCSV(rows, cols) {
  const header = cols.join(",");
  const body   = rows.map(r => cols.map(c => `"${(r[c]||"").toString().replace(/"/g,'""')}"`).join(","));
  return [header, ...body].join("\n");
}

function downloadCSV(content, filename) {
  const blob = new Blob([content], {type:"text/csv"});
  const url  = URL.createObjectURL(blob);
  const a    = Object.assign(document.createElement("a"), {href:url, download:filename});
  a.click();
  URL.revokeObjectURL(url);
}

const exportReadingsBtn = document.getElementById("exportReadingsBtn");
exportReadingsBtn && exportReadingsBtn.addEventListener("click", () => {
  if (!storeR.readings.length) { alert("No readings to export. Simulate some data first."); return; }
  const csv = toCSV(storeR.readings, ["ts","section","temperature","pressure","ph","flow_rate","status"]);
  downloadCSV(csv, `chemmonitor_readings_${Date.now()}.csv`);
});

const exportAlertsBtn = document.getElementById("exportAlertsBtn");
exportAlertsBtn && exportAlertsBtn.addEventListener("click", () => {
  if (!storeR.alerts.length) { alert("No alerts to export."); return; }
  const csv = toCSV(storeR.alerts, ["ts","section","level","message"]);
  downloadCSV(csv, `chemmonitor_alerts_${Date.now()}.csv`);
});

/* ── Maintenance log ── */
const saveMaintBtn = document.getElementById("saveMaintBtn");
saveMaintBtn && saveMaintBtn.addEventListener("click", () => {
  const op   = (document.getElementById("maint-op")?.value  || "").trim() || "Anonymous";
  const sec  =  document.getElementById("maint-sec")?.value || "Reactor Unit";
  const note = (document.getElementById("maint-note")?.value|| "").trim();
  if (!note) { alert("Please enter a note."); return; }

  storeR.maintenance.push({ ts:nowStr(), section:sec, operator:op, note });
  saveStore(storeR);

  const saved = document.getElementById("maintSaved");
  if (saved) { saved.style.display="block"; setTimeout(()=>saved.style.display="none",3000); }

  // Clear fields
  const noteEl = document.getElementById("maint-note");
  if (noteEl) noteEl.value="";

  renderMaintLog();
});

function renderMaintLog() {
  const body = document.getElementById("maintLogBody");
  const wrap = document.getElementById("maintLogWrap");
  if (!body) return;

  const logs = storeR.maintenance.slice().reverse();
  if (!logs.length) { if(wrap) wrap.style.display="none"; return; }
  if(wrap) wrap.style.display="block";

  body.innerHTML = logs.map((m,i)=>`<tr>
    <td class="mono">${i+1}</td>
    <td class="mono">${m.ts}</td>
    <td>${m.section}</td>
    <td>${m.operator}</td>
    <td>${m.note}</td>
  </tr>`).join("");
}

/* ── Nav & misc ── */
const navEl = document.getElementById("nav");
window.addEventListener("scroll",()=>navEl&&navEl.classList.toggle("scrolled",scrollY>40));
const hamburger = document.getElementById("hamburger");
hamburger&&hamburger.addEventListener("click",()=>document.querySelector(".nav-links")?.classList.toggle("open"));

/* ── Init ── */
renderSummary();
drawAlertPie();
drawTempBar();
drawAvgBar();
renderAlertLog();
renderMaintLog();
