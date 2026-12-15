/* 360° accountability: register, GPS tracker, fuel-tank sensor and AI checks side by side. */
const VERDICT = { consistent: ["green", "Consistent"], attention: ["red", "Needs attention"], "not fitted": ["grey", "Not fitted"] };
const verdict = (v) => UI.badge(VERDICT[v][1], VERDICT[v][0]);

Views.accountability = async function () {
  const d = await API.get("/api/accountability", { month: App.month });
  App.view(`
    <div class="toolbar">Month ${UI.monthSelect("a-month", App.month)}<span class="sp"></span>
      <span class="muted small">Each source is independent of the officer. Agreement between sources protects honest officers; disagreement points to where to look.</span></div>
    <div class="grid g4">${d.catalogue.map((s) => `<div class="card"><h3>${UI.esc(s.name)}</h3><p class="small muted">${UI.esc(s.description)}</p></div>`).join("")}</div>
    <div class="card"><h3>Fleet: verdict of every source (click a vehicle)</h3>
      ${UI.table([{ key: "reg_no", label: "Vehicle" }, { key: "register", label: "Fuel register", fmt: verdict }, { key: "tracker", label: "GPS tracker", fmt: verdict },
        { key: "sensor", label: "Tank sensor", fmt: verdict }, { key: "ai", label: "AI pattern checks", fmt: verdict },
        { key: "attention", label: "Sources raising attention", cls: "right", fmt: (v) => (v ? UI.badge(v, v >= 3 ? "red" : "amber") : "0") }],
        d.vehicles, { onRow: (r) => Views.accountabilityVehicle(r.vehicle_id) })}</div>
    <div class="card"><h3>Officer patterns (advisory, across vehicles)</h3>
      ${d.officer_patterns.length ? d.officer_patterns.map((a) => `<p>${UI.badge(Math.round(a.confidence * 100) + "% confidence", "amber")} <b>${UI.esc(a.subject)}</b>: ${UI.esc(a.reason)}</p>`).join("")
        : '<p class="muted">No officer shows low averages across different vehicles this month.</p>'}
      <p class="small muted">AI results are advisory only (REQ-07.6): each shows its reason and confidence; only a person verifies, objects or cancels.</p></div>`);
  UI.$("#a-month").onchange = (e) => { App.month = e.target.value; App.route(); };
};

Views.accountabilityVehicle = async function (id) {
  const d = await UI.run(() => API.get(`/api/accountability/${id}`, { month: App.month }));
  const fmtFinding = (f) => f.code ? `${UI.badge(f.code, f.code.startsWith("S") ? "red" : "red", UI.RULES[f.code] || "")} <b>${UI.esc(f.title || UI.RULES[f.code] || "")}</b> ${UI.esc(f.detail || "")}`
    : `${UI.badge(Math.round(f.confidence * 100) + "%", "amber")} <b>${UI.esc(f.kind.replace("_", " "))}</b>: ${UI.esc(f.reason)}${f.entry_id ? ` <a href="#" data-e="${f.entry_id}">entry #${f.entry_id}</a>` : ""}`;
  const body = UI.modal(`360° view · ${d.vehicle.reg_no} · ${d.month}`, `
    <div class="grid g2">${d.sources.map((s) => `<div class="src ${s.verdict.replace(" ", "")}">
      <div class="toolbar"><b>${UI.esc({ register: "Fuel register", tracker: "GPS tracker", sensor: "Fuel-tank sensor", ai: "AI pattern checks" }[s.source])}</b>${verdict(s.verdict)}</div>
      <p>${UI.esc(s.summary)}</p>
      ${s.findings.length ? `<div class="small">${s.findings.slice(0, 8).map((f) => `<p style="margin:4px 0">${fmtFinding(f)}</p>`).join("")}</div>` : ""}
    </div>`).join("")}</div>
    ${d.sensor_curve.length ? `<div class="card" style="margin-top:14px"><h3>Fuel in tank (sensor) - litres</h3><div style="height:260px"><canvas id="c-tank"></canvas></div>
      <p class="small muted">Sharp rises are refuels (matched to receipts); sharp falls faster than the engine can burn are drains.</p></div>` : ""}`);
  body.querySelectorAll("[data-e]").forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); Views.entryDetail(+a.dataset.e); }));
  if (d.sensor_curve.length) {
    UI.chart("c-tank", { type: "line", data: { labels: d.sensor_curve.map((p) => p.at.slice(5, 16).replace("T", " ")),
      datasets: [{ label: "Litres in tank", data: d.sensor_curve.map((p) => p.litres), borderColor: "#0f8b8d", pointRadius: 0, borderWidth: 1.5 }] },
      options: { scales: { x: { ticks: { maxTicksLimit: 12 } } } } });
  }
};
