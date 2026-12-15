/* Runs the whole application inside this page: the Python API (the same code as the desktop app) runs in
   WebAssembly through Pyodide, and every request the screens make to /api/... is answered in-page.
   Nothing is sent anywhere. Changes are kept in this browser (IndexedDB) until "Reset demo data". */
window.NHMP_OFFLINE = true;
const Bridge = (() => {
  const realFetch = window.fetch.bind(window);
  const DB_PATH = "/data/demo.db", KEY = "nhmp-fuel-demo-db-v2";
  const abs = (p) => new URL(p, location.href).href;
  const BUILD = window.NHMP_BUILD;
  let handle = null, py = null, saveTimer = null, resolveReady, failReady;
  const ready = new Promise((ok, no) => { resolveReady = ok; failReady = no; });

  // ---- loading screen
  const overlay = document.createElement("div");
  overlay.id = "boot";
  overlay.innerHTML = `<div class="boot-box"><b>NHMP Fuel Accountability System</b><p id="boot-msg">Starting…</p>
    <div class="boot-bar"><i id="boot-bar"></i></div><p class="boot-note">Everything runs on this device; nothing you enter leaves it. The first start takes a minute; later starts are quick.</p></div>`;
  document.body.appendChild(overlay);
  const status = (text, pct) => {
    document.getElementById("boot-msg").textContent = text;
    if (pct !== undefined) document.getElementById("boot-bar").style.width = pct + "%";
  };

  // ---- this browser's saved copy of the database
  const openIdb = () => new Promise((ok, no) => {
    const r = indexedDB.open("nhmp-fuel-demo", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  const idb = async (mode, fn) => {
    try {
      const db = await openIdb();
      return await new Promise((ok, no) => {
        const tx = db.transaction("files", mode), req = fn(tx.objectStore("files"));
        tx.oncomplete = () => ok(req && req.result);
        tx.onerror = () => no(tx.error);
      });
    } catch (e) { return undefined; }  // private windows and some viewers have no storage: work in memory
  };
  const loadSaved = () => idb("readonly", (s) => s.get(KEY));
  const save = () => idb("readwrite", (s) => s.put(py.FS.readFile(DB_PATH), KEY));
  const scheduleSave = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 800); };

  async function fetchBytes(path, label, from, to) {
    const res = await realFetch(abs(path));
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    const total = +res.headers.get("content-length") || 0, reader = res.body.getReader(), parts = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); got += value.length;
      status(`${label} ${(got / 1e6).toFixed(1)} MB${total ? " of " + (total / 1e6).toFixed(1) + " MB" : ""}`,
             total ? from + ((to - from) * got) / total : from);
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  }
  const gunzip = async (bytes) =>
    new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());

  async function boot() {
    status("Loading the Python engine…", 5);
    py = await loadPyodide({ indexURL: new URL(BUILD.engine, location.href).href });
    status("Loading libraries…", 25);
    await py.loadPackage(BUILD.packages, { messageCallback: () => {} });
    if (BUILD.extraWheels.length) await py.loadPackage(BUILD.extraWheels.map((w) => abs(BUILD.engine + w)), { messageCallback: () => {} });
    status("Loading the application…", 40);
    const sources = JSON.parse(new TextDecoder().decode(await fetchBytes("app/nhmp_fuel.json", "Application", 40, 45)));
    for (const [path, code] of Object.entries(sources)) {
      py.FS.mkdirTree("/app/" + path.split("/").slice(0, -1).join("/"));
      py.FS.writeFile("/app/" + path, code);
    }
    py.runPython("import sys; sys.path.insert(0, '/app')");
    const browser = py.pyimport("nhmp_fuel.browser");
    py.FS.mkdirTree("/data");
    const saved = await loadSaved();
    if (saved) py.FS.writeFile(DB_PATH, saved);
    else if (BUILD.dataFile) py.FS.writeFile(DB_PATH, await gunzip(await fetchBytes(BUILD.dataFile, "Demo data", 45, 95)));
    else await makeDemoData(browser);
    status("Opening the register…", 97);
    browser.start(DB_PATH);
    handle = browser.handle;
    overlay.remove();
    resolveReady();
  }

  // First open of the web link: the demo month is generated here, once, then kept in this browser.
  async function makeDemoData(browser) {
    // Python holds the page while it works, so the message is set first and the bar shows the step reached.
    const steps = ["users and vehicles", "six weeks of fuel entries with photographs, tracker and sensor data", "verifications"];
    status("Creating the demo data on this device, first time only (about a minute)…", 50);
    await new Promise((r) => setTimeout(r, 80));
    let step = 0;
    browser.make_demo_database(DB_PATH, () => status(`Creating the demo data: ${steps[Math.min(step++, 2)]}…`, 50 + 15 * step));
    await save();
  }

  // ---- every /api/ request is answered by the in-page Python app
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    const at = url.pathname.indexOf("/api/");
    if (at < 0) return realFetch(input, init);
    await ready;
    const method = (init.method || "GET").toUpperCase(), headers = {};
    new Headers(init.headers || {}).forEach((v, k) => (headers[k] = v));
    const result = await handle(method, url.pathname.slice(at) + url.search, JSON.stringify(headers),
                                typeof init.body === "string" ? init.body : null);
    const [status, type, body] = result.toJs();
    result.destroy();
    if (method !== "GET") scheduleSave();
    return new Response(status === 204 || status === 304 ? null : body, { status, headers: { "content-type": type } });
  };

  // ---- pictures served by the API (signed photo links) become in-page images
  const fixImages = (root) => root.querySelectorAll?.('img[src*="/api/"]').forEach(async (img) => {
    const src = img.getAttribute("src");
    img.removeAttribute("src");
    const blob = await (await window.fetch(src)).blob();
    const local = URL.createObjectURL(blob);
    img.src = local;
    if (img.dataset.src) img.dataset.src = local;
  });
  new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach((n) => n.nodeType === 1 && fixImages(n))))
    .observe(document.body, { childList: true, subtree: true });

  function confirmReset() {
    const body = UI.modal("Reset demo data", `<p>This removes everything entered on this device and restores the original demo data.</p>
      <button class="btn" id="reset-yes">Reset</button> <button class="btn sec" onclick="UI.closeModal()">Cancel</button>`);
    body.querySelector("#reset-yes").onclick = async () => {
      await idb("readwrite", (s) => s.delete(KEY));
      try { sessionStorage.clear(); } catch (e) { /* no storage */ }
      location.hash = "";
      location.reload();
    };
  }

  boot().catch((e) => { status("Could not start: " + e.message); failReady(e); console.error(e); });
  return { ready, confirmReset };
})();
