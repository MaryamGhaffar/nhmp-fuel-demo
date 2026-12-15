/* Administration: hierarchy (M02), users & permissions (M01), stations & prices (M04), settings (M17), about. */
Views.hierarchy = async function () {
  const tree = await API.get("/api/units/tree");
  const isHq = App.me.permissions.includes("settings") && App.me.unit_id === 1;
  const node = (n) => `<li><b>${UI.esc(n.name)}</b> ${UI.badge(n.level, "blue")} <span class="small muted">${n.code} · ${n.vehicles} own vehicles</span>
    ${isHq ? `<a href="#" data-ren="${n.id}" class="small">rename</a>` : ""}${n.children.length ? `<ul>${n.children.map(node).join("")}</ul>` : ""}</li>`;
  App.view(`<div class="grid g2"><div class="card tree"><h3>Command hierarchy</h3><ul style="padding-left:0">${tree.map(node).join("")}</ul></div>
    <div class="card"><h3>How the chain works</h3>
      <p><b>Headquarters &gt; Region (Additional IG office) &gt; Zone &gt; Sector &gt; Beat (DSP office).</b></p>
      <ul><li>Every user and vehicle belongs to exactly one unit (REQ-02.3); users see their unit and everything below it (REQ-01.11).</li>
      <li>Beat patrol vehicles are verified by the DSP office; an office's own vehicles by the next superior office (REQ-09.1a).</li>
      <li>Reports move up one level at a time; figures aggregate Beat → Sector → Zone → Region → HQ (REQ-02.4).</li></ul>
      ${isHq ? `<h3>Add a unit</h3><div class="toolbar"><input id="h-name" placeholder="Name"><select id="h-level">${["region", "zone", "sector", "beat"].map((l) => `<option>${l}</option>`).join("")}</select>
        ${UI.unitSelect("h-parent", App.units, 1)}<button class="btn" id="h-add">Add</button></div>` : '<p class="small muted">Only the HQ administrator changes the hierarchy (REQ-02.2).</p>'}</div></div>`);
  document.querySelectorAll("[data-ren]").forEach((a) => (a.onclick = async (e) => {
    e.preventDefault();
    const name = prompt("New name");
    if (name) { await UI.run(() => API.post(`/api/units/${a.dataset.ren}/rename`, { name }), "Renamed."); App.loadSession().then(() => App.route()); }
  }));
  if (UI.$("#h-add")) UI.$("#h-add").onclick = async () => {
    await UI.run(() => API.post("/api/units", { name: UI.$("#h-name").value, level: UI.$("#h-level").value, parent_id: +UI.$("#h-parent").value }), "Unit added.");
    App.loadSession().then(() => App.route());
  };
};

const PERMS = ["dashboard_all", "officers", "enter_own", "enter_any", "explain", "verify", "cancel", "vehicles", "reports", "export", "audit", "settings"];

Views.users = async function () {
  const rows = await API.get("/api/users");
  const admin = App.me.permissions.includes("settings");
  App.view(`${admin ? `<div class="toolbar"><button class="btn" id="u-new">Create user</button><button class="btn sec" id="u-imp">Bulk import (CSV)</button></div>` : ""}
    <div class="card" style="padding:0">${UI.table([{ key: "service_no", label: "Service no." }, { key: "name", label: "Name" }, { key: "rank", label: "Rank" },
      { key: "role", label: "Role", fmt: (v) => UI.badge(v) }, { key: "unit", label: "Unit" },
      { key: "permissions", label: "Effective permissions (12)", fmt: (v) => `<span class="small">${v.join(", ")}</span>` },
      { key: "mfa", label: "MFA", fmt: (v) => (v ? "✔" : "-") }, { key: "locked", label: "Locked", fmt: (v) => (v ? UI.badge("locked", "red") : "") },
      { key: "device_revoked", label: "Device", fmt: (v, r) => (v ? UI.badge("revoked", "red") : `<span class="small">${UI.esc(r.device_id)}</span>`) }],
      rows, { onRow: (r) => Views.userEdit(r) })}</div>`);
  if (!admin) return;
  UI.$("#u-new").onclick = () => {
    const body = UI.modal("Create user", `<div class="form">${UI.field("Service number", '<input id="nu-sno">')}${UI.field("Name", '<input id="nu-name">')}
      ${UI.field("Rank", '<input id="nu-rank">')}${UI.field("Role", `<select id="nu-role">${["officer", "supervisory", "data_operator", "auditor", "administrator"].map((r) => `<option>${r}</option>`).join("")}</select>`)}
      ${UI.field("Unit", UI.unitSelect("nu-unit", App.units))}${UI.field("Temporary password (changed at first login)", '<input id="nu-pw" value="Temp-Pass-2026!">')}</div>
      <p><button class="btn" id="nu-go">Create</button></p>`);
    body.querySelector("#nu-go").onclick = async () => {
      await UI.run(() => API.post("/api/users", { service_no: UI.$("#nu-sno").value, name: UI.$("#nu-name").value, rank: UI.$("#nu-rank").value, role: UI.$("#nu-role").value, unit_id: +UI.$("#nu-unit").value, temp_password: UI.$("#nu-pw").value }), "User created.");
      UI.closeModal(); App.route();
    };
  };
  UI.$("#u-imp").onclick = () => Views.csvImport("Bulk import users", "/api/users/import", "service_no,name,rank,role,unit_code,temp_password\nOFF-1206,Kashif Ali,Asst Sub-Inspector,officer,B12,Temp-Pass-2026!\nOFF-1207,Sana Ijaz,Sub-Inspector,officer,B12,Temp-Pass-2026!");
};

Views.userEdit = function (u) {
  const admin = App.me.permissions.includes("settings");
  const body = UI.modal(`${u.name} (${u.service_no})`, `<p>${UI.badge(u.role)} ${UI.esc(u.unit)}</p>
    <h3>Individual permissions (REQ-01.10)</h3><div class="grid g4">${PERMS.map((p) => `<label class="small"><input type="checkbox" data-p="${p}" ${u.permissions.includes(p) ? "checked" : ""} ${admin ? "" : "disabled"}> ${p}</label>`).join("")}</div>
    <div class="toolbar" style="margin-top:14px"><button class="btn sec" id="ue-unlock">Unlock account</button><button class="btn red" id="ue-revoke">Revoke lost device</button></div>
    <p class="small muted">Accounts lock for 15 minutes after 5 failed attempts (REQ-01.3). Revoking a device ends its session immediately (REQ-01.6).</p>`);
  body.querySelectorAll("[data-p]").forEach((c) => (c.onchange = () => UI.run(() => API.post(`/api/users/${u.id}/permission`, { permission: c.dataset.p, granted: c.checked }), `${c.checked ? "Granted" : "Withdrawn"}: ${c.dataset.p}`)));
  body.querySelector("#ue-unlock").onclick = () => UI.run(() => API.post(`/api/users/${u.id}/unlock`), "Unlocked.");
  body.querySelector("#ue-revoke").onclick = async () => { await UI.run(() => API.post(`/api/users/${u.id}/revoke-device`), "Device revoked."); UI.closeModal(); App.route(); };
};

Views.stations = async function () {
  const [stations, prices] = await Promise.all([API.get("/api/stations", { include_pending: true }), API.get("/api/prices")]);
  const admin = App.me.permissions.includes("settings");
  App.view(`<div class="grid g2">
    <div class="card"><h3>National fuel station master list (REQ-04.1)</h3>${UI.table([{ key: "name", label: "Station" }, { key: "omc", label: "OMC" }, { key: "city", label: "City" },
      { key: "highway_km", label: "Highway / km" }, { key: "lat", label: "GPS", fmt: (v, r) => `<span class="mono small">${v.toFixed(4)}, ${r.lng.toFixed(4)}</span>` },
      { key: "approved", label: "Status", fmt: (v, r) => (v ? UI.badge("approved", "green") : admin ? `<button class="btn sm" data-ap="${r.id}">Approve officer proposal</button>` : UI.badge("proposed", "amber")) }], stations)}</div>
    <div class="card"><h3>Official prices: OGRA notifications (REQ-04.4)</h3>
      ${admin ? `<div class="toolbar"><select id="p-ft"><option>petrol</option><option>diesel</option></select><input id="p-d" type="date"><input id="p-p" type="number" step="0.01" placeholder="Rs/L" style="width:90px">
        <input id="p-r" placeholder="Notification ref."><button class="btn" id="p-go">Record revision</button></div>` : ""}
      ${UI.table([{ key: "fuel_type", label: "Fuel" }, { key: "effective_date", label: "Effective" }, { key: "price", label: "Rs/L", cls: "right", fmt: (v) => UI.num(v, 2) }, { key: "notification_ref", label: "Notification" }], prices)}
      <p class="small muted">Rule 11 compares every receipt's rate with the price in force on the filling date.</p></div></div>`);
  document.querySelectorAll("[data-ap]").forEach((b) => (b.onclick = async () => { await UI.run(() => API.post(`/api/stations/${b.dataset.ap}/approve`), "Approved."); App.route(); }));
  if (UI.$("#p-go")) UI.$("#p-go").onclick = async () => {
    await UI.run(() => API.post("/api/prices", { fuel_type: UI.$("#p-ft").value, effective_date: UI.$("#p-d").value, price: +UI.$("#p-p").value, notification_ref: UI.$("#p-r").value }), "Price recorded.");
    App.route();
  };
};

const SETTING_HELP = {
  amount_tolerance_rs: "Rule 3: Rs difference allowed", amount_tolerance_pct: "Rule 3: % difference allowed", average_tolerance_pct: "Rules 6/7: % from authorised average",
  late_entry_days: "Rule 8: days allowed", gps_radius_m: "Rule 10 and REQ-18.2: metres from station", rate_tolerance_rs: "Rule 11: Rs/L from official price",
  daily_limit_l: "Rule 13: litres per day", photo_span_minutes: "Rule 15: minutes between first and last photo", station_low_avg_count: "Rule 16: low windows at one station",
  idle_cap_hours_per_day: "REQ-11.3: idle hours allowed per day", tracker_stop_window_min: "REQ-18.3(a): minutes", tracker_speed_kmh: "REQ-18.3(b): km/h",
  tracker_distance_pct: "REQ-18.3(c): % difference", silent_mode: "REQ-08.7: record exceptions but do not send to officers", ocr_enabled: "REQ-17.1: OCR on/off",
  tracker_rules_advisory: "REQ-18.6: tracker rules advisory during pilot",
};

Views.settings = async function () {
  const unitId = App.settingsUnit || App.me.unit_id;
  const s = await API.get(`/api/settings/${unitId}`);
  App.view(`<div class="toolbar">Unit ${UI.unitSelect("s-unit", App.units.filter((u) => u.depth <= 2), unitId)}
    <span class="small muted">HQ sets national defaults; a Region or Zone may override them (REQ-08.6). The nearest override wins.</span></div>
    <div class="card">${UI.table([{ key: "k", label: "Parameter" }, { key: "h", label: "Meaning" }, { key: "d", label: "National default" }, { key: "e", label: `Effective for ${s.unit}` },
      { key: "k", label: "Override here", fmt: (k, r) => `<input data-k="${k}" value="${UI.esc(r.e)}" style="width:90px"> <button class="btn sm" data-save="${k}">Set</button> <button class="btn sec sm" data-clear="${k}">Clear</button>` }],
      Object.keys(s.effective).map((k) => ({ k, h: SETTING_HELP[k] || "", d: String(s.defaults[k]), e: String(s.effective[k]) })))}</div>
    <div class="card"><h3>Overrides in force</h3><pre class="mono">${UI.esc(JSON.stringify(s.overrides, null, 2))}</pre></div>
    <div class="card"><h3>Training environment (REQ-17.2)</h3><p>Start the application with <span class="mono">--training</span> (or the "Training" shortcut) to open a separate database
      marked TRAINING. Activity there never touches production data.</p></div>`);
  UI.$("#s-unit").onchange = (e) => { App.settingsUnit = +e.target.value; App.route(); };
  const save = async (key, value) => { await UI.run(() => API.post("/api/settings", { unit_id: unitId, key, value }), "Saved. Applies to new checks."); App.route(); };
  document.querySelectorAll("[data-save]").forEach((b) => (b.onclick = () => save(b.dataset.save, document.querySelector(`[data-k="${b.dataset.save}"]`).value)));
  document.querySelectorAll("[data-clear]").forEach((b) => (b.onclick = () => save(b.dataset.clear, null)));
};

Views.about = async function () {
  const sc = await API.get("/api/demo/scenarios");
  App.view(`<div class="grid g2"><div class="card"><h3>What this demonstration shows</h3>
    <p>A working model of the NHMP Fuel Accountability System (SRS v1.0), running entirely on this computer: a local API (FastAPI), a local database (SQLite) and this window.
    The production system uses the same design on Django, PostgreSQL and a Flutter Android app (SRS Section 6).</p>
    <ol><li>Sign in as an <b>officer</b> to use the mobile app simulator: record a filling with four photographs.</li>
      <li>Sign in as the <b>DSP Beat-12</b> to verify, object, and bulk-verify in the queue.</li>
      <li>Open <b>360° Accountability</b> to compare the register with the GPS tracker, the tank sensor and the AI checks.</li>
      <li>Sign in as <b>Sector / Zone / Region</b> to issue monthly reports up the chain; print or export them.</li>
      <li>Sign in as the <b>auditor</b> to search the tamper-evident audit trail.</li></ol>
    <p><a href="/docs" target="_blank">Open the API documentation</a> (every endpoint can be tried there).</p></div>
    <div class="card"><h3>Irregularities planted in the demo data</h3>${UI.table([{ key: "vehicle", label: "Vehicle" }, { key: "what_to_look_for", label: "What to look for" }], sc)}</div></div>`);
};
