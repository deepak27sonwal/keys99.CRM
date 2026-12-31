// Call Now: one ranked queue of who to phone next — overdue follow-ups, follow-ups due today and brand-new leads nobody has touched.
// Call / WhatsApp reuse the shared buttons (workflow.js logs the call outcome); Note and Snooze sit on each row. Employees only receive their own leads.
(async function () {
  const page = await mountShell("callnow");
  if (!page) return;
  const state = { leads: [], err: "", tab: "all" };
  const prioN = (l) => (/^A/.test(l.priority) ? 0 : /^B/.test(l.priority) ? 1 : /^C/.test(l.priority) ? 3 : 2);
  async function load() {
    try { state.leads = Scope.leads(await Data.getLeads()); state.err = ""; return true; } catch (e) { state.err = e.message || String(e); return false; }
  }
  // why this lead is in the queue, and how urgent that is (lower = call sooner)
  function queue() {
    const now = new Date(), out = [];
    state.leads.forEach((l) => {
      if (CLOSED.includes(l.status) || !l.mobile) return;
      const t = l.followUpTs ? new Date(l.followUpTs) : null;
      if (t && t < now && !sameDay(t, now)) out.push({ l, kind: "over", rank: 0, at: t, why: "Overdue since " + relTime(t.toISOString()) });
      else if (t && sameDay(t, now)) out.push({ l, kind: "today", rank: t < now ? 1 : 2, at: t, why: t < now ? "Follow-up was due " + fmtTime(t.toISOString()) : "Follow-up at " + fmtTime(t.toISOString()) });
      else if (Data.waiting(l) !== null) out.push({ l, kind: "new", rank: 1, at: new Date(l.createdAt), why: "New lead waiting " + relTime(l.createdAt).replace(" ago", "") });
    });
    return out.sort((a, b) => a.rank - b.rank || prioN(a.l) - prioN(b.l) || a.at - b.at);
  }
  const LABEL = { over: "Overdue", today: "Due today", new: "New · untouched" };
  function draw() {
    if (state.err) { page.innerHTML = '<div class="card empty">Could not load leads: ' + esc(state.err) + "</div>"; return; }
    const all = queue(), n = (k) => all.filter((x) => x.kind === k).length, rows = state.tab === "all" ? all : all.filter((x) => x.kind === state.tab);
    const tabs = [["all", "All", all.length], ["over", "Overdue", n("over")], ["today", "Due today", n("today")], ["new", "New · untouched", n("new")]];
    render(page, html`
      <div class="page-head"><div><h1>Call Now</h1><p class="sub">Who to phone next — most urgent first. Overdue follow-ups, today's follow-ups and new leads nobody has called yet.</p></div>
        <div class="btns"><button type="button" class="btn" id="cnRefresh"><i data-lucide="refresh-cw"></i>Refresh</button></div></div>
      <div class="tabs-pill">${tabs.map(([k, t, c]) => html`<button type="button" class="pill ${k === state.tab ? "active" : ""}" data-tab="${k}">${t} (${c})</button>`)}</div>
      ${rows.length ? html`<ul class="cn-list">${rows.map(({ l, kind, why }) => { const la = Data.lastActivity(l); return html`<li class="cn-row cn-${kind}">
        <div class="cn-main"><div class="row">${avatar(l.name, 36)}<div><b>${l.name}</b><div class="muted cn-sub">${[l.project, l.requirement, l.location].filter(Boolean).join(" · ") || "—"}</div></div></div>
          <div class="cn-tags"><span class="cn-chip cn-${kind}">${LABEL[kind]}</span><span class="muted">${why}</span>${/^A/.test(l.priority) ? html`<span class="cn-chip cn-hi">High priority</span>` : raw("")}${l.status ? badge(l.status) : raw("")}</div>
          <div class="cn-note muted"><i data-lucide="${la.icon}"></i>${la.text}</div></div>
        <div class="cn-acts"><a class="btn gold" href="${telHref(l.mobile)}" data-lead="${l.dbId}"><i data-lucide="phone"></i>Call</a>
          <a class="btn" href="${waHref(l.mobile)}" data-lead="${l.dbId}" target="_blank" rel="noopener"><i data-lucide="message-circle"></i>WhatsApp</a>
          <button type="button" class="btn outline" data-note="${l.dbId}"><i data-lucide="list-checks"></i>Note</button>
          <button type="button" class="btn outline" data-snz="${l.dbId}"><i data-lucide="alarm-clock"></i>Snooze</button>
          <a class="btn outline" href="customer.html?id=${encodeURIComponent(l.id)}"><i data-lucide="user"></i>Profile</a></div></li>`; })}</ul>`
        : html`<div class="card empty"><i data-lucide="party-popper"></i><p>${all.length ? "Nothing in this group." : "You're all caught up — no overdue or untouched leads."}</p></div>`}`);
    page.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { state.tab = b.dataset.tab; draw(); }));
    page.querySelector("#cnRefresh").onclick = refresh;
    const lead = (b, a) => state.leads.find((l) => String(l.dbId) === b.dataset[a]);
    page.querySelectorAll("[data-note]").forEach((b) => (b.onclick = () => openNote(lead(b, "note"), refresh)));
    page.querySelectorAll("[data-snz]").forEach((b) => (b.onclick = () => openFollowUp(lead(b, "snz"), refresh)));
    if (window.lucide) lucide.createIcons();
  }
  const refresh = async () => { Data.cacheClear(); await load(); draw(); };
  Data.onRemote(async () => { const ok = await load(); draw(); return ok; });
  await load(); draw();
})();
