// Sales Pipeline: every lead on a board by stage (drag a card to change its stage), plus summary, performance and bulk actions.
(async function () {
  const page = await mountShell("pipeline");
  if (!page) return;
  const COLS = [...STATUSES.filter((s) => s !== "Spam"), "Spam"];     // Booking Cancelled sits right after Booking Done
  const RANGES = { all: "All time", today: "Today", yesterday: "Yesterday", "7d": "Last 7 days", "30d": "Last 30 days", month: "This month", "90d": "Last 3 months" };
  const state = { q: "", cq: {}, leads: [], bookings: [], visits: [], team: [], view: "kanban", type: "", range: "month", select: false, sel: new Set(), shown: {} };
  let restoredAt = 0;                                // scroll events caused by putting the scroll position back must not load more
  const STEP = 5;                                  // each column shows its 5 newest leads, and 5 more every time it is scrolled to the bottom
  let chart = null;

  const warm = Data.cachedLists({ all: false });            // cached-first: paint the copy loaded a moment ago, then refresh quietly
  let teamReady = Promise.resolve();
  async function load(c) {
    try {
      if (c) ({ leads: state.leads, bookings: state.bookings, visits: state.visits } = c);
      else [state.leads, state.bookings, state.visits] = await Promise.all([Data.getLeads(), Data.getBookings(), Data.getSiteVisits().catch(() => [])]);
      ({ leads: state.leads, bookings: state.bookings, visits: state.visits } = Scope.apply({ leads: state.leads, bookings: state.bookings, visits: state.visits }));
      if (c) teamReady = Data.getTeamCached().then((t) => { state.team = t; }).catch(() => { state.team = []; });         // only needed once a bulk action is used (it waits for this)
      else { try { state.team = await Data.getTeamCached(); } catch { state.team = []; } }
    } catch (e) { page.innerHTML = '<div class="card empty">Could not load the pipeline: ' + esc(e.message) + "</div>"; return false; }
    state.sel = new Set([...state.sel].filter((id) => state.leads.some((l) => l.dbId === id)));
    return true;
  }
  if (!(await load(warm))) return;

  const inRange = (l) => inRangeTs(l.createdAt, state.range);
  const hay = (l) => [l.name, l.mobile, l.email, l.project, l.id, l.agent].join(" ").toLowerCase();
  const pool = () => state.leads.filter((l) => (!state.type || l.propertyType === state.type) && (!state.q || hay(l).includes(state.q.toLowerCase())));
  const scoped = () => pool().filter(inRange);
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);

  function fuChip(l) {
    if (l.followUpTs && !CLOSED.includes(l.status)) {
      const t = new Date(l.followUpTs), now = new Date();
      if (sameDay(t, now)) return html`<span class="kb-chip fu-today">Today ${fmtTime(t)}</span>`;
      if (t < now) return html`<span class="kb-chip fu-over">Overdue ${fmtDay(t).slice(0, 6)}</span>`;
      return html`<span class="kb-chip">${fmtDay(t).slice(0, 6)}</span>`;
    }
    return html`<span class="kb-chip muted">${relTime(l.createdAt)}</span>`;
  }
  const PS_ONLY = "Only a Booking Done lead can be moved to Post Sale.";
  const canPost = (l, to) => to !== "Post Sale" || l.status === "Booking Done" || l.status === "Post Sale";     // Post Sale is reached with the Move to Post Sale button, from Booking Done only
  function toPostSale(l) {
    showDialog("Move to Post Sale", html`<p>Move <b>${l.name}</b> to Post Sale? The booking then continues in the Post Sales pipeline, and employees can no longer change the stage except to cancel.</p>`,
      [["Cancel", null], ["Move to Post Sale", async (close) => { close(); await moveTo(l, "Post Sale"); }, "gold"]]);
  }
  function card(l) {
    const chk = state.select ? html`<input type="checkbox" class="kb-chk" data-chk="${l.dbId}" ${state.sel.has(l.dbId) ? raw("checked") : raw("")} aria-label="Select ${l.name}">` : raw("");
    return html`<div class="kb-card s-${slug(l.status)} ${l.agent ? "" : "un-card"}" data-id="${l.dbId}" tabindex="0" aria-label="${l.name}, ${l.status}">
      <div class="kb-top">${chk}${avatar(l.name, 32)}<div class="kb-nm"><b>${l.name}</b>${l.project ? html`<small><i data-lucide="map-pin"></i>${l.project}</small>` : raw("")}<small class="kb-who ${l.agent ? "" : "un"}" title="Assigned to ${l.agent || "nobody"}"><i data-lucide="${l.agent ? "user-check" : "user-x"}"></i>${l.agent || "Unassigned"}</small></div>
        <button class="kb-k" data-menu="${l.dbId}" aria-label="Actions for ${l.name}"><i data-lucide="more-vertical"></i></button></div>
      ${l.budget ? html`<div class="kb-bud">₹ ${l.budget.replace(/^₹\s*/, "")}</div>` : raw("")}
      ${(l.status === "Spam" || l.status === "Booking Cancelled") && l.lostReason ? html`<div class="kb-why">Reason: ${l.lostReason}</div>` : raw("")}
      ${l.status === "Booking Done" ? html`<button type="button" class="kb-ps" data-ps="${l.dbId}"><i data-lucide="arrow-right-circle"></i>Move to Post Sale</button>` : raw("")}<div class="kb-bot">${fuChip(l)}${priorityChip(l)}${manualTag(l)}<span class="kb-acts"><a href="${telHref(l.mobile)}" data-lead="${l.dbId}" aria-label="Call ${l.name}"><i data-lucide="phone"></i></a><a href="${waHref(l.mobile)}" data-lead="${l.dbId}" target="_blank" rel="noopener" aria-label="WhatsApp ${l.name}"><i data-lucide="message-circle"></i></a></span></div></div>`;
  }
  function board(L) {
    return html`<div class="kb" role="list" data-fx>${COLS.map((st) => { const cq = (state.cq[st] || "").toLowerCase(), items = L.filter((l) => l.status === st && (!cq || hay(l).includes(cq))).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)), shown = Math.max(STEP, state.shown[st] || STEP), more = items.length - shown;
      return html`<section class="kb-col s-${slug(st)}" data-col="${st}" role="listitem" aria-label="${st}, ${items.length} leads"><header class="kb-h"><b>${st}</b><span>${items.length} Leads</span></header><label class="kb-q"><i data-lucide="search"></i><input type="search" data-cq="${st}" placeholder="Search ${st}…" value="${state.cq[st] || ""}" aria-label="Search in ${st}"></label>
        <div class="kb-body" data-drop="${st}">${items.length ? items.slice(0, shown).map(card) : html`<div class="kb-empty"><i data-lucide="inbox"></i>No leads here</div>`}${more > 0 ? html`<button class="kb-more" data-more="${st}">Show ${Math.min(STEP, more)} more · showing ${shown} of ${items.length}</button>` : items.length > STEP ? html`<div class="kb-end">Showing all ${items.length}</div>` : raw("")}</div></section>`; })}</div>`;
  }
  function list(L) {
    const rank = (s) => COLS.indexOf(s), rows = [...L].sort((a, b) => rank(a.status) - rank(b.status));
    return html`<div class="card table-wrap" data-fx><table class="leads-t pl-t"><thead><tr><th>Customer</th><th>Project</th><th>Stage</th><th>Priority</th><th>Follow-up</th><th>Agent</th><th>Actions</th></tr></thead><tbody>
      ${rows.length ? rows.map((l) => html`<tr class="lead-row s-${slug(l.status)}" data-id="${l.dbId}"><td data-label="Customer"><div class="row">${avatar(l.name, 28)}<b>${l.name}</b></div></td><td data-label="Project">${l.project || "—"}</td>
        <td data-label="Stage">${badge(l.status)}</td><td data-label="Priority">${prioLevel(l) ? priorityChip(l) : "—"}</td><td data-label="Follow-up">${fuChip(l)}</td><td data-label="Agent">${l.agent || "—"}</td>
        <td data-label="Actions"><div class="acts"><a class="act act-call" href="${telHref(l.mobile)}" data-lead="${l.dbId}" aria-label="Call ${l.name}"><i data-lucide="phone"></i></a><a class="act act-wa" href="${waHref(l.mobile)}" data-lead="${l.dbId}" target="_blank" rel="noopener" aria-label="WhatsApp ${l.name}"><i data-lucide="message-circle"></i></a><button class="act" data-menu="${l.dbId}" aria-label="More for ${l.name}"><i data-lucide="more-vertical"></i></button></div></td></tr>`) : html`<tr><td colspan="7" class="empty">No leads found.</td></tr>`}</tbody></table></div>`;
  }
  function funnel(f) {
    const W = 300, H = 26, GAP = 3, n = PIPELINE.length;
    const seg = (st, i) => { const w = W * (0.45 + 0.55 * (f.reached[i] / Math.max(1, f.total))), y = i * (H + GAP), x = (W - w) / 2;
      return html`<g class="f-seg s-${slug(st)}"><title>${st}: ${f.reached[i]} reached · ${f.here[i]} furthest here</title><polygon points="${x},${y} ${x + w},${y} ${x + w * 0.94},${y + H} ${x + w * 0.06},${y + H}"></polygon><text x="${W / 2}" y="${y + H / 2 + 4}" text-anchor="middle">${f.reached[i]}</text></g>`; };
    return html`<svg class="f-svg" viewBox="0 0 ${W} ${n * (H + GAP) - GAP}" role="img" aria-label="Pipeline funnel: ${PIPELINE.map((st, i) => st + " " + f.reached[i]).join(", ")}">${PIPELINE.map(seg)}</svg>`;
  }
  const memberNames = () => state.team.filter((m) => (m.status || "Active") === "Active").map((m) => m.name);

  function draw() {
    if (chart) { chart.destroy(); chart = null; }
    const keepLeft = (page.querySelector(".kb") || {}).scrollLeft || 0, keepTop = {}; page.querySelectorAll(".kb-body").forEach((b) => (keepTop[b.dataset.drop] = b.scrollTop));
    const L = scoped(), counts = {}; L.forEach((l) => (counts[l.status] = (counts[l.status] || 0) + 1));
    const bkDates = bookDatesOf(state.bookings), bookedL = pool().filter((l) => { const d = bookedAt(l, bkDates); return d && inRangeTs(d, state.range); });   // booked = moved to Booking Done / Post Sale inside the period
    const pf = pipelineFunnel(pool(), state.range, bkDates);     // the cone: leads that reached each stage in the period (stage history)
    const ids = new Set(bookedL.map((l) => l.dbId)), active = L.filter((l) => !CLOSED.includes(l.status)).length;
    const booked = bookedL.length, comm = state.bookings.filter((b) => ids.has(b.enquiry_id)).reduce((t, b) => t + Number(b.commission_amount || 0), 0);
    const kpis = [["Total Leads", L.length.toLocaleString("en-IN"), "", "users", 1], ["Active in Pipeline", active, "", "filter"], ["In Negotiation", counts["On Negotiations"] || 0, "", "handshake"],
      ["Booking Done", booked, "", "calendar-check"], ["Estimated Commission", fmtMoney(comm), "", "check-circle-2", 0, 1], ["Bookings ÷ New Leads", Math.min(100, pct(booked, L.length)) + "%", "", "trophy"]];
    const types = [...new Set(state.leads.map((l) => l.propertyType).filter(Boolean))].sort();
    const projMap = new Map(); L.forEach((l) => { if (!l.project) return; const p = projMap.get(l.project) || { t: 0, b: 0 }; p.t++; if (BOOKED.includes(l.status)) p.b++; projMap.set(l.project, p); });
    const tops = [...projMap].map(([n, p]) => [n, pct(p.b, p.t), p.t]).sort((a, b) => b[1] - a[1] || b[2] - a[2]).slice(0, 5), topMax = Math.max(1, ...tops.map((t) => t[1]));
    const nSel = state.sel.size, dis = nSel ? raw("") : raw("disabled");
    render(page, html`
      <div class="page-head pl-head"><div><h1>Sales Pipeline</h1><p class="sub">Track your leads across the entire sales journey, drag and drop to update stages.</p></div>
        <div class="btns pl-tools fbar"><label class="pp-search fb-s"><i data-lucide="search"></i><input id="pq" type="search" placeholder="Search leads in the pipeline…" value="${state.q}" aria-label="Search leads in the pipeline"></label><div class="frow"><label class="pl-for">Pipeline for:<select class="select" id="ptype"><option value="">All types</option>${types.map((t) => html`<option ${t === state.type ? raw("selected") : raw("")}>${t}</option>`)}</select></label>
          <select class="select" id="prange" aria-label="Period">${Object.entries(RANGES).map(([k, v]) => html`<option value="${k}" ${k === state.range ? raw("selected") : raw("")}>${v}</option>`)}</select>
          <div class="seg-toggle" role="group" aria-label="View"><button data-view="kanban" class="${state.view === "kanban" ? "on" : ""}" aria-pressed="${state.view === "kanban"}"><i data-lucide="layout-dashboard"></i>Kanban</button><button data-view="list" class="${state.view === "list" ? "on" : ""}" aria-pressed="${state.view === "list"}"><i data-lucide="list"></i>List</button></div>
          <button class="btn gold" id="padd"><i data-lucide="plus"></i>Add Lead</button></div></div></div>
      <div class="kpis k6 pl-kpis">${kpis.map(kpiCard)}</div>
      ${state.view === "kanban" ? board(L) : list(L)}
      <div class="pl-bottom">
        <section class="card p"><h3 class="sec">Pipeline Summary</h3><p class="muted f-note">Leads that reached each stage during ${RANGES[state.range] || "this period"}.</p><div class="pl-sum">${funnel(pf)}<ul class="pl-leg">${PIPELINE.map((st, i) => html`<li class="s-${slug(st)}"><i></i><span>${st}</span><b>${pf.reached[i]}</b><small>(${pct(pf.reached[i], pf.total)}%)</small></li>`)}<li class="s-Booking-Cancelled"><i></i><span>Booking Cancelled</span><b>${pf.cancelled}</b></li><li class="s-Spam"><i></i><span>Spam</span><b>${pf.spam}</b></li></ul></div></section>
        <section class="card p"><h3 class="sec">Conversion &amp; Performance</h3><div class="chart-box"><canvas id="pchart" aria-label="Leads, bookings and conversion rate for the last six months"></canvas></div></section>
        <section class="card p"><h3 class="sec">Lead Actions</h3><div class="pl-act">
          <button class="btn ${state.select ? "gold" : "outline"}" id="pselect"><i data-lucide="check-square"></i>${state.select ? "Selecting: " + nSel + " chosen" : "Select leads"}</button>
          <button class="btn outline" id="bStage" ${dis}><i data-lucide="repeat"></i>Bulk Update Stage</button><button class="btn outline" id="bTransfer" ${dis}><i data-lucide="send"></i>Transfer Leads</button>${window.ME && window.ME.role === "employee" ? "" : raw(`<button class="btn outline" id="bAgent" ${dis}><i data-lucide="user-plus"></i>Assign to Agent</button>`)}
          <button class="btn outline" id="bFollow" ${dis}><i data-lucide="calendar-plus"></i>Add Follow-up</button><button class="btn outline danger" id="bLost" ${dis}><i data-lucide="x"></i>Mark as Lost</button><button class="btn outline danger" id="bSpam" ${dis}><i data-lucide="ban"></i>Mark as Spam</button></div></section>
        <section class="card p"><h3 class="sec">Top Projects by Conversion</h3>${tops.length ? html`<ul class="pl-top">${tops.map(([n, p]) => html`<li><span>${n}</span><div class="bar"><i style="width:${Math.max(3, (p / topMax) * 100)}%"></i></div><b>${p}%</b></li>`)}</ul>` : html`<div class="empty-sm">No projects in this period.</div>`}</section>
      </div>`);
    bind(L); drawChart();
    const kb = page.querySelector(".kb"); if (kb) kb.scrollLeft = keepLeft;
    restoredAt = performance.now(); page.querySelectorAll(".kb-body").forEach((b) => (b.scrollTop = state.topReset ? 0 : keepTop[b.dataset.drop] || 0)); state.topReset = false;   // a filter change starts every column from its newest card
  }

  function drawChart() {
    const cv = page.querySelector("#pchart"); if (!cv || !window.Chart) return;
    const now = new Date(), months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1)), mk = (d) => d.getFullYear() + "-" + d.getMonth();
    // Leads are plotted in the month they were CREATED; bookings in the month the lead was moved to Booking Done / Post Sale (so a booking today moves this month's bar).
    const lm = new Map(), bm = new Map(), P = pool(), bkDates = bookDatesOf(state.bookings);
    P.forEach((l) => { const k = mk(new Date(l.createdAt)); lm.set(k, (lm.get(k) || 0) + 1); const bd = bookedAt(l, bkDates); if (bd) { const bk = mk(bd); bm.set(bk, (bm.get(bk) || 0) + 1); } });
    const vm = new Map(), poolIds = new Set(P.map((l) => l.dbId));
    state.visits.forEach((v) => { if (!poolIds.has(v.enquiry_id) || !v.visit_at) return; const k = mk(new Date(v.visit_at)); vm.set(k, (vm.get(k) || 0) + 1); });   // visits by the month they are scheduled for
    const vs = months.map((d) => vm.get(mk(d)) || 0), ls = months.map((d) => lm.get(mk(d)) || 0), bs = months.map((d) => bm.get(mk(d)) || 0), grid = { color: Theme.grid() }, ticks = { font: { size: 11 } };
    chart = new Chart(cv, { data: { labels: months.map((d) => d.toLocaleString("en-US", { month: "short" })), datasets: [
      { type: "bar", label: "Leads created", data: ls, backgroundColor: "#9adbc8", borderRadius: 4, yAxisID: "y" }, { type: "bar", label: "Bookings (Booking Done / Post Sale)", data: bs, backgroundColor: "#0f7a6b", borderRadius: 4, yAxisID: "y" },
      { type: "bar", label: "Site visits", data: vs, backgroundColor: "#3b82f6", borderRadius: 4, yAxisID: "y" },
      { type: "line", label: "Bookings ÷ leads created (%)", data: months.map((d, i) => Math.min(100, pct(bs[i], ls[i]))), borderColor: "#e8a91f", backgroundColor: "#e8a91f", tension: 0.3, yAxisID: "y1" }] },
      options: { maintainAspectRatio: false, plugins: { legend: { position: "top", labels: { boxWidth: 10, font: { size: 11 } } } }, scales: { x: { grid: { display: false }, ticks }, y: { beginAtZero: true, grid, ticks: { ...ticks, precision: 0 } }, y1: { position: "right", beginAtZero: true, grid: { display: false }, ticks } } } });
  }

  const byId = (id) => state.leads.find((l) => l.dbId === Number(id));
  const refresh = async () => { const ok = await load(); if (ok) draw(); return ok; };
  Data.onRemote(refresh);
  // After a lead lands in a column, make sure that column is long enough to show it (it may be older than the 5 newest).
  function keepVisible(dbId, status) {
    const x = state.leads.find((q) => q.dbId === dbId); if (!x) return;
    const idx = scoped().filter((q) => q.status === status).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).findIndex((q) => q.dbId === dbId);
    if (idx >= Math.max(STEP, state.shown[status] || STEP)) { state.shown[status] = idx + 1; draw(); }
  }
  // Move one lead to another stage: the card moves at once; if the database refuses, it goes back and says why.
  async function moveTo(l, status) {
    if (!l || l.status === status) return;
    if (!canMoveStage(l, status)) return toast(LOCK_MSG);
    if (!canPost(l, status)) return toast(PS_ONLY);       // booked leads: only cancel or Post Sale (admins can still correct them)
    if (status === "Spam") return openSpam(l, async () => { await refresh(); keepVisible(l.dbId, "Spam"); });
    if (needsBookingDetails(l.status, status)) return openBooking(l, async () => { await refresh(); keepVisible(l.dbId, status); });     // flat and deal details first; the card moves only once they are saved
    if (needsVisitDetails(l, status)) return openVisitStage(l, status, async () => { await refresh(); keepVisible(l.dbId, status); });     // visit date/time (and, for Visit Done, projects and photos) first; the card moves only once they are saved
    if (status === "Booking Cancelled") return openCancelBooking(l, async () => { await refresh(); keepVisible(l.dbId, status); });
    const old = l.status; l.status = status;
    const idx = scoped().filter((x) => x.status === status).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).indexOf(l); state.shown[status] = Math.max(STEP, state.shown[status] || STEP, idx + 1);   // the card you just dropped stays visible
    draw();
    { const el = page.querySelector(`.kb-card[data-id="${l.dbId}"]`); if (el) el.classList.add("dropped"); }
    try { await Data.updateLead(l.dbId, { status }); toast(l.name + " → " + status); }
    catch (e) { l.status = old; draw(); toast("Could not move the lead: " + (e.message || e)); }
  }
  function leadMenu(btn, l) {
    popMenu(btn, [["Open profile", "user", () => (location.href = "customer.html?id=" + encodeURIComponent(l.id))], ["Activity history", "history", () => openHistory(l)], ["Edit lead", "pencil", () => openEditLead(l, refresh)],
      ["Add note", "sticky-note", () => openNote(l, refresh)], ["Transfer to…", "send", () => openTransfer(l, refresh)], ["Add follow-up", "calendar-plus", () => openFollowUp(l, refresh)],
      ...(l.status === "Booking Done" ? [["Move to Post Sale", "arrow-right-circle", () => toPostSale(l)]] : []),
      ["Move to…", "repeat", () => openModal("Move " + l.name, html`<div class="form">${selectField("Stage", "status", stageChoices(l, COLS.filter((x) => x !== "Post Sale" || l.status === "Post Sale")), l.status, "full")}</div>`, async (f) => { await moveTo(l, f.status); }, "Move")],
      ...(canMoveStage(l, "Spam") ? [["Mark as spam", "ban", () => openSpam(l, refresh), true]] : [])]);
  }
  const chosen = () => [...state.sel].map(byId).filter(Boolean);
  async function each(list, fn, msg) {
    let bad = 0; for (const l of list) { try { await fn(l); } catch { bad++; } }
    toast(bad ? `${list.length - bad} updated, ${bad} failed` : msg); state.sel.clear(); await refresh();
  }

  function bind(L) {
    const keepQ = (inp, set) => { inp.oninput = () => { set(inp.value.trim()); state.shown = {}; const sel = inp.selectionStart, id = inp.id, cq = inp.dataset.cq; draw(); const n = id ? page.querySelector("#" + id) : page.querySelector('[data-cq="' + cq + '"]'); if (n) { n.focus(); n.setSelectionRange(sel, sel); } }; };
    keepQ(page.querySelector("#pq"), (v) => (state.q = v));
    page.querySelectorAll("[data-cq]").forEach((i) => keepQ(i, (v) => (state.cq[i.dataset.cq] = v)));
    page.querySelector("#ptype").onchange = (e) => { state.type = e.target.value; state.shown = {}; state.topReset = true; draw(); };
    page.querySelector("#prange").onchange = (e) => { state.range = e.target.value; state.shown = {}; state.topReset = true; draw(); };
    page.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => { state.view = b.dataset.view; draw(); }));
    page.querySelector("#padd").onclick = () => openAddLead(refresh);
    const loadMore = (st) => { state.shown[st] = Math.max(STEP, state.shown[st] || STEP) + STEP; draw(); };
    page.querySelectorAll("[data-more]").forEach((b) => (b.onclick = () => loadMore(b.dataset.more)));
    page.querySelectorAll(".kb-body").forEach((z) => (z.onscroll = () => { if (performance.now() - restoredAt > 250 && z.querySelector("[data-more]") && z.scrollTop + z.clientHeight >= z.scrollHeight - 30) loadMore(z.dataset.drop); }));
    page.querySelectorAll("[data-ps]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); toPostSale(byId(b.dataset.ps)); }));
    page.querySelectorAll("[data-menu]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); leadMenu(b, byId(b.dataset.menu)); }));
    page.querySelectorAll("[data-chk]").forEach((c) => (c.onchange = () => { const id = Number(c.dataset.chk); c.checked ? state.sel.add(id) : state.sel.delete(id); draw(); }));
    page.querySelectorAll(".kb-card").forEach((c) => {
      c.onclick = (e) => { if (e.target.closest("a,button,input") || performance.now() - dnd.endedAt < 400) return; if (state.select) { const id = Number(c.dataset.id); state.sel.has(id) ? state.sel.delete(id) : state.sel.add(id); draw(); } else location.href = "customer.html?id=L-" + c.dataset.id; };
      c.onkeydown = (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === c) { e.preventDefault(); c.click(); } };
    });
    page.querySelectorAll("tr.lead-row").forEach((r) => (r.onclick = (e) => { if (!e.target.closest("a,button")) location.href = "customer.html?id=L-" + r.dataset.id; }));
    page.querySelector("#pselect").onclick = () => { state.select = !state.select; if (!state.select) state.sel.clear(); if (state.view !== "kanban") state.view = "kanban"; draw(); };
    page.querySelector("#bStage").onclick = () => { openModal("Update stage for " + chosen().length + " leads", html`<div class="form">${selectField("New stage", "status", STATUSES.filter((s) => s !== "Spam" && s !== "Booking Done" && s !== "Post Sale" && s !== "Visit Scheduled" && s !== "Visit Done"), "", "full")}${reasonField()}<p class="full muted" style="font-size:12px">To move leads to Booking Done, Visit Scheduled or Visit Done, open each one (drag it or use Move to…): the deal or visit details are needed for every lead.</p></div>`, async (f) => { const all = chosen(), ok = all.filter((l) => canMoveStage(l, f.status)), skipped = all.length - ok.length; await each(ok, (l) => Data.updateLead(l.dbId, { status: f.status, ...(needsReason(f.status) ? { lostReason: f.reason } : needsReason(l.status) ? { lostReason: "" } : {}) }), skipped ? `Stage updated for ${ok.length}; ${skipped} booked lead${skipped > 1 ? "s were" : " was"} left as they are (booked leads can only be cancelled or moved to Post Sale)` : "Stage updated"); }, "Update");
      wireReason(document.querySelector(".overlay.open .modal") || document, ""); };
    page.querySelector("#bTransfer").onclick = () => openTransfer(chosen(), async () => { state.sel.clear(); await refresh(); });
    const bA = page.querySelector("#bAgent"); if (bA) bA.onclick = async () => { await teamReady; const names = memberNames(); if (!names.length) return toast("Add a team member first (Agents & Teams)"); openModal("Assign " + chosen().length + " leads", html`<div class="form">${selectField("Agent", "agent", names, "", "full")}</div>`, async (f) => { const fresh = await Data.getTeam().catch(() => state.team);   /* read the email now: it may have been changed since this page loaded */ const picked = state.team.find((m) => m.name === f.agent), who = (picked && fresh.find((m) => m.id === picked.id)) || fresh.find((m) => m.name === f.agent) || {}; /* by id, so a rename since page load is followed */ return each(chosen(), (l) => Data.updateLead(l.dbId, { agent: who.name || f.agent, agentEmail: who.email || null }), "Leads assigned"); }, "Assign"); };
    page.querySelector("#bFollow").onclick = () => openModal("Add follow-up for " + chosen().length + " leads", html`<div class="form">${field("Date & time *", "follow_up", "", "datetime-local", "required", "full")}<label class="full">Note (optional)<textarea name="note" rows="2"></textarea></label></div>`, async (f) => each(chosen(), (l) => Data.scheduleFollowUp(l, fromLocalInput(f.follow_up), (f.note || "").trim()), "Follow-ups scheduled"), "Schedule");
    const lose = (title, reasons) => () => openModal(title, html`<div class="form">${selectField("Reason", "reason", reasons, "", "full")}</div>`, async (f) => { const all = chosen(), ok = all.filter((l) => canMoveStage(l, "Spam")), skipped = all.length - ok.length; await each(ok, (l) => Data.updateLead(l.dbId, { status: "Spam", lostReason: f.reason }), skipped ? `Updated ${ok.length}; ${skipped} booked lead${skipped > 1 ? "s were" : " was"} left as they are` : "Updated"); }, "Confirm");
    page.querySelector("#bLost").onclick = lose("Mark " + chosen().length + " leads as lost", ["Budget mismatch", "Purchased elsewhere", "Not interested", "Not responding", "Other"]);
    page.querySelector("#bSpam").onclick = lose("Mark " + chosen().length + " leads as spam", ["Spam / fake enquiry", "Wrong number", "Duplicate", "Other"]);
  }
  // ---- drag and drop with pointer events: mouse (move a few pixels), touch / pen (press and hold, so the board still scrolls), whole column is the drop area ----
  const dnd = { s: null, endedAt: -1e9 };
  const LONG = 260, MOVE = 6, EDGE = 70;
  const colAt = (x, y) => { const el = document.elementFromPoint(x, y); return el ? el.closest(".kb-col") : null; };
  function dndPlace(s) {
    s.ghost.style.transform = `translate(${s.lastX - s.ox}px, ${s.lastY - s.oy}px) rotate(1.5deg)`;
    const col = colAt(s.lastX, s.lastY); s.col = col;
    page.querySelectorAll(".kb-body.over").forEach((b) => { if (!col || b.parentElement !== col) { b.classList.remove("over"); b.classList.remove("no-drop"); } });
    const lead = byId(s.id), bad = col && lead && (!canMoveStage(lead, col.dataset.col) || !canPost(lead, col.dataset.col));
    if (col) col.querySelector(".kb-body").classList.toggle("no-drop", !!bad);
    if (col) col.querySelector(".kb-body").classList.add("over");
  }
  function dndLoop() {
    const s = dnd.s; if (!s || !s.active) return;
    const kb = page.querySelector(".kb");
    if (kb) { const r = kb.getBoundingClientRect(), speed = 18; if (s.lastX < r.left + EDGE) kb.scrollLeft -= speed; else if (s.lastX > r.right - EDGE) kb.scrollLeft += speed; }
    if (s.lastY < EDGE) window.scrollBy(0, -14); else if (s.lastY > window.innerHeight - EDGE) window.scrollBy(0, 14);
    dndPlace(s); s.raf = requestAnimationFrame(dndLoop);
  }
  function dndBegin(s) {
    clearTimeout(s.timer); s.active = true;
    const r = s.c.getBoundingClientRect(); s.ox = s.x - r.left; s.oy = s.y - r.top;
    const g = s.c.cloneNode(true); g.removeAttribute("data-id"); g.removeAttribute("tabindex"); g.classList.add("kb-ghost"); g.style.width = r.width + "px"; s.ghost = g; document.body.appendChild(g);
    s.c.classList.add("drag"); document.body.classList.add("kb-dragging"); if (navigator.vibrate) { try { navigator.vibrate(12); } catch { /* not allowed */ } }
    dndPlace(s); s.raf = requestAnimationFrame(dndLoop);
  }
  function dndEnd(drop) {
    const s = dnd.s; if (!s) return; dnd.s = null; clearTimeout(s.timer); cancelAnimationFrame(s.raf);
    if (!s.active) return;
    s.ghost && s.ghost.remove(); s.c.classList.remove("drag"); document.body.classList.remove("kb-dragging");
    page.querySelectorAll(".kb-body.over").forEach((b) => b.classList.remove("over"));
    dnd.endedAt = performance.now();                                       // the click that follows a drop must not open the lead
    if (drop && s.col) moveTo(byId(s.id), s.col.dataset.col);
  }
  page.addEventListener("pointerdown", (e) => {
    if (state.select || state.view !== "kanban" || (e.pointerType === "mouse" && e.button !== 0)) return;
    const c = e.target.closest(".kb-card"); if (!c || e.target.closest("a,button,input,select,textarea")) return;
    if (dnd.s) { if (dnd.s.active) return; clearTimeout(dnd.s.timer); dnd.s = null; }      // a second finger never replaces a drag in progress (it would strand the first one)
    const s = dnd.s = { c, id: c.dataset.id, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, type: e.pointerType, pid: e.pointerId, active: false, ghost: null, col: null, timer: 0, raf: 0, ox: 0, oy: 0 };
    if (e.pointerType !== "mouse") s.timer = setTimeout(() => { if (dnd.s === s) dndBegin(s); }, LONG);
  });
  document.addEventListener("pointermove", (e) => {
    const s = dnd.s; if (!s || e.pointerId !== s.pid) return;
    s.lastX = e.clientX; s.lastY = e.clientY;
    if (!s.active) { const d = Math.hypot(e.clientX - s.x, e.clientY - s.y); if (s.type === "mouse") { if (d > MOVE) dndBegin(s); } else if (d > 10) { clearTimeout(s.timer); dnd.s = null; } return; }   // a touch that moves before the hold is just a scroll
    e.preventDefault(); dndPlace(s);
  });
  document.addEventListener("pointerup", (e) => { if (dnd.s && e.pointerId === dnd.s.pid) dndEnd(true); });
  document.addEventListener("pointercancel", (e) => { if (dnd.s && e.pointerId === dnd.s.pid) dndEnd(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && dnd.s && dnd.s.active) dndEnd(false); });
  document.addEventListener("touchmove", (e) => { if (dnd.s && dnd.s.active) e.preventDefault(); }, { passive: false });    // once a card is picked up, the finger moves the card, not the page
  page.addEventListener("contextmenu", (e) => { if (dnd.s && dnd.s.active) e.preventDefault(); });
  draw();
  if (warm) {                                                    // silent update: redraw only when the server's copy really differs
    const s0 = Data.cacheSig();
    Data.fetchLists().then(async () => { if (Data.cacheSig() !== s0 && !document.querySelector(".overlay.open") && !(dnd.s && dnd.s.active) && (await load(Data.cachedLists({ all: false })))) draw(); }).catch(() => { /* keep what is shown */ });
  }
})();
