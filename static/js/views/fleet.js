/* Vehicle register (M03), custody and static duty (M10, M11), GPS tracker (M18). */
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

Views.vehicles = async function () {
  const rows = await API.get("/api/vehicles");
  const canEdit = App.me.permissions.includes("vehicles");
  App.view(`
    ${canEdit ? `<div class="toolbar"><button class="btn" id="v-new">Register vehicle</button><button class="btn sec" id="v-imp">Bulk import from spreadsheet (CSV)</button></div>` : ""}
    <div class="card" style="padding:0">${UI.table([
      { key: "reg_no", label: "Registration" }, { key: "category", label: "Category" }, { key: "make_model", label: "Make/model" }, { key: "call_sign", label: "Call sign" },
      { key: "fuel_type", label: "Fuel" }, { key: "authorised_avg", label: "Auth km/L", cls: "right" }, { key: "tank_capacity", label: "Tank L", cls: "right" },
      { key: "idle_rate", label: "Idle L/h", cls: "right" }, { key: "daily_standard", label: "Daily L", cls: "right" },
      { key: "full_tank_day", label: "Full-tank day", fmt: (v) => DAYS[v] }, { key: "tracker_id", label: "Tracker" },
      { key: "fuel_sensor_id", label: "Tank sensor", fmt: (v) => v || "-" }, { key: "unit", label: "Unit" },
      { key: "active", label: "Status", fmt: (v) => (v ? UI.badge("active", "green") : UI.badge("inactive", "grey")) }],
      rows, { onRow: (r) => Views.vehicleProfile(r.id) })}</div>
    <p class="small muted">Vehicles are never deleted, only marked inactive (REQ-03.3). Registration is portal-only, by an administrator (REQ-03.1).</p>`);
  if (!canEdit) return;
  UI.$("#v-new").onclick = () => Views.vehicleForm();
  UI.$("#v-imp").onclick = () => Views.csvImport("Bulk import vehicles", "/api/vehicles/import",
    "reg_no,category,make_model,call_sign,fuel_type,authorised_avg,tank_capacity,idle_rate,daily_standard,full_tank_day,tracker_id,unit_code\nIDP-1206,patrol,Toyota Corolla 1.6,Mobile 12-6,petrol,11,50,1.2,30,6,TLT-1206,B12\nIDP-1207,patrol,Honda Civic 1.8,Mobile 12-7,petrol,10.5,47,1.3,30,0,TLT-1207,B12\nIDP-1201,patrol,Duplicate test,,petrol,11,50,1.2,30,0,,B12");
};

Views.vehicleForm = function (v = {}) {
  const units = App.units;
  const body = UI.modal(v.id ? `Edit ${v.reg_no}` : "Register vehicle", `<div class="form">
    ${UI.field("Registration number", `<input id="vf-reg" value="${UI.esc(v.reg_no || "")}" ${v.id ? "disabled" : ""}>`)}
    ${UI.field("Category", `<select id="vf-cat">${["patrol", "office", "other"].map((c) => `<option ${v.category === c ? "selected" : ""}>${c}</option>`).join("")}</select>`)}
    ${UI.field("Make / model", `<input id="vf-mm" value="${UI.esc(v.make_model || "")}">`)}${UI.field("Call sign", `<input id="vf-cs" value="${UI.esc(v.call_sign || "")}">`)}
    ${UI.field("Fuel type", `<select id="vf-ft">${["petrol", "diesel"].map((c) => `<option ${v.fuel_type === c ? "selected" : ""}>${c}</option>`).join("")}</select>`)}
    ${UI.field("Authorised average (km/L)", `<input id="vf-avg" type="number" step="0.1" value="${v.authorised_avg || 11}">`)}
    ${UI.field("Tank capacity (L)", `<input id="vf-tank" type="number" value="${v.tank_capacity || 50}">`)}
    ${UI.field("Idling rate (L/hour)", `<input id="vf-idle" type="number" step="0.1" value="${v.idle_rate || 1.2}">`)}
    ${UI.field("Daily fuel standard (L)", `<input id="vf-daily" type="number" value="${v.daily_standard || 30}">`)}
    ${UI.field("Weekly full-tank day", `<select id="vf-day">${DAYS.map((d, i) => `<option value="${i}" ${v.full_tank_day === i ? "selected" : ""}>${d}</option>`).join("")}</select>`)}
    ${UI.field("Tracker device ID", `<input id="vf-trk" value="${UI.esc(v.tracker_id || "")}">`)}
    ${UI.field("Fuel-tank sensor ID (optional)", `<input id="vf-sen" value="${UI.esc(v.fuel_sensor_id || "")}">`)}
    ${UI.field("Command unit", UI.unitSelect("vf-unit", units, v.unit_id))}
    ${UI.field("Status", `<select id="vf-act"><option value="true">active</option><option value="false" ${v.active === false ? "selected" : ""}>inactive</option></select>`)}
    </div><p><button class="btn" id="vf-go">Save</button></p>`);
  body.querySelector("#vf-go").onclick = async () => {
    const data = { reg_no: UI.$("#vf-reg").value, category: UI.$("#vf-cat").value, make_model: UI.$("#vf-mm").value, call_sign: UI.$("#vf-cs").value,
      fuel_type: UI.$("#vf-ft").value, authorised_avg: UI.$("#vf-avg").value, tank_capacity: UI.$("#vf-tank").value, idle_rate: UI.$("#vf-idle").value,
      daily_standard: UI.$("#vf-daily").value, full_tank_day: UI.$("#vf-day").value, tracker_id: UI.$("#vf-trk").value, fuel_sensor_id: UI.$("#vf-sen").value,
      unit_id: UI.$("#vf-unit").value, active: UI.$("#vf-act").value === "true" };
    await UI.run(() => (v.id ? API.put(`/api/vehicles/${v.id}`, { data }) : API.post("/api/vehicles", { data })), "Saved.");
    UI.closeModal();
    App.route();
  };
};

/* Generic spreadsheet import with validation preview before commit (REQ-03.4, REQ-01.12). */
Views.csvImport = function (title, url, sample, extra = {}) {
  const body = UI.modal(title, `<p class="small muted">Paste CSV exported from Excel (or choose a file). Press <b>Preview</b> to validate; nothing is saved until <b>Commit</b>.</p>
    <input type="file" id="ci-file" accept=".csv,text/csv"><textarea id="ci-text" rows="8" style="width:100%;margin-top:8px" class="mono">${UI.esc(sample)}</textarea>
    <div class="toolbar" style="margin-top:8px"><button class="btn sec" id="ci-prev">Preview</button><button class="btn" id="ci-commit" disabled>Commit</button></div><div id="ci-out"></div>`);
  if (extra.report) { body.querySelector("#ci-prev").textContent = "Import"; body.querySelector("#ci-commit").classList.add("hidden"); }
  body.querySelector("#ci-file").onchange = async (e) => (UI.$("#ci-text").value = await e.target.files[0].text());
  const send = async (commit) => {
    const r = await UI.run(() => API.post(url, { text: UI.$("#ci-text").value, commit, ...extra }));
    if (r.rows) {
      const cols = Object.keys(r.rows[0] || {}).filter((k) => k !== "errors").map((k) => ({ key: k, label: k }));
      UI.$("#ci-out").innerHTML = `<p>${r.valid ? UI.badge("All rows valid", "green") : UI.badge("Fix errors before commit", "red")} ${r.committed ? UI.badge("Committed", "blue") : ""}</p>` +
        UI.table([...cols, { key: "errors", label: "Errors", fmt: (v) => v.map((x) => UI.badge(x, "red")).join("") }], r.rows);
      UI.$("#ci-commit").disabled = !r.valid || r.committed;
    } else {
      UI.$("#ci-out").innerHTML = `<pre class="mono">${UI.esc(JSON.stringify(r, null, 2))}</pre>`;
    }
    if (commit) App.route();
  };
  body.querySelector("#ci-prev").onclick = () => send(false);
  body.querySelector("#ci-commit").onclick = () => send(true);
};

/* Vehicle profile (REQ-03.5). */
Views.vehicleProfile = async function (id) {
  const p = await UI.run(() => API.get(`/api/vehicles/${id}/profile`));
  const v = p.vehicle;
  const body = UI.modal(`Vehicle ${v.reg_no} · ${v.make_model}`, `
    <div class="toolbar">${UI.badge(v.category)} ${UI.badge(v.fuel_type)} ${v.active ? UI.badge("active", "green") : UI.badge("inactive", "grey")}
      <span class="muted small">${UI.esc(v.unit)}</span><span class="sp"></span>
      ${App.me.permissions.includes("vehicles") ? '<button class="btn sec sm" id="vp-edit">Edit</button>' : ""}
      <button class="btn sec sm" id="vp-360">360° view</button></div>
    <div class="grid g4">
      <div class="kpi"><div class="v">${v.authorised_avg}</div><div class="l">Authorised km/L</div></div>
      <div class="kpi"><div class="v">${v.tank_capacity} L</div><div class="l">Tank · full on ${DAYS[v.full_tank_day]}</div></div>
      <div class="kpi"><div class="v">${p.tracker.online ? "Online" : "Offline"}</div><div class="l">Tracker ${UI.esc(v.tracker_id || "none")} ${p.tracker.last_position ? "· " + UI.dt(p.tracker.last_position.at) : ""}</div></div>
      <div class="kpi ${p.open_exceptions.length ? "warn" : ""}"><div class="v">${p.open_exceptions.length}</div><div class="l">Open exceptions</div></div></div>
    <div class="grid g2" style="margin-top:14px">
      <div class="card"><h3>Weekly full-to-full average trend</h3><div style="height:220px"><canvas id="vp-trend"></canvas></div></div>
      <div class="card"><h3>Monthly</h3>${UI.table([{ key: "month", label: "Month" }, { key: "litres", label: "Litres", fmt: (x) => UI.num(x, 1) }, { key: "km", label: "Km", fmt: (x) => UI.num(x) },
        { key: "average", label: "Avg", fmt: (x) => UI.num(x, 2) }, { key: "status", label: "Status", fmt: UI.monthStatus }], p.monthly)}</div></div>
    <div class="grid g2"><div class="card"><h3>Custodian history</h3>${UI.table([{ key: "date", label: "Date" }, { key: "shift", label: "Shift" }, { key: "officer", label: "Officer" },
      { key: "confirmed", label: "Confirmed", fmt: (x) => (x ? "✔" : "-") }], p.custody.slice(0, 14))}</div>
      <div class="card"><h3>Fuel entries</h3>${UI.table(ENTRY_COLS.filter((c) => ["id", "filled_at", "quantity", "odometer", "status", "exceptions"].includes(c.key)), p.entries.slice(0, 40), { onRow: (r) => Views.entryDetail(r.id) })}</div></div>`);
  if (body.querySelector("#vp-edit")) body.querySelector("#vp-edit").onclick = () => Views.vehicleForm({ ...v, unit_id: v.unit_id });
  body.querySelector("#vp-360").onclick = () => Views.accountabilityVehicle(v.id);
  UI.chart("vp-trend", { type: "line", data: { labels: p.weekly.map((w) => w.closing.slice(5)), datasets: [
    { label: "Full-to-full km/L", data: p.weekly.map((w) => w.average), borderColor: "#0b3d6b", tension: .2 },
    { label: "Authorised", data: p.weekly.map(() => v.authorised_avg), borderColor: "#b8c6d4", borderDash: [5, 5], pointRadius: 0 },
    { label: "-10% tolerance", data: p.weekly.map(() => v.authorised_avg * 0.9), borderColor: "#e3a3a3", borderDash: [2, 4], pointRadius: 0 }] } });
};

/* Custody (M10) and static duty (M11). */
Views.custody = async function () {
  const [custody, duties] = await Promise.all([API.get("/api/custody"), API.get("/api/static-duty")]);
  const canAssign = App.me.permissions.includes("officers"), canDecide = App.me.permissions.includes("verify");
  const [vehicles, users] = canAssign ? await Promise.all([API.get("/api/vehicles"), API.get("/api/users")]) : [[], []];
  App.view(`
    <div class="card"><h3>Static duty (idling) records</h3>
      <p class="small muted">Approved hours × idling rate are allowed in the average, up to 6 hours a day, and compared with the tracker's engine-on idle hours (REQ-11.3, REQ-18.7).</p>
      ${UI.table([{ key: "started_at", label: "Started", fmt: UI.dt }, { key: "reg_no", label: "Vehicle" }, { key: "officer", label: "Officer" },
        { key: "location", label: "Location" }, { key: "reason", label: "Reason" }, { key: "ac_on", label: "A/C", fmt: (v) => (v ? "On" : "Off") },
        { key: "hours", label: "Hours", cls: "right" }, { key: "allowed_litres", label: "Allowed L", cls: "right" },
        { key: "tracker_idle_hours", label: "Tracker idle h", cls: "right", fmt: (v) => UI.num(v, 1) },
        { key: "idle_check", label: "Tracker check", fmt: (v) => (v ? UI.badge("T6 Idle over-claim", "red", v) : "") },
        { key: "decision", label: "Decision", fmt: (v, r) => (v === "pending" && canDecide && r.ended_at ? `<button class="btn green sm" data-sd="${r.id}" data-ok="1">Approve</button> <button class="btn red sm" data-sd="${r.id}" data-ok="0">Reject</button>` : UI.badge(v, v === "approved" ? "green" : v === "rejected" ? "red" : "grey")) }],
        duties)}</div>
    <div class="card"><h3>Vehicle assignment per shift (from the duty roster)</h3>
      ${canAssign ? `<div class="toolbar"><select id="c-v">${vehicles.map((v) => `<option value="${v.id}">${v.reg_no}</option>`).join("")}</select>
        <select id="c-o">${users.filter((u) => u.role === "officer").map((u) => `<option value="${u.id}">${UI.esc(u.name)}</option>`).join("")}</select>
        <input type="date" id="c-d" value="${UI.localIso().slice(0, 10)}"><select id="c-s"><option>Morning (07-15)</option><option>Evening (15-23)</option><option>Night (23-07)</option></select>
        <button class="btn" id="c-go">Assign</button></div>` : ""}
      ${UI.table([{ key: "shift_date", label: "Date" }, { key: "shift", label: "Shift" }, { key: "reg_no", label: "Vehicle" }, { key: "officer", label: "Officer" },
        { key: "confirmed", label: "Officer confirmed", fmt: (v, r) => (v ? `✔ odometer ${UI.num(r.confirm_odometer)}` : UI.badge("awaiting", "amber")) }], custody.slice(0, 80))}</div>`);
  document.querySelectorAll("[data-sd]").forEach((b) => (b.onclick = async (e) => {
    e.stopPropagation();
    await UI.run(() => API.post(`/api/static-duty/${b.dataset.sd}/decide`, { approve: b.dataset.ok === "1" }), "Decision recorded.");
    App.route();
  }));
  if (UI.$("#c-go")) UI.$("#c-go").onclick = async () => {
    await UI.run(() => API.post("/api/custody", { vehicle_id: +UI.$("#c-v").value, officer_id: +UI.$("#c-o").value, shift_date: UI.$("#c-d").value, shift: UI.$("#c-s").value }), "Assigned; officer notified.");
    App.route();
  };
};

/* GPS tracker: Route 1 import, fleet map, import history (M18). */
Views.tracker = async function () {
  const [map, batches, stations] = await Promise.all([API.get("/api/tracker/fleet-map"), API.get("/api/tracker/batches"), API.get("/api/stations")]);
  const pts = map.filter((m) => m.lat);
  const all = [...pts, ...stations];
  const lats = all.map((p) => p.lat), lngs = all.map((p) => p.lng);
  const [a, b, c, d] = [Math.min(...lats) - 0.1, Math.max(...lats) + 0.1, Math.min(...lngs) - 0.1, Math.max(...lngs) + 0.1];
  const W = 760, H = 460, x = (g) => ((g - c) / (d - c)) * W, y = (t) => H - ((t - a) / (b - a)) * H;
  App.view(`
    <div class="grid g2">
      <div class="card"><h3>Fleet map: last known position (read-only, REQ-18.10)</h3>
        <svg class="map" viewBox="0 0 ${W} ${H}" width="100%">
          ${stations.map((s) => `<rect x="${x(s.lng) - 4}" y="${y(s.lat) - 4}" width="8" height="8" fill="#0b3d6b"><title>${UI.esc(s.name)}</title></rect>`).join("")}
          ${pts.map((p) => `<g><circle cx="${x(p.lng)}" cy="${y(p.lat)}" r="7" fill="${p.online ? "#0f8b8d" : "#c0392b"}"><title>${p.reg_no} ${p.at}</title></circle>
            <text x="${x(p.lng) + 9}" y="${y(p.lat) + 4}" font-size="11">${p.reg_no}</text></g>`).join("")}
        </svg><div class="legend small"><span style="color:#0f8b8d">● online</span><span style="color:#c0392b">● offline</span><span style="color:#0b3d6b">■ fuel station</span>
        <span class="muted">Offline schematic (no internet); production uses a map service.</span></div></div>
      <div class="card"><h3>Vehicles</h3>${UI.table([{ key: "reg_no", label: "Vehicle" }, { key: "unit", label: "Unit" }, { key: "tracker_id", label: "Tracker" },
        { key: "at", label: "Last fix", fmt: UI.dt }, { key: "online", label: "Status", fmt: (v, r) => (!r.tracker_id ? UI.badge("no tracker", "grey") : v ? UI.badge("online", "green") : UI.badge("offline", "red")) }], map)}</div></div>
    <div class="card"><h3>Route 1: import AskTrack vendor reports (REQ-18.4, REQ-18.11)</h3>
      <p class="small muted">Download the Mileage Report (ODO) or Working (IGN/IDLE) report from AskTrack, then import it here. Records are matched by registration number,
      stored read-only with their source and import time, and logged in the audit trail. A Consolidated Mileage Report is reconciled against the daily figures.</p>
      <div class="toolbar"><button class="btn sec" data-rep="mileage">Import Mileage Report (ODO)</button><button class="btn sec" data-rep="working">Import Working (IGN/IDLE)</button>
        <button class="btn sec" data-rep="consolidated">Reconcile Consolidated Mileage</button>
        <button class="btn sec" data-rep="sensor">Import fuel-tank sensor readings</button></div>
      ${UI.table([{ key: "created_at", label: "When", fmt: UI.dt }, { key: "report", label: "Report" }, { key: "file_name", label: "File" },
        { key: "rows_loaded", label: "Loaded", cls: "right" }, { key: "rows_rejected", label: "Rejected", cls: "right" }, { key: "file_sha256", label: "SHA-256", fmt: (v) => `<span class="mono">${UI.esc((v || "").slice(0, 16))}…</span>` }], batches, { empty: "No manual imports yet (demo data was loaded at set-up)." })}</div>`);
  const today = UI.now(), iso = (n) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n).toISOString().slice(0, 10);
  const samples = {
    mileage: `Vehicle,Date,Start ODO,End ODO,Distance (km)\nIDP-1206,${iso(-2)},10000,10150,150\nIDP-9999,${iso(-2)},1,2,1`,
    working: `Vehicle,Date,Ignition (h),Idle (h)\nIDP-1201,${iso(0)},6.5,1.8`,
    consolidated: `Vehicle,From,To,Distance (km)\nIDP-1201,${iso(-10)},${iso(-1)},1500\nIDP-1203,${iso(-10)},${iso(-1)},1400`,
    sensor: `Vehicle,Time,Litres,Ignition\nIDP-1201,${iso(0)}T02:00,41.0,0\nIDP-1201,${iso(0)}T02:20,30.5,0\nIDP-1201,${iso(0)}T02:40,30.4,0`,
  };
  document.querySelectorAll("[data-rep]").forEach((btn) => (btn.onclick = () => Views.csvImport(btn.textContent, "/api/tracker/import", samples[btn.dataset.rep], { report: btn.dataset.rep, file_name: btn.dataset.rep + ".csv" })));
};
