/* Thin client for the local REST API. Every screen goes through here. */
const API = (() => {
  // Storage may be missing in sandboxed viewers: fall back to memory.
  const store = { get: (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
                  set: (k, v) => { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); } catch (e) { /* memory only */ } } };
  let token = store.get("token") || "";

  async function request(method, path, body) {
    const opts = { method, headers: { "Content-Type": "application/json" } };
    if (token) opts.headers.Authorization = "Bearer " + token;
    if (body !== undefined) opts.body = JSON.stringify(body);
    const res = await fetch(path, opts);
    if (res.status === 401 && path !== "/api/auth/login" && path !== "/api/auth/mfa") {
      setToken("");
      location.hash = "#/login";
      throw new Error("Please sign in again.");
    }
    const type = res.headers.get("content-type") || "";
    const data = type.includes("json") ? await res.json() : await res.text();
    if (!res.ok) throw new Error((data && data.detail) || res.statusText);
    return data;
  }

  function setToken(t) {
    token = t;
    store.set("token", t);
  }

  async function download(path, filename) {
    const res = await fetch(path, { headers: { Authorization: "Bearer " + token } });
    if (!res.ok) throw new Error((await res.json()).detail || res.statusText);
    const blob = await res.blob();
    if (window.NHMP_OFFLINE) return showFile(blob, filename);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  }

  async function openHtml(path) {
    const res = await fetch(path, { headers: { Authorization: "Bearer " + token } });
    const html = await res.text();
    const w = window.NHMP_OFFLINE ? null : window.open("", "_blank");
    if (w) { w.document.open(); w.document.write(html); w.document.close(); return; }
    UI.modal("Report", '<iframe id="report-frame"></iframe><p class="small muted">Use the Print button inside the report to save it as PDF where your browser allows.</p>');
    UI.$("#report-frame").srcdoc = html;
  }

  // Pages inside a viewer or app cannot save files: show the content instead (CSV) or explain (Excel).
  async function showFile(blob, filename) {
    if (!/\.csv$/i.test(filename)) return UI.toast("Excel download works in the desktop version. Here, open the report and print it, or use CSV.", true);
    const text = await blob.text();
    UI.modal(filename, `<p class="small muted">Copy this and paste it into Excel.</p><button class="btn sm" id="copy-csv">Copy</button>
      <textarea id="csv-text" style="width:100%;height:50vh;margin-top:8px" readonly></textarea>`);
    UI.$("#csv-text").value = text;
    UI.$("#copy-csv").onclick = () => navigator.clipboard.writeText(text).then(() => UI.toast("Copied."), () => UI.$("#csv-text").select());
  }

  const qs = (params) => {
    const p = Object.entries(params).filter(([, v]) => v !== "" && v !== null && v !== undefined);
    return p.length ? "?" + p.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&") : "";
  };

  return {
    get: (p, params = {}) => request("GET", p + qs(params)),
    post: (p, body = {}) => request("POST", p, body),
    put: (p, body = {}) => request("PUT", p, body),
    setToken, hasToken: () => !!token, download, openHtml,
  };
})();
