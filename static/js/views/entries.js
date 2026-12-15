/* Fuel entry register (REQ-05.12), entry detail (REQ-05.13) and portal entry (REQ-05.11). */
const ENTRY_COLS = [
  { key: "id", label: "#", fmt: (v, r) => `${v}${r.after_issue ? ' <span class="b amber" title="Recorded after the monthly report was issued">after issue</span>' : ""}` },
  { key: "filled_at", label: "Filled", fmt: UI.dt, cls: "nowrap" },
  { key: "reg_no", label: "Vehicle" }, { key: "officer", label: "Officer" }, { key: "station", label: "Station" },
  { key: "receipt_no", label: "Receipt" }, { key: "quantity", label: "Litres", cls: "right", fmt: (v) => UI.num(v, 2) },
  { key: "amount", label: "Rs", cls: "right", fmt: (v) => UI.num(v) }, { key: "odometer", label: "Odometer", cls: "right", fmt: (v) => UI.num(v) },
  { key: "full_tank", label: "Full", fmt: (v) => (v ? UI.badge("FULL", "blue") : "") },
  { key: "source", label: "Source", fmt: (v) => (v === "portal" ? UI.badge("Entered on portal", "amber") : '<span class="small muted">mobile</span>') },
  { key: "status", label: "Status", fmt: (v) => UI.status(v) },
  { key: "exceptions", label: "Exceptions / advisories", fmt: (v, r) => UI.codes(v) + UI.codes(r.advisories, "amber") },
];

Views.entries = async function () {
  const f = Object.assign({ month: App.month }, App.entryFilter || {});
  App.entryFilter = null;
  const isOfficer = App.me.role === "officer";
  const vehicles = isOfficer ? [] : await API.get("/api/vehicles");
  const rows = await API.get("/api/entries", f);
  const sel = (id, opts, val) => `<select id="${id}"><option value="">${opts[0]}</option>${opts[1].map(([v, t]) => `<option value="${v}" ${String(val ?? "") === String(v) ? "selected" : ""}>${UI.esc(t)}</option>`).join("")}</select>`;
  App.view(`
    <div class="toolbar">
      ${UI.monthSelect("f-month", f.month)}
      ${isOfficer ? "" : UI.unitSelect("f-unit", App.units, f.unit_id, true)}
      ${isOfficer ? "" : sel("f-vehicle", ["All vehicles", vehicles.map((v) => [v.id, v.reg_no])], f.vehicle_id)}
      ${sel("f-status", ["Any status", [["pending", "Pending verification"], ["objected", "Objection raised"], ["explained", "Explained"], ["verified", "Verified"], ["cancelled", "Cancelled"]]], f.status)}
      ${sel("f-exc", ["With or without exception", [["true", "With exception"], ["false", "No exception"]]], f.exception)}
      ${sel("f-src", ["Mobile and portal", [["mobile", "Mobile app"], ["portal", "Entered on portal"]]], f.source)}
      <span class="sp"></span><span class="muted">${rows.length} entries · ${UI.num(rows.filter((r) => r.status !== "cancelled").reduce((a, r) => a + r.quantity, 0), 1)} L (cancelled excluded)</span>
    </div>
    <div class="card" style="padding:0">${UI.table(ENTRY_COLS, rows, { onRow: (r) => Views.entryDetail(r.id), rowClass: (r) => (r.status === "cancelled" ? "struck" : "") })}</div>`);
  const refresh = () => {
    App.entryFilter = {
      month: UI.$("#f-month").value, unit_id: UI.$("#f-unit")?.value || "", vehicle_id: UI.$("#f-vehicle")?.value || "",
      status: UI.$("#f-status").value, exception: UI.$("#f-exc").value, source: UI.$("#f-src").value, officer_id: f.officer_id || "",
    };
    App.month = App.entryFilter.month;
    App.route();
  };
  document.querySelectorAll(".toolbar select").forEach((s) => (s.onchange = refresh));
};

Views.entryDetail = async function (id) {
  const d = await UI.run(() => API.get(`/api/entries/${id}`));
  const e = d.entry, me = App.me, st = e.status;
  const can = (p) => me.permissions.includes(p);
  const actions = [];
  if (can("verify") && ["pending", "explained"].includes(st)) actions.push(["verified", "Verify", "green"]);
  if (can("verify") && ["pending", "explained", "verified"].includes(st)) actions.push(["objected", "Raise objection", "amber"]);
  if (can("cancel") && ["pending", "objected", "explained"].includes(st)) actions.push(["cancelled", "Cancel entry", "red"]);
  if (can("explain") && st === "objected" && e.officer_id === me.id) actions.push(["explained", "Submit explanation", ""]);
  const exc = d.findings.filter((f) => f.severity === "exception"), adv = d.findings.filter((f) => f.severity === "advisory");
  const body = UI.modal(`Fuel entry #${e.id} · ${d.vehicle.reg_no}`, `
    <div class="toolbar">${UI.status(st)} ${e.source === "portal" ? UI.badge("Entered on portal", "amber") : UI.badge("Mobile app", "blue")}
      ${e.full_tank ? UI.badge("Weekly full tank", "blue") : ""} ${e.after_issue ? UI.badge("Recorded after report issue", "amber") : ""}
      <span class="sp"></span><span class="muted small">Verifying office: <b>${UI.esc(d.verifying_unit)}</b></span></div>
    <div class="grid g3">
      <div class="card"><h3>Entry (immutable)</h3>
        ${UI.table([{ key: "k", label: "Field" }, { key: "v", label: "Value" }], [
          ["Filled (device time)", UI.dt(e.filled_at)], ["Submitted", UI.dt(e.submitted_at)], ["Officer", e.officer], ["Entered by", e.entered_by],
          ["Station", d.station?.name], ["Receipt no.", e.receipt_no], ["Quantity", UI.num(e.quantity, 2) + " L"], ["Rate", "Rs " + UI.num(e.rate, 2)],
          ["Amount", "Rs " + UI.num(e.amount)], ["Odometer", UI.num(e.odometer) + " km"], ["Remarks", e.remarks || "-"],
          ["Extra fuel reason", e.extra_fuel_reason || "-"], ["Portal reason", e.portal_reason || "-"], ["Device / app", `${e.device_id} / ${e.app_version}`],
        ].map(([k, v]) => ({ k, v })))}</div>
      <div class="card"><h3>Automatic checks</h3>
        ${exc.length ? exc.map((f) => `<p>${UI.badge(f.code, "red")} <b>${UI.esc(f.title)}</b><br><span class="small">${UI.esc(f.detail)}</span><br><span class="small muted">${UI.esc(f.rule_ref)}</span></p>`).join("") : '<p class="b green">No exception</p>'}
        ${adv.length ? `<h3 style="margin-top:12px">Tracker advisories (pilot)</h3>` + adv.map((f) => `<p>${UI.badge(f.code, "amber")} <b>${UI.esc(f.title)}</b><br><span class="small">${UI.esc(f.detail)}</span></p>`).join("") : ""}
      </div>
      <div class="card"><h3>Locations</h3>${Views.miniMap(d)}</div>
    </div>
    <div class="card"><h3>Evidence photographs (click to zoom) · OCR results</h3><div class="photos">
      ${d.photos.map((p) => `<div class="photo"><img src="${p.url}" alt="${p.kind}" data-src="${p.url}">
        <div class="cap"><b>${p.kind.toUpperCase()}</b> · ${UI.dt(p.captured_at)} · ${p.distance_to_station_m} m from station<br>
        ${Object.keys(p.ocr).length ? "OCR: " + Object.entries(p.ocr).map(([k, v]) => `${k}=${UI.esc(v)}`).join(", ") + `<br><span class="muted">${UI.esc(p.ocr_model_version)}</span><br>` : ""}
        <span class="mono muted" title="${p.sha256}">sha256 ${p.sha256.slice(0, 12)}… · pHash ${p.phash.slice(0, 8)}…</span></div></div>`).join("") || '<p class="muted">No photographs.</p>'}
    </div></div>
    <div class="grid g2">
      <div class="card"><h3>Action history (permanent)</h3><div class="timeline">
        ${d.history.map((h) => `<div><b>${UI.esc(h.action)}</b> by ${UI.esc(h.by)} <span class="muted small">${UI.dt(h.at)}</span>${h.remarks ? `<br>${UI.esc(h.remarks)}` : ""}</div>`).join("")}</div></div>
      <div class="card"><h3>Decision</h3>
        ${actions.length ? `<textarea id="a-remarks" rows="3" style="width:100%" placeholder="Remarks (mandatory for objection, explanation and cancellation)"></textarea>
          <div class="toolbar" style="margin-top:8px">${actions.map(([a, t, c]) => `<button class="btn ${c}" data-a="${a}">${t}</button>`).join("")}</div>
          <p class="small muted">Segregation of duties applies: you cannot verify fuel you drew, entered, or of a vehicle you use.</p>`
          : '<p class="muted">No action available to you on this entry.</p>'}
      </div>
    </div>`);
  body.querySelectorAll(".photo img").forEach((img) => (img.onclick = () => UI.zoom(img.dataset.src)));
  if (d.photos.length && me.role !== "officer") API.post(`/api/entries/${id}/photos-viewed`).catch(() => {});
  body.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => {
    await UI.run(() => API.post(`/api/entries/${id}/action`, { action: b.dataset.a, remarks: UI.$("#a-remarks").value }), "Recorded.");
    UI.closeModal();
    App.route();
  }));
};

/* Small SVG map: photo capture points, station and tracker position (REQ-05.13). */
Views.miniMap = function (d) {
  const pts = [];
  if (d.station) pts.push({ lat: d.station.lat, lng: d.station.lng, c: "#0b3d6b", r: 9, t: "Station" });
  d.photos.forEach((p) => pts.push({ lat: p.lat, lng: p.lng, c: "#0f8b8d", r: 5, t: p.kind }));
  if (d.tracker_point) pts.push({ lat: d.tracker_point.lat, lng: d.tracker_point.lng, c: "#c0392b", r: 6, t: `Tracker ${d.tracker_point.speed_kmh} km/h` });
  if (!pts.length) return '<p class="muted">No location data.</p>';
  const lats = pts.map((p) => p.lat), lngs = pts.map((p) => p.lng);
  const pad = 0.0015, minLat = Math.min(...lats) - pad, maxLat = Math.max(...lats) + pad, minLng = Math.min(...lngs) - pad, maxLng = Math.max(...lngs) + pad;
  const W = 320, H = 220, x = (lng) => ((lng - minLng) / (maxLng - minLng)) * W, y = (lat) => H - ((lat - minLat) / (maxLat - minLat)) * H;
  const metres = Math.round((maxLng - minLng) * 111000 * Math.cos((minLat * Math.PI) / 180));
  return `<svg class="map" viewBox="0 0 ${W} ${H}" width="100%">
    ${d.station ? `<circle cx="${x(d.station.lng)}" cy="${y(d.station.lat)}" r="${(300 / Math.max(metres, 1)) * W}" fill="rgba(15,139,141,.1)" stroke="#0f8b8d" stroke-dasharray="4"/>` : ""}
    ${pts.map((p) => `<circle cx="${x(p.lng)}" cy="${y(p.lat)}" r="${p.r}" fill="${p.c}" opacity=".85"><title>${UI.esc(p.t)}</title></circle>`).join("")}
  </svg><div class="legend small"><span style="color:#0b3d6b">● station (300 m ring)</span><span style="color:#0f8b8d">● photos</span><span style="color:#c0392b">● tracker</span><br>
  <span class="muted">Map width ≈ ${UI.num(metres)} m. Offline schematic; production uses a map service.</span></div>`;
};

/* Data operator: record a fuel issue from a paper receipt when the officer's device failed (REQ-05.11). */
Views.portalEntry = async function () {
  const [vehicles, stations, users] = await Promise.all([API.get("/api/vehicles"), API.get("/api/stations"), API.get("/api/users").catch(() => [])]);
  const officers = users.filter((u) => u.role === "officer");
  const opt = (list, val, txt) => list.map((x) => `<option value="${x[val]}">${UI.esc(txt(x))}</option>`).join("");
  App.view(`<div class="card" style="max-width:820px"><h3>Record a fuel issue from a paper receipt</h3>
    <p class="muted small">Use only when the officer's device has failed. A reason is mandatory and the entry will be marked "Entered on portal".</p>
    <div class="form">
      ${UI.field("Vehicle", `<select id="p-v">${opt(vehicles.filter((v) => v.active), "id", (v) => v.reg_no + " · " + v.unit)}</select>`)}
      ${UI.field("Officer who drew the fuel", `<select id="p-o">${opt(officers, "id", (u) => `${u.name} (${u.service_no})`)}</select>`)}
      ${UI.field("Station", `<select id="p-s">${opt(stations, "id", (s) => s.name)}</select>`)}
      ${UI.field("Date and time of filling", `<input id="p-t" type="datetime-local" value="${UI.localIso(new Date(UI.now().getTime() - 36e5)).slice(0, 16)}">`)}
      ${UI.field("Receipt number", '<input id="p-r">')}
      ${UI.field("Quantity (L)", '<input id="p-q" type="number" step="0.01">')}
      ${UI.field("Rate (Rs/L)", '<input id="p-rate" type="number" step="0.01" value="315">')}
      ${UI.field("Receipt amount (Rs)", '<input id="p-a" type="number">')}
      ${UI.field("Odometer (km)", '<input id="p-odo" type="number">')}
      ${UI.field("Full tank", '<select id="p-full"><option value="false">No</option><option value="true">Yes</option></select>')}
    </div>
    ${UI.field("Reason for portal entry (mandatory)", '<textarea id="p-why" rows="2"></textarea>')}
    <p><button class="btn" id="p-go">Save entry</button></p></div>`);
  UI.$("#p-q").oninput = UI.$("#p-rate").oninput = () => (UI.$("#p-a").value = Math.round(+UI.$("#p-q").value * +UI.$("#p-rate").value) || "");
  UI.$("#p-go").onclick = async () => {
    const st = stations.find((s) => s.id === +UI.$("#p-s").value);
    const r = await UI.run(() => API.post("/api/entries?source=portal", {
      uid: UI.uuid(), vehicle_id: +UI.$("#p-v").value, officer_id: +UI.$("#p-o").value, station_id: st.id,
      filled_at: UI.$("#p-t").value, receipt_no: UI.$("#p-r").value, quantity: +UI.$("#p-q").value, rate: +UI.$("#p-rate").value,
      amount: +UI.$("#p-a").value, odometer: +UI.$("#p-odo").value, full_tank: UI.$("#p-full").value === "true",
      portal_reason: UI.$("#p-why").value, gps_lat: st.lat, gps_lng: st.lng, photos: [],
    }), "Entry saved and checked.");
    Views.entryDetail(r.id);
  };
};
