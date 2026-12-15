/* Monthly reports up the chain of command (M15) and the audit trail (M16). */
Views.reports = async function () {
  const month = App.reportMonth || UI.months(2)[1];
  const rows = await API.get("/api/reports", { month });
  App.view(`
    <div class="toolbar">Month ${UI.monthSelect("r-month", month)}<span class="sp"></span>
      <span class="small muted">Each office issues its own report; a superior office can issue only after all subordinate offices have issued (REQ-15.1a).</span></div>
    <div class="card" style="padding:0">${UI.table([
      { key: "unit", label: "Office", fmt: (v, r) => `${"&nbsp;&nbsp;&nbsp;".repeat(["hq", "region", "zone", "sector", "beat"].indexOf(r.level))}${UI.esc(v)}` },
      { key: "level", label: "Level" },
      { key: "issued", label: "Status", fmt: (v, r) => (v ? UI.badge("Issued · sealed", "green") + ` <span class="mono small">${UI.esc(r.ref_no)}</span>` : UI.badge("Not issued", "grey")) },
      { key: "outstanding", label: "Outstanding from", fmt: (v) => v.map((x) => UI.badge(x, "amber")).join("") || "-" },
      { key: "unit_id", label: "", fmt: (v, r) => `<button class="btn sec sm" data-view="${v}">Open</button> ` +
        (!r.issued && r.unit_id === App.me.unit_id && App.me.role !== "auditor" ? `<button class="btn sm" data-issue="${v}" ${r.outstanding.length ? "disabled title='Subordinate reports outstanding'" : ""}>Issue &amp; seal</button>` : "") }],
      rows)}</div>
    <p class="small muted">Open a report to print it or save it as PDF, or export to Excel or CSV. An issued report is frozen with a SHA-256 seal and always reproduces exactly as issued (REQ-15.5).</p>`);
  UI.$("#r-month").onchange = (e) => { App.reportMonth = e.target.value; App.route(); };
  document.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => Views.reportView(+b.dataset.view, month)));
  document.querySelectorAll("[data-issue]").forEach((b) => (b.onclick = async () => {
    const r = await UI.run(() => API.post(`/api/reports/${b.dataset.issue}/${month}/issue`));
    UI.toast(`Issued ${r.ref_no}. Seal ${r.sha256.slice(0, 16)}…`);
    App.route();
  }));
};

Views.reportView = async function (unitId, month) {
  const r = await UI.run(() => API.get(`/api/reports/${unitId}/${month}`));
  const t = r.totals.consolidated;
  const base = `/api/reports/${unitId}/${month}/export`;
  const body = UI.modal(`${r.draft ? "Draft" : "Issued"} report · ${r.unit.name} · ${month}`, `
    <div class="toolbar">${r.draft ? UI.badge("DRAFT, live figures", "amber") : UI.badge("Issued " + r.issued_at, "green") + " " + UI.badge(r.seal.valid ? "Seal valid" : "SEAL BROKEN", r.seal.valid ? "green" : "red")}
      <span class="sp"></span><button class="btn" id="rv-html">Print / PDF</button><button class="btn sec" id="rv-xlsx">Excel</button><button class="btn sec" id="rv-csv">CSV</button></div>
    ${r.seal ? `<p class="mono small">Ref ${UI.esc(r.ref_no)} · SHA-256 ${r.seal.sha256}</p>` : ""}
    <div class="grid g4"><div class="kpi"><div class="v">${t.vehicles}</div><div class="l">Vehicles (incl. subordinates)</div></div>
      <div class="kpi"><div class="v">${UI.num(t.litres)}</div><div class="l">Litres</div></div><div class="kpi"><div class="v">Rs ${UI.num(t.rupees)}</div><div class="l">Rupees</div></div>
      <div class="kpi ${t.vehicles_requiring_action ? "warn" : ""}"><div class="v">${t.vehicles_requiring_action}</div><div class="l">Vehicles requiring action</div></div></div>
    <div class="card" style="margin-top:14px"><h3>Vehicles requiring action</h3>${UI.table([{ key: "reg_no", label: "Vehicle" }, { key: "status", label: "Status", fmt: UI.monthStatus },
      { key: "reasons", label: "Reasons", fmt: (v) => UI.esc(v.join("; ")) }, { key: "unaccounted_l", label: "Unaccounted L", cls: "right", fmt: (v) => UI.num(v, 1) }], r.requiring_action)}</div>
    <div class="card"><h3>Subordinate offices</h3>${UI.table([{ key: "unit", label: "Office" }, { key: "issued", label: "Issued", fmt: (v) => (v ? "✔" : UI.badge("outstanding", "amber")) },
      { key: "ref_no", label: "Reference" }, { key: "litres", label: "Litres", fmt: (v) => UI.num(v) }, { key: "fleet_average", label: "Avg", fmt: (v) => UI.num(v, 2) }], r.subordinates)}</div>
    <p class="small muted">Annexures A-G (fleet summary, entry register, custody and static duty, photographic evidence, certificate, exception register, tracker health) are in the printable version.</p>`);
  body.querySelector("#rv-html").onclick = () => API.openHtml(base + ".html");
  body.querySelector("#rv-xlsx").onclick = () => UI.run(() => API.download(base + ".xlsx", `fuel-report-${unitId}-${month}.xlsx`));
  body.querySelector("#rv-csv").onclick = () => UI.run(() => API.download(base + ".csv", `fuel-report-${unitId}-${month}.csv`));
};

Views.audit = async function () {
  const f = App.auditFilter || {};
  const [rows, chain] = await Promise.all([API.get("/api/audit", f), API.get("/api/audit/verify")]);
  App.view(`
    <div class="card"><div class="toolbar">${chain.ok ? UI.badge(`Hash chain intact: ${chain.records} records verified`, "green") : UI.badge(`CHAIN BROKEN at record ${chain.first_broken_id}`, "red")}
      <span class="small muted">The audit trail is append-only; each record carries the hash of the previous one, so any alteration is detected (REQ-16.2).</span></div>
      <div class="toolbar">
        <input id="au-action" placeholder="Action (e.g. verified, login, export)" value="${UI.esc(f.action || "")}">
        <input id="au-receipt" placeholder="Receipt no." value="${UI.esc(f.receipt_no || "")}">
        <input id="au-vehicle" placeholder="Vehicle id" style="width:90px" value="${UI.esc(f.vehicle_id || "")}">
        <input id="au-from" type="date" value="${UI.esc(f.date_from || "")}"><input id="au-to" type="date" value="${UI.esc(f.date_to || "")}">
        <button class="btn" id="au-go">Search</button><button class="btn sec" id="au-csv">Export CSV</button></div></div>
    <div class="card" style="padding:0">${UI.table([{ key: "id", label: "#" }, { key: "at", label: "When", fmt: UI.dt }, { key: "user_name", label: "User", fmt: (v, r) => `${UI.esc(v || "-")} <span class="small muted">${UI.esc(r.service_no || "")}</span>` },
      { key: "action", label: "Action", fmt: (v) => UI.badge(v, v.includes("fail") || v.includes("cancel") ? "red" : "blue") }, { key: "entity", label: "Entity", fmt: (v, r) => `${UI.esc(v)} ${UI.esc(r.entity_id)}` },
      { key: "receipt_no", label: "Receipt" }, { key: "details", label: "Details", fmt: (v) => `<span class="small mono">${UI.esc((v || "").slice(0, 120))}</span>` },
      { key: "device", label: "Device / IP", fmt: (v, r) => `<span class="small">${UI.esc(v)} ${UI.esc(r.ip)}</span>` },
      { key: "hash", label: "Hash", fmt: (v) => `<span class="mono small">${UI.esc(v.slice(0, 10))}…</span>` }], rows)}</div>`);
  UI.$("#au-go").onclick = () => {
    App.auditFilter = { action: UI.$("#au-action").value, receipt_no: UI.$("#au-receipt").value, vehicle_id: UI.$("#au-vehicle").value, date_from: UI.$("#au-from").value, date_to: UI.$("#au-to").value };
    App.route();
  };
  UI.$("#au-csv").onclick = () => UI.run(() => API.download("/api/audit/export.csv?action=" + encodeURIComponent(UI.$("#au-action").value), "audit-trail.csv"));
};
