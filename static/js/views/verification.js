/* Verification queue (REQ-09.1, REQ-09.6): exception entries first; bulk verify after photos viewed. */
Views.verification = async function () {
  const rows = await API.get("/api/verification/queue");
  const mine = rows.filter((r) => r.mine), others = rows.filter((r) => !r.mine);
  const cols = [{ key: "sel", label: "", fmt: (v, r) => (r.exceptions.length || r.status !== "pending" ? "" : `<input type="checkbox" class="bv" value="${r.id}" onclick="event.stopPropagation()">`) },
    ...ENTRY_COLS.filter((c) => !["odometer", "full_tank"].includes(c.key))];
  App.view(`
    <div class="card"><h3>Awaiting my office (${mine.length})</h3>
      <div class="toolbar"><button class="btn green sm" id="bv-go">Bulk verify selected</button>
      <span class="muted small">Only entries without exceptions can be bulk-verified, and only after you have opened them to view the photographs (REQ-09.6).</span></div>
      ${UI.table(cols, mine, { onRow: (r) => Views.entryDetail(r.id), empty: "Queue is clear." })}</div>
    ${others.length ? `<div class="card"><h3>Subordinate offices' queues (visible to you; you may object)</h3>
      ${UI.table([...ENTRY_COLS.slice(0, 5), { key: "verifying_unit", label: "Verifying office" }, ENTRY_COLS[11], ENTRY_COLS[12]], others, { onRow: (r) => Views.entryDetail(r.id) })}</div>` : ""}`);
  UI.$("#bv-go").onclick = async () => {
    const ids = [...document.querySelectorAll(".bv:checked")].map((c) => +c.value);
    if (!ids.length) return UI.toast("Select entries first.", true);
    const r = await UI.run(() => API.post("/api/verification/bulk", { entry_ids: ids }));
    UI.toast(`Verified ${r.verified.length}. Skipped ${r.skipped.length}${r.skipped.length ? ": " + r.skipped.map((s) => `#${s.id} ${s.reason}`).join("; ") : ""}`, r.skipped.length > 0);
    App.route();
  };
};
