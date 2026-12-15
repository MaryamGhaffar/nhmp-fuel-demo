/* Shared UI helpers: escaping, formatting, tables, badges, modal, toast, charts. */
window.Views = window.Views || {};
const UI = (() => {
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v, d = 0) => (v === null || v === undefined || v === "" ? "-" : Number(v).toLocaleString("en-PK", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const dt = (s) => (s ? s.replace("T", " ").slice(0, 16) : "-");
  const $ = (sel, root = document) => root.querySelector(sel);

  const RULES = {
    R01: "Missing photograph", R02: "Duplicate receipt", R03: "Amount mismatch", R04: "Over tank capacity",
    R05: "Odometer not increasing", R06: "Low average", R07: "High average", R08: "Late entry",
    R09: "Photo does not match entry (OCR)", R10: "Photos away from station", R11: "Rate differs from official",
    R12: "Photograph re-used", R13: "Over daily standard", R14: "Two fillings in a day", R15: "Photos far apart in time",
    R16: "Station low-average pattern", T1: "Tracker not at station", T2: "No tracker stop", T3: "Moving during filling",
    T4: "Tracker vs odometer km", T5: "Tracker silent/unplugged", T6: "Idle over-claim",
  };
  const STATUS_CLS = { pending: "grey", verified: "green", objected: "red", explained: "amber", cancelled: "grey" };
  const MONTH_STATUS_CLS = {
    "Satisfactory": "green", "No entries": "grey", "Insufficient data": "grey", "Evidence deficient": "red",
    "Explanation required (low average)": "red", "Check required (high average)": "amber",
  };

  const badge = (text, cls = "blue", title = "") => `<span class="b ${cls}" title="${esc(title)}">${esc(text)}</span>`;
  const status = (s) => badge(s, STATUS_CLS[s] || "grey");
  const monthStatus = (s) => badge(s, MONTH_STATUS_CLS[s] || "grey");
  const codes = (list, cls = "red") => (list || []).map((c) => badge(c, cls, RULES[c] || c)).join("");

  /** Render a table. cols: [{key,label,fmt?,cls?}], rows: objects. onRow(row) makes rows clickable. */
  function table(cols, rows, { onRow, rowClass, empty = "Nothing to show." } = {}) {
    if (!rows.length) return `<p class="muted">${esc(empty)}</p>`;
    const id = "t" + Math.random().toString(36).slice(2);
    const head = cols.map((c) => `<th class="${c.cls || ""}">${esc(c.label)}</th>`).join("");
    const body = rows.map((r, i) => {
      const cls = [onRow ? "click" : "", rowClass ? rowClass(r) : ""].join(" ");
      return `<tr class="${cls}" data-i="${i}">` + cols.map((c) => `<td class="${c.cls || ""}">${c.fmt ? c.fmt(r[c.key], r) : esc(r[c.key])}</td>`).join("") + "</tr>";
    }).join("");
    if (onRow) setTimeout(() => document.querySelectorAll(`#${id} tr[data-i]`).forEach((tr) => tr.addEventListener("click", () => onRow(rows[+tr.dataset.i]))));
    return `<div class="tablewrap"><table class="t" id="${id}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  function modal(title, html) {
    $("#modal-title").textContent = title;
    $("#modal-body").innerHTML = html;
    $("#modal").classList.remove("hidden");
    return $("#modal-body");
  }
  const closeModal = () => $("#modal").classList.add("hidden");

  function toast(msg, err = false) {
    const d = document.createElement("div");
    d.textContent = msg;
    if (err) d.className = "err";
    $("#toast").appendChild(d);
    setTimeout(() => d.remove(), err ? 7000 : 3500);
  }

  /** Run an async action and report errors to the user. */
  async function run(fn, okMsg) {
    try {
      const r = await fn();
      if (okMsg) toast(okMsg);
      return r;
    } catch (e) {
      toast(e.message, true);
      throw e;
    }
  }

  const charts = [];
  function chart(canvasId, config) {
    const el = document.getElementById(canvasId);
    if (!el || !window.Chart) return;
    charts.push(new Chart(el, { ...config, options: { responsive: true, maintainAspectRatio: false, ...config.options } }));
  }
  const destroyCharts = () => { while (charts.length) charts.pop().destroy(); };

  function zoom(src) {
    const d = document.createElement("div");
    d.className = "zoom";
    d.innerHTML = `<img src="${src}">`;
    d.onclick = () => d.remove();
    document.body.appendChild(d);
  }

  /* The application's "now" (the server's clock), so ready-made demo data stays in the current month. */
  let clockOffset = 0;
  const now = () => new Date(Date.now() + clockOffset);
  const syncClock = async () => {
    try { const r = await API.get("/api/demo/clock"); clockOffset = new Date(r.now).getTime() - Date.now(); } catch (e) { clockOffset = 0; }
  };

  function months(n = 3) {
    const out = [];
    const d = now();
    for (let i = 0; i < n; i++) {
      const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
      out.push(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`);
    }
    return out;
  }
  const monthSelect = (id, value) => `<select id="${id}">${months(4).map((m) => `<option ${m === value ? "selected" : ""}>${m}</option>`).join("")}</select>`;
  const unitSelect = (id, units, value, all = false) =>
    `<select id="${id}">${all ? '<option value="">All my units</option>' : ""}${units.map((u) => `<option value="${u.id}" ${+value === u.id ? "selected" : ""}>${"&nbsp;&nbsp;".repeat(u.depth)}${esc(u.name)}</option>`).join("")}</select>`;
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "u-" + Date.now() + "-" + Math.random().toString(16).slice(2));
  const localIso = (d = now()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
  const field = (label, html) => `<label class="f">${esc(label)}${html}</label>`;

  return { esc, num, dt, $, RULES, badge, status, monthStatus, codes, table, modal, closeModal, toast, run, chart,
           destroyCharts, zoom, months, monthSelect, unitSelect, uuid, field, localIso, now, syncClock };
})();
