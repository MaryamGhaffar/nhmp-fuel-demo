/* Dashboards (M14): month and unit selectors, indicators, charts, vehicle status, drill-down. */
Views.dashboard = async function () {
  const unit = App.dashUnit || App.me.unit_id;
  const d = await API.get("/api/dashboard", { month: App.month, unit_id: unit });
  const k = d.kpi;
  const kpi = (label, value, opts = {}) =>
    `<div class="kpi ${opts.warn ? "warn" : ""} ${opts.go ? "click" : ""}" ${opts.go ? `data-go="${opts.go}"` : ""}><div class="v">${value}</div><div class="l">${label}</div></div>`;
  App.view(`
    <div class="toolbar">Month ${UI.monthSelect("d-month", App.month)} Command unit ${UI.unitSelect("d-unit", App.units, unit)}
      <span class="sp"></span><span class="muted small">${UI.esc(d.unit.path)}</span></div>
    <div class="grid g4">
      ${kpi("Litres issued", UI.num(k.litres))}
      ${kpi("Rupees", "Rs " + UI.num(k.rupees))}
      ${kpi("Kilometres (tracker first)", UI.num(k.km))}
      ${kpi("Rs per km", UI.num(k.rs_per_km, 2))}
      ${kpi("Fleet average km/L", UI.num(k.fleet_average, 2))}
      ${kpi("Vehicles requiring action", k.vehicles_requiring_action, { warn: k.vehicles_requiring_action > 0, go: "action" })}
      ${kpi("Entries with exceptions", k.exception_entries, { warn: k.exception_entries > 0, go: "exceptions" })}
      ${kpi("Pending verification", k.pending_verification, { go: "pending" })}
      ${kpi("Unaccounted fuel (L)", UI.num(k.unaccounted_l, 1), { warn: k.unaccounted_l > 0 })}
      ${kpi("Share of portal entries", UI.num(k.portal_share_pct, 1) + "%", { go: "portal" })}
      ${kpi("Vehicles (patrol / office)", `${k.patrol} / ${k.office}`)}
      ${kpi("Fuel entries", UI.num(k.entries))}
    </div>
    <div class="grid g2" style="margin-top:16px">
      <div class="card"><h3>Actual vs authorised average (km/L)</h3><div style="height:260px"><canvas id="c-avg"></canvas></div></div>
      <div class="card"><h3>Daily litres</h3><div style="height:260px"><canvas id="c-daily"></canvas></div></div>
      <div class="card"><h3>Litres per vehicle</h3><div style="height:260px"><canvas id="c-litres"></canvas></div></div>
      <div class="card"><h3>Exceptions by type</h3><div style="height:260px"><canvas id="c-exc"></canvas></div></div>
    </div>
    ${d.charts.comparison.length ? `<div class="card"><h3>Comparison across subordinate units</h3>
      ${UI.table([{ key: "unit", label: "Unit" }, { key: "vehicles", label: "Vehicles", cls: "right" }, { key: "litres", label: "Litres", cls: "right", fmt: (v) => UI.num(v) },
        { key: "km", label: "Km", cls: "right", fmt: (v) => UI.num(v) }, { key: "rs_per_km", label: "Rs/km", cls: "right", fmt: (v) => UI.num(v, 2) },
        { key: "fleet_average", label: "Avg km/L", cls: "right", fmt: (v) => UI.num(v, 2) },
        { key: "vehicles_requiring_action", label: "Need action", cls: "right" }, { key: "exception_entries", label: "Exception entries", cls: "right" }],
        d.charts.comparison, { onRow: (r) => { App.dashUnit = r.unit_id; App.route(); } })}
      <div style="height:220px;margin-top:10px"><canvas id="c-cmp"></canvas></div></div>` : ""}
    <div class="card"><h3>Vehicle status: actual vs authorised (click a vehicle to drill down)</h3>
      <div class="toolbar"><select id="d-cat"><option value="">Patrol and office vehicles</option><option value="patrol">Patrol only</option><option value="office">Office only</option></select></div>
      <div id="d-table"></div></div>`);

  const vehicles = d.vehicles;
  const drawTable = () => {
    const cat = UI.$("#d-cat").value;
    UI.$("#d-table").innerHTML = UI.table([
      { key: "reg_no", label: "Vehicle" }, { key: "unit", label: "Unit" }, { key: "category", label: "Type" },
      { key: "entries", label: "Entries", cls: "right" }, { key: "litres", label: "Litres", cls: "right", fmt: (v) => UI.num(v, 1) },
      { key: "km", label: "Km", cls: "right", fmt: (v, r) => UI.num(v) + ` <span class="small muted">${r.km_source}</span>` },
      { key: "average", label: "Actual km/L", cls: "right", fmt: (v) => UI.num(v, 2) },
      { key: "authorised_avg", label: "Authorised", cls: "right", fmt: (v) => UI.num(v, 1) },
      { key: "variance_pct", label: "Variance", cls: "right", fmt: (v) => (v === null ? "-" : `<b style="color:${Math.abs(v) > 10 ? "var(--red)" : "inherit"}">${v > 0 ? "+" : ""}${UI.num(v, 1)}%</b>`) },
      { key: "expected_l", label: "Expected L (tracker)", cls: "right", fmt: (v) => UI.num(v, 1) },
      { key: "unaccounted_l", label: "Unaccounted L", cls: "right", fmt: (v) => (v ? `<b style="color:var(--red)">${UI.num(v, 1)}</b>` : "-") },
      { key: "status", label: "Monthly status", fmt: (v) => UI.monthStatus(v) },
      { key: "exception_codes", label: "Exceptions", fmt: (v) => UI.codes(v) },
    ], vehicles.filter((v) => !cat || (cat === "patrol" ? v.category === "patrol" : v.category !== "patrol")),
    { onRow: (r) => Views.vehicleProfile(r.vehicle_id) });
  };
  drawTable();
  UI.$("#d-cat").onchange = drawTable;
  UI.$("#d-month").onchange = (e) => { App.month = e.target.value; App.route(); };
  UI.$("#d-unit").onchange = (e) => { App.dashUnit = +e.target.value; App.route(); };
  document.querySelectorAll("[data-go]").forEach((el) => (el.onclick = () => {
    const go = el.dataset.go;
    App.entryFilter = { month: App.month, unit_id: unit, ...(go === "exceptions" ? { exception: true } : {}), ...(go === "pending" ? { status: "pending" } : {}), ...(go === "portal" ? { source: "portal" } : {}) };
    if (go === "action") { UI.$("#d-table").scrollIntoView({ behavior: "smooth" }); return; }
    location.hash = "#/entries";
  }));

  const regs = vehicles.map((v) => v.reg_no);
  UI.chart("c-avg", { type: "bar", data: { labels: regs, datasets: [
    { label: "Actual", data: vehicles.map((v) => v.average), backgroundColor: vehicles.map((v) => (v.variance_pct !== null && Math.abs(v.variance_pct) > 10 ? "#c0392b" : "#0f8b8d")) },
    { label: "Authorised", data: vehicles.map((v) => v.authorised_avg), backgroundColor: "#b8c6d4" }] } });
  UI.chart("c-daily", { type: "line", data: { labels: d.charts.daily_litres.map((x) => x.day.slice(8)), datasets: [{ label: "Litres", data: d.charts.daily_litres.map((x) => x.litres), borderColor: "#0b3d6b", fill: true, backgroundColor: "rgba(11,61,107,.08)", tension: .25 }] } });
  UI.chart("c-litres", { type: "bar", data: { labels: regs, datasets: [{ label: "Litres drawn", data: vehicles.map((v) => v.litres), backgroundColor: "#0b3d6b" }, { label: "Expected (tracker)", data: vehicles.map((v) => v.expected_l), backgroundColor: "#7fc8c6" }] } });
  UI.chart("c-exc", { type: "bar", data: { labels: d.charts.exceptions_by_type.map((x) => `${x.code} ${x.title}`), datasets: [{ label: "Exceptions", data: d.charts.exceptions_by_type.map((x) => x.count), backgroundColor: "#c0392b" }] }, options: { indexAxis: "y", plugins: { legend: { display: false } } } });
  if (d.charts.comparison.length) UI.chart("c-cmp", { type: "bar", data: { labels: d.charts.comparison.map((x) => x.unit), datasets: [{ label: "Fleet average km/L", data: d.charts.comparison.map((x) => x.fleet_average), backgroundColor: "#0f8b8d" }, { label: "Rs per km", data: d.charts.comparison.map((x) => x.rs_per_km), backgroundColor: "#0b3d6b" }] } });
};

/* Officer accountability view (REQ-14.5). */
Views.officers = async function () {
  const rows = await API.get("/api/officers", { month: App.month });
  App.view(`<div class="toolbar">Month ${UI.monthSelect("o-month", App.month)}</div><div class="card">
    ${UI.table([{ key: "name", label: "Officer" }, { key: "rank", label: "Rank" }, { key: "service_no", label: "Service no." },
      { key: "entries", label: "Entries", cls: "right" }, { key: "litres", label: "Litres", cls: "right", fmt: (v) => UI.num(v, 1) },
      { key: "rupees", label: "Rupees", cls: "right", fmt: (v) => UI.num(v) }, { key: "exceptions", label: "Exceptions", cls: "right", fmt: (v) => (v ? UI.badge(v, "red") : "0") },
      { key: "objections", label: "Objections", cls: "right" }, { key: "verified", label: "Verified", cls: "right" },
      { key: "late", label: "Late", cls: "right" }, { key: "unaccounted", label: "Unaccounted L", cls: "right", fmt: (v) => (v ? `<b style="color:var(--red)">${UI.num(v, 1)}</b>` : "-") }],
      rows, { onRow: (r) => { App.entryFilter = { month: App.month, officer_id: r.officer_id }; location.hash = "#/entries"; } })}</div>`);
  UI.$("#o-month").onchange = (e) => { App.month = e.target.value; App.route(); };
};

Views.notifications = async function () {
  const rows = await API.get("/api/notifications");
  App.view(`<div class="card">${UI.table([{ key: "created_at", label: "When", fmt: UI.dt }, { key: "kind", label: "Type", fmt: (v) => UI.badge(v) },
    { key: "message", label: "Message" }, { key: "link", label: "", fmt: (v) => (v ? `<a href="${UI.esc(v)}">Open</a>` : "") }], rows, { empty: "No alerts." })}</div>`);
  API.post("/api/notifications/read");
};
