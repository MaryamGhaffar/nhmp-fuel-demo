/* Sign-in (REQ-01.1 to REQ-01.4) with a quick-pick list of demo users. */
Views.login = async function () {
  const root = UI.$("#login");
  let demo = { users: [], password: "" };
  try { demo = await API.get("/api/demo/users"); } catch (e) {}
  const ROLE_LABEL = { administrator: "Administrator", supervisory: "Supervisory officer", data_operator: "Data operator", officer: "Officer (mobile app)", auditor: "Auditor (read-only)" };
  const groups = {};
  demo.users.forEach((u) => (groups[u.role] = groups[u.role] || []).push(u));
  root.innerHTML = `
    <div class="pitch">
      <h1>Fuel Accountability System</h1>
      <p>National Highways &amp; Motorway Police. Every litre recorded with four photographs, matched to the GPS tracker,
      checked by 21 automatic rules, verified through the chain of command and reported up to Headquarters.</p>
      <ul>
        <li>Officer Mobile App: fuel entry at the pump, OCR pre-fill, offline queue</li>
        <li>Command Portal: verification, dashboards, monthly reports, audit trail</li>
        <li>Independent evidence: GPS tracker, fuel-tank sensor, AI pattern checks</li>
      </ul>
      <p class="small">Offline demonstration. All data is synthetic.</p>
    </div>
    <div class="panel">
      <h2 style="margin-top:0;color:var(--navy)">Sign in</h2>
      <div class="form">
        ${UI.field("Service number", '<input id="l-sno" autocomplete="username">')}
        ${UI.field("Password", '<input id="l-pw" type="password" autocomplete="current-password">')}
      </div>
      <div id="l-mfa" class="hidden" style="margin-top:10px">
        ${UI.field("Authenticator code (MFA)", '<input id="l-code" maxlength="6">')}
        <p class="small muted">Demo: the code your authenticator app would show is <b id="l-hint"></b>.</p>
      </div>
      <p><button class="btn" id="l-go">Sign in</button> <span class="small muted">Demo password for every user: <b>${UI.esc(demo.password)}</b></span></p>
      <h3 style="color:var(--navy)">Quick sign-in as a demo user</h3>
      ${Object.entries(groups).map(([role, us]) => `
        <div class="small muted" style="margin-top:10px">${ROLE_LABEL[role] || role}</div>
        <div class="userpick">${us.map((u) => `<button data-sno="${UI.esc(u.service_no)}"><b>${UI.esc(u.name)}</b>
          <small>${UI.esc(u.service_no)} · ${UI.esc(u.rank)} · ${UI.esc(u.unit)}</small></button>`).join("")}</div>`).join("")}
    </div>`;
  let token = null;
  const go = async () => {
    try {
      if (!token) {
        const r = await API.post("/api/auth/login", { service_no: UI.$("#l-sno").value, password: UI.$("#l-pw").value, device: "PORTAL" });
        token = r.token;
        API.setToken(token);
        if (r.mfa_required) {
          UI.$("#l-mfa").classList.remove("hidden");
          const { code } = await API.get(`/api/demo/mfa-code/${encodeURIComponent(UI.$("#l-sno").value)}`);
          UI.$("#l-hint").textContent = code;
          UI.$("#l-code").value = code;
          UI.$("#l-code").focus();
          return;
        }
      } else {
        await API.post("/api/auth/mfa", { code: UI.$("#l-code").value });
      }
      await App.loadSession();
      location.hash = "#/" + App.defaultRoute();
    } catch (e) {
      if (!UI.$("#l-mfa").classList.contains("hidden")) { /* keep token for retry */ } else { token = null; API.setToken(""); }
      UI.toast(e.message, true);
    }
  };
  UI.$("#l-go").onclick = go;
  UI.$("#l-pw").onkeydown = (e) => e.key === "Enter" && go();
  root.querySelectorAll(".userpick button").forEach((b) => (b.onclick = () => {
    token = null;
    UI.$("#l-mfa").classList.add("hidden");
    UI.$("#l-sno").value = b.dataset.sno;
    UI.$("#l-pw").value = demo.password;
    go();
  }));
};
