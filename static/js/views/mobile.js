/* Officer Mobile Application simulator (M12). In production this is the Flutter Android app
   calling the same API; here the phone screen runs in the desktop window. */
const Mobile = {
  state: { screen: "home", home: null, photos: {}, offline: false },
  queueKey: () => "mobile-queue-" + App.me.id,
  queue: () => JSON.parse(localStorage.getItem(Mobile.queueKey()) || "[]"),
  saveQueue: (q) => localStorage.setItem(Mobile.queueKey(), JSON.stringify(q)),
  WEEKDAYS: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
};

Views.mobile = async function () {
  App.view(`<div class="phone-wrap">
    <div class="phone"><div class="screen">
      <div class="bar"><div style="flex:1">NHMP Fuel<small>${UI.esc(App.me.name)} · ${UI.esc(App.me.service_no)}</small></div>
        <label class="small" style="color:#cfe0f1"><input type="checkbox" id="m-offline"> Offline</label></div>
      <div class="content" id="m-content"></div></div></div>
    <div class="card" style="flex:1;min-width:320px"><h3>About this simulator</h3>
      <p>This phone screen shows what the officer sees in the Android app (REQ-12.2, REQ-12.3). It talks to the same API.</p>
      <ul class="small">
        <li><b>Camera only</b>: photos come from the in-app camera; the gallery is disabled (REQ-05.4). Here a simulated camera creates the photo.</li>
        <li><b>OCR pre-fill</b>: receipt and odometer figures are read on the phone and pre-filled for confirmation (REQ-05.5, REQ-07.1).</li>
        <li><b>Offline</b>: tick "Offline", save an entry, untick and press Sync. The entry keeps its ID, so retrying never creates a duplicate (REQ-05.7, REQ-05.8).</li>
        <li><b>Anomaly buttons</b> let you try the automatic checks live.</li>
      </ul>
      <h3>Queued offline entries: <span id="m-q"></span></h3><button class="btn sm" id="m-sync">Sync now</button></div></div>`);
  UI.$("#m-offline").checked = Mobile.state.offline;
  UI.$("#m-offline").onchange = (e) => (Mobile.state.offline = e.target.checked);
  UI.$("#m-sync").onclick = () => Mobile.sync();
  Mobile.updateQueue();
  await Mobile.home();
};

Mobile.updateQueue = () => { const el = UI.$("#m-q"); if (el) el.textContent = Mobile.queue().length; };

Mobile.sync = async function () {
  if (Mobile.state.offline) return UI.toast("Still offline.", true);
  const q = Mobile.queue(), left = [];
  for (const item of q) {
    try { const r = await API.post("/api/entries", item); UI.toast(`Synced entry #${r.id}${r.created ? "" : " (already on server, not duplicated)"}`); }
    catch (e) { left.push(item); UI.toast(e.message, true); }
  }
  Mobile.saveQueue(left);
  Mobile.updateQueue();
  Mobile.home();
};

Mobile.render = (html) => (UI.$("#m-content").innerHTML = html);

Mobile.home = async function () {
  const h = (Mobile.state.home = await API.get("/api/mobile/home"));
  const v = h.vehicle;
  Mobile.render(`
    ${h.assignment && !h.assignment.confirmed ? `<div class="tile" style="border-color:var(--amber)"><b>Confirm today's assignment</b> <span class="ur">گاڑی کی تصدیق</span><br>
      <span class="small">Enter the odometer at the start of the shift (REQ-10.0).</span><br><input id="m-codo" type="number" placeholder="Odometer" style="width:60%">
      <button class="btn sm" id="m-confirm">Confirm</button></div>` : ""}
    <div class="tile"><span class="small muted">Assigned vehicle <span class="ur">تفویض شدہ گاڑی</span></span>
      <h2 style="margin:2px 0;color:var(--navy)">${v ? UI.esc(v.reg_no) : "None today"}</h2>
      ${v ? `<span class="small">${UI.esc(v.make_model)} · ${v.fuel_type} · full tank on ${Mobile.WEEKDAYS[v.full_tank_day]}</span>` : ""}</div>
    ${v ? `<div class="grid g2" style="gap:8px">
      <div class="tile"><span class="small muted">Last odometer</span><br><b>${UI.num(v.last_odometer)} km</b></div>
      <div class="tile"><span class="small muted">Authorised</span><br><b>${v.authorised_avg} km/L</b></div>
      <div class="tile"><span class="small muted">Weekly average</span><br><b style="color:${v.weekly_average && v.weekly_average < v.authorised_avg * 0.9 ? "var(--red)" : "inherit"}">${UI.num(v.weekly_average, 2)}</b></div>
      <div class="tile"><span class="small muted">Monthly average</span><br><b>${UI.num(v.monthly_average, 2)}</b></div></div>` : ""}
    <div class="tile"><b>Open objections: ${h.objections.length}</b> <span class="ur">اعتراضات</span>
      ${h.objections.map((o) => `<div class="small" style="margin-top:6px">#${o.id} ${UI.dt(o.filled_at)} ${o.quantity} L <button class="btn sm amber" data-ex="${o.id}">Explain</button></div>`).join("")}</div>
    <div class="menu">
      <button data-go="entry"><span>⛽</span>New Fuel Entry<i class="ur" style="display:block;font-style:normal">نیا اندراج</i></button>
      <button data-go="mine"><span>☰</span>My Entries<i class="ur" style="display:block;font-style:normal">میرے اندراجات</i></button>
      <button data-go="static"><span>⏱</span>Static Duty<i class="ur" style="display:block;font-style:normal">ساکن ڈیوٹی</i></button>
      <button data-go="assign"><span>⇄</span>Assignment<i class="ur" style="display:block;font-style:normal">گاڑی کی ذمہ داری</i></button>
      <button data-go="notes"><span>🔔</span>Notifications<i class="ur" style="display:block;font-style:normal">اطلاعات</i></button>
      <button data-go="home"><span>⌂</span>Home<i class="ur" style="display:block;font-style:normal">ہوم</i></button>
    </div>`);
  document.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => Mobile[b.dataset.go]()));
  document.querySelectorAll("[data-ex]").forEach((b) => (b.onclick = () => Views.entryDetail(+b.dataset.ex)));
  if (UI.$("#m-confirm")) UI.$("#m-confirm").onclick = async () => {
    await UI.run(() => API.post(`/api/mobile/custody/${h.assignment.id}/confirm`, { odometer: +UI.$("#m-codo").value }), "Assignment confirmed.");
    App.loadSession().then(() => Mobile.home());
  };
};

Mobile.mine = async function () {
  const rows = await API.get("/api/entries", { month: App.month });
  Mobile.render(`<h3>My entries</h3>${rows.slice(0, 30).map((r) => `<div class="tile small" data-id="${r.id}" style="cursor:pointer">
    <b>${UI.dt(r.filled_at)}</b> · ${r.reg_no} · ${UI.num(r.quantity, 1)} L ${UI.status(r.status)}<br>${UI.esc(r.station)} ${UI.codes(r.exceptions)}</div>`).join("") || "<p>No entries.</p>"}
    <button class="btn sec sm" onclick="Mobile.home()">Back</button>`);
  document.querySelectorAll("[data-id]").forEach((t) => (t.onclick = () => Views.entryDetail(+t.dataset.id)));
};

Mobile.notes = async function () {
  const rows = await API.get("/api/notifications");
  Mobile.render(`<h3>Notifications</h3><p class="small muted">Push messages carry no names, figures or photographs (REQ-13.2).</p>
    ${rows.map((n) => `<div class="tile small"><b>${UI.esc(n.message)}</b><br><span class="muted">${UI.dt(n.created_at)}</span></div>`).join("") || "<p>None.</p>"}
    <button class="btn sec sm" onclick="Mobile.home()">Back</button>`);
};

Mobile.assign = async function () {
  const rows = await API.get("/api/custody");
  Mobile.render(`<h3>My assignments</h3>${rows.slice(0, 15).map((a) => `<div class="tile small"><b>${a.shift_date}</b> · ${a.reg_no} · ${UI.esc(a.shift)} ${a.confirmed ? UI.badge("confirmed", "green") : UI.badge("not confirmed", "amber")}</div>`).join("")}
    <button class="btn sec sm" onclick="Mobile.home()">Back</button>`);
};

Mobile.static = async function () {
  const v = Mobile.state.home.vehicle;
  const rows = (await API.get("/api/static-duty")).filter((s) => s.officer_id === App.me.id);
  const open = rows.find((s) => !s.ended_at);
  Mobile.render(`<h3>Static duty <span class="ur">ساکن ڈیوٹی</span></h3>
    ${open ? `<div class="tile">Running since ${UI.dt(open.started_at)} at ${UI.esc(open.location)}<br><button class="btn red sm" id="sd-end">End static duty</button></div>`
      : `<div class="tile">${UI.field("Location", '<input id="sd-loc" value="Naka at Chakri interchange">')}${UI.field("Reason", '<select id="sd-r"><option>Naka</option><option>Accident site</option><option>VIP duty</option></select>')}
         ${UI.field("Air-conditioning on", '<select id="sd-ac"><option value="true">Yes</option><option value="false">No</option></select>')}
         <p class="small muted">A site photograph is taken with the in-app camera.</p><button class="btn sm" id="sd-start" ${v ? "" : "disabled"}>Start static duty</button></div>`}
    ${rows.slice(0, 6).map((s) => `<div class="tile small">${UI.dt(s.started_at)} · ${s.hours} h · ${UI.badge(s.decision, s.decision === "approved" ? "green" : s.decision === "rejected" ? "red" : "grey")}</div>`).join("")}
    <button class="btn sec sm" onclick="Mobile.home()">Back</button>`);
  if (UI.$("#sd-start")) UI.$("#sd-start").onclick = async () => {
    await UI.run(() => API.post("/api/mobile/static-duty/start", { vehicle_id: v.id, location: UI.$("#sd-loc").value, reason: UI.$("#sd-r").value, ac_on: UI.$("#sd-ac").value === "true", lat: 33.31, lng: 72.79 }), "Static duty started.");
    Mobile.static();
  };
  if (UI.$("#sd-end")) UI.$("#sd-end").onclick = async () => { await UI.run(() => API.post(`/api/mobile/static-duty/${open.id}/end`), "Ended; sent for approval."); Mobile.static(); };
};

/* New fuel entry: station short list, 4 camera photos, OCR pre-fill, preview checks, submit or queue. */
Mobile.entry = async function () {
  const v = Mobile.state.home.vehicle;
  if (!v) return UI.toast("No vehicle assigned today.", true);
  const gps = { lat: 33.3106 + (Math.random() - 0.5) * 0.001, lng: 72.7901 + (Math.random() - 0.5) * 0.001 };
  const stations = await API.get("/api/mobile/stations/nearby", gps);
  const prices = await API.get("/api/prices");
  const rate = (prices.find((p) => p.fuel_type === v.fuel_type) || { price: 315 }).price;
  const full = UI.now().getDay() === (v.full_tank_day + 1) % 7;
  const st = { quantity: full ? 34.5 : 18.5, receipt_no: "PSO-" + Math.floor(50000 + Math.random() * 40000), odometer: (v.last_odometer || 0) + 148 };
  Mobile.state.photos = {};
  Mobile.state.draft = { gps, rate, st, stations, full };
  Mobile.render(`<h3>New fuel entry <span class="ur">نیا اندراج</span></h3>
    <div class="tile small">GPS fix: ${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)} <span class="b green">genuine</span> (mock-location check, REQ-05.14)</div>
    ${UI.field("Fuel station (nearest first)", `<select id="e-st">${stations.map((s) => `<option value="${s.id}">${UI.esc(s.name)} · ${s.distance_m} m</option>`).join("")}</select>`)}
    <div class="tile"><b>Try an irregularity (demo)</b><br><select id="e-scn" style="width:100%">
      <option value="">None: honest filling</option><option value="ocr">Type more litres than the receipt shows</option>
      <option value="amount">Receipt amount does not match litres x rate</option><option value="far">Take photos 2 km from the station</option>
      <option value="odo">Enter an odometer lower than last time</option><option value="rate">Rate differs from official price</option></select></div>
    <b class="small">Photographs: tap to take a demo photo, or use your own picture</b>
    <div class="shot">${["receipt", "meter", "odometer", "vehicle"].map((k) => `<div><button data-k="${k}">📷 ${k}</button>
      <label class="up">Use my own photo<input type="file" accept="image/*" capture="environment" data-k="${k}"></label></div>`).join("")}</div>
    <div id="e-fields" style="margin-top:8px"></div>`);
  document.querySelectorAll(".shot button").forEach((b) => (b.onclick = () => Mobile.shoot(b.dataset.k, b)));
  document.querySelectorAll(".shot input[type=file]").forEach((f) => (f.onchange = () => f.files[0] && Mobile.upload(f.dataset.k, f.files[0])));
};

Mobile.scene = function () {
  const { st, rate, stations } = Mobile.state.draft;
  const scn = UI.$("#e-scn").value;
  const station = stations.find((s) => s.id === +UI.$("#e-st").value);
  return { station: station.name, receipt_no: st.receipt_no, date: UI.now().toLocaleDateString("en-GB").replaceAll("/", "-"), fuel: Mobile.state.home.vehicle.fuel_type,
    quantity: st.quantity, rate: scn === "rate" ? 330 : rate, amount: Math.round(st.quantity * (scn === "rate" ? 330 : rate)) + (scn === "amount" ? 700 : 0),
    odometer: scn === "odo" ? st.odometer - 1500 : st.odometer, reg_no: Mobile.state.home.vehicle.reg_no, stamp: UI.now().toLocaleString("en-GB") };
};

Mobile.shoot = async function (kind, btn) {
  const scene = Mobile.scene();
  const r = await UI.run(() => API.post("/api/mobile/camera", { kind, scene }));
  const far = UI.$("#e-scn").value === "far";
  Mobile.state.photos[kind] = { kind, data_b64: r.data_b64, captured_at: UI.localIso(),
    lat: Mobile.state.draft.gps.lat + (far ? 0.02 : 0), lng: Mobile.state.draft.gps.lng, printed: scene, ocr: r.ocr };
  btn.innerHTML = `<img src="data:image/jpeg;base64,${r.data_b64}">`;
  if (Object.keys(Mobile.state.photos).length === 4) Mobile.fields();
};

/* A real photograph chosen by the tester. It is checked like any other (hash, re-use, location, time);
   simulated OCR cannot read it, so the officer types the values. */
Mobile.upload = async function (kind, file) {
  const data_b64 = await new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1]);
    r.onerror = fail;
    r.readAsDataURL(file);
  });
  const far = UI.$("#e-scn").value === "far";
  Mobile.state.photos[kind] = { kind, data_b64, captured_at: UI.localIso(), lat: Mobile.state.draft.gps.lat + (far ? 0.02 : 0),
    lng: Mobile.state.draft.gps.lng, printed: {}, ocr: {} };
  document.querySelector(`.shot button[data-k="${kind}"]`).innerHTML = `<img src="data:${file.type || "image/jpeg"};base64,${data_b64}">`;
  if (Object.keys(Mobile.state.photos).length === 4) Mobile.fields();
};

Mobile.fields = async function () {
  const p = Mobile.state.photos, ocr = { ...p.meter.ocr, ...p.receipt.ocr, ...p.odometer.ocr };
  const st = Mobile.state.draft.st;  // used when the photos are the tester's own (nothing to read)
  ocr.receipt_no ??= ""; ocr.quantity ??= st.quantity; ocr.rate ??= Mobile.state.draft.rate;
  ocr.amount ??= Math.round(ocr.quantity * ocr.rate); ocr.odometer ??= st.odometer;
  const scn = UI.$("#e-scn").value, d = Mobile.state.draft;
  const qty = scn === "ocr" ? ocr.quantity + 6 : ocr.quantity;
  UI.$("#e-fields").innerHTML = `<div class="tile"><b>Pre-filled from photographs (OCR). Confirm each value.</b>
    ${UI.field("Receipt number", `<input id="e-r" value="${UI.esc(ocr.receipt_no)}">`)}
    ${UI.field("Quantity (L)", `<input id="e-q" type="number" step="0.01" value="${qty}">`)}
    ${UI.field("Rate (Rs/L)", `<input id="e-rate" type="number" step="0.01" value="${ocr.rate}">`)}
    ${UI.field("Amount (Rs)", `<input id="e-a" type="number" value="${scn === "ocr" ? Math.round(qty * ocr.rate) : ocr.amount}">`)}
    ${UI.field("Odometer (km)", `<input id="e-odo" type="number" value="${ocr.odometer}">`)}
    ${UI.field("Weekly full tank", `<select id="e-full"><option value="false">No</option><option value="true" ${d.full ? "selected" : ""}>Yes</option></select>`)}
    ${UI.field("Reason for extra fuel (only if above 30 L)", '<input id="e-extra" placeholder="e.g. long route, VIP duty">')}
    <label class="small"><input type="checkbox" id="e-ok"> I confirm the values above</label></div>
    <div class="tile small" id="e-prev">Checking…</div>
    <button class="btn" id="e-go" style="width:100%">Submit entry</button>`;
  const body = () => ({ uid: Mobile.state.uid || (Mobile.state.uid = UI.uuid()), vehicle_id: Mobile.state.home.vehicle.id, filled_at: p.receipt.captured_at,
    station_id: +UI.$("#e-st").value, receipt_no: UI.$("#e-r").value, quantity: +UI.$("#e-q").value, rate: +UI.$("#e-rate").value, amount: +UI.$("#e-a").value,
    odometer: +UI.$("#e-odo").value, full_tank: UI.$("#e-full").value === "true", extra_fuel_reason: UI.$("#e-extra").value,
    gps_lat: d.gps.lat, gps_lng: d.gps.lng, photos: Object.values(p).map(({ ocr: _o, ...rest }) => rest) });
  Mobile.state.uid = null;
  const preview = async () => {
    try {
      const r = await API.post("/api/entries/preview", { ...body(), photos: [] });
      UI.$("#e-prev").innerHTML = `Previous odometer <b>${UI.num(r.previous_odometer)}</b> · distance <b>${UI.num(r.distance_since_last)} km</b> · weekly average <b>${UI.num(r.weekly_average, 2)}</b> (authorised ${r.authorised_average})
        ${r.warnings.length ? "<br>" + r.warnings.map((w) => `<span class="b amber">${UI.esc(w)}</span>`).join("<br>") : '<br><span class="b green">No warning</span>'}`;
    } catch (e) { UI.$("#e-prev").textContent = e.message; }
  };
  ["#e-q", "#e-a", "#e-odo", "#e-rate", "#e-full"].forEach((s) => (UI.$(s).onchange = preview));
  preview();
  UI.$("#e-go").onclick = async () => {
    if (!UI.$("#e-ok").checked) return UI.toast("Confirm the pre-filled values first.", true);
    const b = body();
    if (Mobile.state.offline) {
      Mobile.saveQueue([...Mobile.queue(), b]);
      Mobile.updateQueue();
      UI.toast("No network: entry stored on the device and will sync automatically.");
      return Mobile.home();
    }
    const r = await UI.run(() => API.post("/api/entries", b));
    UI.toast(`Entry #${r.id} submitted.`);
    Views.entryDetail(r.id);
    Mobile.home();
  };
};
