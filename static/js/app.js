/* Application shell: session, navigation (by permission) and hash router. */
const App = {
  me: null,
  units: [],
  month: UI.months(1)[0],

  // route -> { title, view, nav group, icon, show(me) }
  routes: {
    "dashboard": { title: "Dashboard", group: "Overview", icon: "▦", view: () => Views.dashboard(), show: (m) => m.permissions.includes("dashboard_all") || m.permissions.includes("reports") },
    "accountability": { title: "360° Accountability (tracker, sensor, AI)", group: "Overview", icon: "◎", view: () => Views.accountability(), show: (m) => m.role !== "officer" && m.role !== "data_operator" },
    "verification": { title: "Verification queue", group: "Fuel register", icon: "✔", view: () => Views.verification(), show: (m) => m.permissions.includes("verify") },
    "entries": { title: "Fuel entry register", group: "Fuel register", icon: "☰", view: () => Views.entries(), show: () => true },
    "portal-entry": { title: "Portal entry (device failed)", group: "Fuel register", icon: "✎", view: () => Views.portalEntry(), show: (m) => m.permissions.includes("enter_any") },
    "officers": { title: "Officer accountability", group: "Fuel register", icon: "☺", view: () => Views.officers(), show: (m) => m.permissions.includes("dashboard_all") },
    "mobile": { title: "Officer Mobile App (simulator)", group: "Officer", icon: "📱", view: () => Views.mobile(), show: (m) => m.role === "officer" },
    "vehicles": { title: "Vehicle register", group: "Fleet", icon: "🚓", view: () => Views.vehicles(), show: (m) => m.role !== "officer" },
    "custody": { title: "Vehicle custody & static duty", group: "Fleet", icon: "⇄", view: () => Views.custody(), show: (m) => m.role !== "data_operator" },
    "tracker": { title: "GPS tracker & fleet map", group: "Fleet", icon: "⌖", view: () => Views.tracker(), show: (m) => m.role !== "officer" && m.role !== "data_operator" },
    "reports": { title: "Monthly reports", group: "Reporting", icon: "🗎", view: () => Views.reports(), show: (m) => m.permissions.includes("reports") },
    "audit": { title: "Audit trail", group: "Reporting", icon: "⛓", view: () => Views.audit(), show: (m) => m.permissions.includes("audit") },
    "hierarchy": { title: "Command hierarchy", group: "Administration", icon: "⌘", view: () => Views.hierarchy(), show: (m) => m.role !== "officer" },
    "users": { title: "Users & permissions", group: "Administration", icon: "👤", view: () => Views.users(), show: (m) => m.permissions.includes("officers") || m.permissions.includes("settings") },
    "stations": { title: "Fuel stations & prices", group: "Administration", icon: "⛽", view: () => Views.stations(), show: (m) => m.role !== "officer" },
    "settings": { title: "Rules & configuration", group: "Administration", icon: "⚙", view: () => Views.settings(), show: (m) => m.permissions.includes("settings") },
    "notifications": { title: "Alerts", group: "", icon: "", view: () => Views.notifications(), show: () => true },
    "about": { title: "About this demo", group: "Help", icon: "ℹ", view: () => Views.about(), show: () => true },
  },

  async start() {
    window.addEventListener("hashchange", () => { UI.$("#app").classList.remove("nav-open"); this.route(); });
    await UI.syncClock();
    UI.$("#menu-btn").onclick = () => UI.$("#app").classList.toggle("nav-open");
    UI.$("#logout").onclick = async () => { try { await API.post("/api/auth/logout"); } catch (e) {} API.setToken(""); location.hash = "#/login"; location.reload(); };
    if (API.hasToken()) {
      try { await this.loadSession(); } catch (e) { API.setToken(""); }
    }
    this.route();
  },

  async loadSession() {
    this.me = await API.get("/api/me");
    this.units = this.me.role === "officer" ? [] : await API.get("/api/units");
    UI.$("#who").innerHTML = `<b>${UI.esc(this.me.name)}</b> (${UI.esc(this.me.rank)})<br>${UI.esc(this.me.unit)} · ${UI.esc(this.me.role)}`;
    UI.$("#foot").innerHTML = `Signed in as ${UI.esc(this.me.service_no)}<br>App ${UI.esc(this.me.app_version)} · ${window.NHMP_OFFLINE ? '<a href="#" id="reset-data" style="color:#8fd3cf">Reset demo data</a>' : '<a href="/docs" target="_blank" style="color:#8fd3cf">API docs</a>'}`;
    const reset = UI.$("#reset-data");
    if (reset) reset.onclick = (e) => { e.preventDefault(); Bridge.confirmReset(); };
    UI.$("#training-banner").classList.toggle("hidden", !this.me.training);
    this.renderNav();
  },

  renderNav() {
    let html = "", group = null;
    for (const [key, r] of Object.entries(this.routes)) {
      if (!r.group || !r.show(this.me)) continue;
      if (r.group !== group) { group = r.group; html += `<div class="grp">${group}</div>`; }
      html += `<a href="#/${key}" data-r="${key}"><span class="ico">${r.icon}</span>${r.title.split(" (")[0]}</a>`;
    }
    UI.$("#nav").innerHTML = html;
  },

  defaultRoute() {
    if (this.me.role === "officer") return "mobile";
    if (this.me.role === "data_operator") return "portal-entry";
    if (this.me.role === "auditor") return "audit";
    return "dashboard";
  },

  async route() {
    const [key, ...rest] = location.hash.replace(/^#\/?/, "").split("/");
    if (!this.me || key === "login") {
      UI.$("#app").classList.add("hidden");
      UI.$("#login").classList.remove("hidden");
      return Views.login();
    }
    UI.$("#login").classList.add("hidden");
    UI.$("#app").classList.remove("hidden");
    if ((key === "entry" || key === "entries") && rest[0]) { location.hash = "#/entries"; return Views.entryDetail(+rest[0]); }
    const name = this.routes[key] && this.routes[key].show(this.me) ? key : this.defaultRoute();
    if (name !== key) { location.hash = "#/" + name; return; }
    document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("active", a.dataset.r === name));
    UI.$("#title").textContent = this.routes[name].title;
    UI.destroyCharts();
    UI.$("#view").innerHTML = '<p class="muted">Loading…</p>';
    try { await this.routes[name].view(rest); } catch (e) { UI.$("#view").innerHTML = `<div class="card"><b>Could not load:</b> ${UI.esc(e.message)}</div>`; }
  },

  view(html) { UI.$("#view").innerHTML = html; },
};

document.addEventListener("DOMContentLoaded", () => App.start());
