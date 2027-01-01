// Post Sales Pipeline: every booking from confirmation to agreement, payment demands, payments and brokerage closure.
// The column of a booking is worked out from its data (see ps-core.js); click a card to update the agreement, demands, payments and brokerage.
(async function () {
  const page = await mountShell("ps-pipeline");
  if (!page) return;
  const admin = !window.ME || window.ME.role === "admin", STEP = 5, MODES = ["Cheque", "NEFT / RTGS", "UPI", "Cash", "Loan disbursal", "Other"];
  const DUE = { all: "Due Date: All", overdue: "Overdue", week: "Next 7 days", month: "This month" };
  const RANGE = { all: "Booked: All time", today: "Booked today", yesterday: "Booked yesterday", "7d": "Last 7 days", "30d": "Last 30 days", month: "This month", lastmonth: "Last month" };
  const state = { q: "", cq: {}, project: "", developer: "", exec: "", due: "all", range: RANGE[new URLSearchParams(location.search).get("range")] ? new URLSearchParams(location.search).get("range") : "all", view: "board", shown: {}, sel: null };
  let leads = [], bookings = [], psRaw = {}, M = [];
  const k = (s) => String(s || "").trim().toLowerCase(), shortD = (d) => (d ? d.toLocaleDateString("en-US", { day: "2-digit", month: "short", year: "numeric" }) : "—");
  const ymd = (d) => (d ? dayKey(d) : ""), sc = (st) => String(st).toLowerCase().replace(/[^a-z]+/g, "-");     // "Payment Follow-up" -> "payment-follow-up" (colour class)

  let mand = new Map();     // project name -> is it a mandate project (decides the letter PDFs)
  const mandChip = (m) => (mand.has(k(m.project)) ? (mand.get(k(m.project)) ? html`<span class="mand-chip" title="Demand letter and booking details PDFs are available">Mandate</span>` : html`<span class="mand-chip non" title="No demand letter or booking details PDF for non-mandate projects">Non-mandate</span>`) : raw(""));
  async function load() {
    try { [leads, bookings, psRaw] = await Promise.all([Data.getLeads(), Data.getBookings(), Data.getPostSales()]); ({ leads, bookings } = Scope.apply({ leads, bookings })); M = psModel(bookings, leads, psRaw);
      mand = new Map(); try { (await Data.getProjects()).forEach((p) => mand.set(k(p.name), !!p.is_mandate)); } catch { /* no label rather than a wrong one */ }
      return true; }
    catch (e) { page.innerHTML = '<div class="card empty">Could not load Post Sales: ' + esc(e.message || e) + "</div>"; return false; }
  }
  function pool() {
    const today = psDay(new Date()), week = new Date(+today + 8 * 864e5), end = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    return M.filter((m) => {
      if (state.project && m.project !== state.project) return false; if (state.developer && m.developer !== state.developer) return false; if (state.exec && m.agent !== state.exec) return false;
      if (state.range !== "all" && !inRangeTs(m.bookedTs, state.range)) return false;
      if (state.q) { const q = k(state.q); if (![m.name, m.bk, m.project, m.mobile, m.flat].some((x) => k(x).includes(q))) return false; }
      if (state.due === "overdue") return m.overdue; if (state.due === "week") return m.dates.some((d) => d >= today && d < week); if (state.due === "month") return m.dates.some((d) => d >= today && d < end);
      return true;
    });
  }
  const uniq = (f) => [...new Set(M.map(f).filter((x) => x && x !== "—"))].sort((a, b) => a.localeCompare(b));

  // ---------- pieces ----------
  const kpi = (label, val, sub, icon, cls = "") => html`<div class="kpi ps-kpi ${cls}"><i data-lucide="${icon}"></i><div><div class="val">${val}</div><div class="lbl">${label}</div>${sub ? html`<div class="sub-l">${sub}</div>` : raw("")}</div></div>`;
  function card(m, col) {
    const done = false, bar = m.demanded ? Math.min(100, Math.round((m.paid / m.demanded) * 100)) : 0;
    const lines = html`<div class="ps-ln"><i data-lucide="indian-rupee"></i>Sale Value: <b>${psVal(m)}</b></div>${Number(m.b.booking_amount) ? html`<div class="ps-ln"><i data-lucide="banknote"></i>Booking amount: <b>${psMoney(Number(m.b.booking_amount))}</b></div>` : raw("")}<div class="ps-ln"><i data-lucide="calendar"></i>Booked: ${fmtDayTime(m.bookedTs)}</div><div class="ps-ln"><i data-lucide="calculator"></i>Total value: <b>${m.pending ? "—" : psMoney(m.cost.total)}</b></div><div class="ps-ln"><i data-lucide="file-text"></i>Status: <b>${m.agreement.status}</b></div>${m.pending ? raw("") : html`<div class="ps-chg">${PS_CHARGES.map(([k, , n]) => html`<span class="${m.chg[k] ? "rec" : "pen"}" title="${n}: ${m.chg[k] ? "Received" : "Pending"}">${n} · ${m.chg[k] ? "Received" : "Pending"}</span>`)}</div>`}
      ${m.demanded ? html`<div class="ps-ln"><i data-lucide="wallet"></i>Paid: <b>${psMoney(m.paid)}</b> / ${psMoney(m.demanded)} (${bar}%)</div><div class="ps-bar"><i style="width:${bar}%"></i></div>` : raw("")}${m.expected ? html`<div class="ps-ln"><i data-lucide="hand-coins"></i>Brokerage: <b>${psMoney(m.received)}</b> / ${psMoney(m.expected)}</div>` : raw("")}`;
    const due = done ? html`<div class="ps-due"><i data-lucide="calendar"></i>Closed: ${m.lastPaid ? shortD(psDate(m.lastPaid)) : "—"}</div>` : m.nextDue ? html`<div class="ps-due ${m.overdue ? "over" : ""}"><i data-lucide="calendar"></i>Due: ${shortD(m.nextDue)}</div>` : raw("");
    return html`<div class="kb-card ps-card" ${m.pending ? raw("data-pending") : raw("")} data-bk="${m.id}" tabindex="0" role="button" aria-label="${m.name}, ${m.bk}, ${m.stage}" style="--stage:${PS_STAGE_COLOR[m.stage]}">
      <div class="kb-top">${avatar(m.name, 34)}<div class="kb-nm"><b>${m.name}</b>${m.mobile ? html`<small><a href="${telHref(m.mobile)}" data-lead="${m.lead.dbId}">${m.mobile}</a></small>` : raw("")}</div><span class="ps-bk">${m.bk}</span></div>
      <div class="ps-proj"><span class="ps-thumb"><i data-lucide="building-2"></i></span><div><b>${m.project}</b> ${mandChip(m)}<small>${m.flat ? m.flat : "—"}${m.config ? " (" + m.config + ")" : ""}</small></div></div>
      <div class="ps-meta">${m.developer ? html`<span><i data-lucide="building"></i>${m.developer}</span>` : raw("")}<span class="${m.agent ? "" : "none"}"><i data-lucide="user-check"></i>${m.agent || "Unassigned"}</span>${m.b.closing_manager_name ? html`<span><i data-lucide="briefcase"></i>CM: ${m.b.closing_manager_name}</span>` : raw("")}</div>
      ${lines}${!psSigned(m.agreement.status) && m.agreement.due ? html`<div class="ps-ln"><i data-lucide="file-clock"></i>Agreement due: ${shortD(m.agreement.due)}</div>` : raw("")}${m.lastPay ? html`<div class="ps-ln"><i data-lucide="receipt"></i>Last paid: ${psLastPaid(m)}</div>` : raw("")}<div class="ps-chip st-${sc(m.stage)}">${m.chip}</div>${due}<div class="ps-acts">${m.pending ? raw("") : html`<button type="button" class="ps-hist-btn" data-pshist="${m.id}"><i data-lucide="history"></i>History</button>`}${m.mobile ? html`<a class="ps-hist-btn ps-call-btn" href="${telHref(m.mobile)}" data-lead="${m.lead.dbId}" aria-label="Call ${m.name}"><i data-lucide="phone"></i>Call</a>` : raw("")}</div></div>`;
  }
  function board(L) {
    return html`<div class="kb ps-kb" role="list">${PS_STAGES.map((st) => { const cq = (state.cq[st] || "").toLowerCase(), items = L.filter((m) => m.stage === st && (!cq || [m.name, m.mobile, m.project, m.bk, m.flat, m.agent, m.developer].join(" ").toLowerCase().includes(cq))).sort((a, b) => new Date(b.bookedTs) - new Date(a.bookedTs)), shown = Math.max(STEP, state.shown[st] || STEP), more = items.length - shown;
      return html`<section class="kb-col" data-col="${st}" role="listitem" aria-label="${st}, ${items.length} bookings" style="--stage:${PS_STAGE_COLOR[st]}"><header class="kb-h"><b>${st}</b><span>${items.length}</span></header><label class="kb-q"><i data-lucide="search"></i><input type="search" data-cq="${st}" placeholder="Search ${st}…" value="${state.cq[st] || ""}" aria-label="Search in ${st}"></label>
        <div class="kb-body">${items.length ? items.slice(0, shown).map((m) => card(m, st)) : html`<div class="kb-empty">No bookings here</div>`}${more > 0 ? html`<button class="kb-more" data-more="${st}">Show ${Math.min(STEP, more)} more (${more} left)</button>` : raw("")}</div></section>`; })}</div>`;
  }
  function list(L) {
    const rank = (s) => PS_STAGES.indexOf(s), rows = [...L].sort((a, b) => rank(a.stage) - rank(b.stage));
    return html`<div class="card table-wrap"><table class="leads-t pl-t ps-t"><thead><tr><th>Booking</th><th>Customer</th><th>Project / Flat</th><th>Stage</th><th>Agreement</th><th>Paid</th><th>Brokerage</th><th>Due</th></tr></thead><tbody>
      ${rows.length ? rows.map((m) => html`<tr class="lead-row" data-bk="${m.id}" tabindex="0"><td data-label="Booking"><b>${m.bk}</b></td><td data-label="Customer"><div class="row">${avatar(m.name, 28)}<b>${m.name}</b></div></td>
        <td data-label="Project / Flat">${m.project} ${mandChip(m)}<small class="muted"> ${m.flat}</small></td><td data-label="Stage"><span class="ps-chip st-${sc(m.stage)}">${m.agreement.status}</span></td><td data-label="Agreement">${m.agreement.status}</td>
        <td data-label="Paid">${psMoney(m.paid)} / ${psMoney(m.demanded)}</td><td data-label="Brokerage">${psMoney(m.received)} / ${psMoney(m.expected)}</td><td data-label="Due" class="${m.overdue ? "ps-over" : ""}">${m.nextDue ? shortD(m.nextDue) : "—"}</td></tr>`) : html`<tr><td colspan="8"><div class="empty-sm">No bookings match.</div></td></tr>`}</tbody></table></div>`;
  }
  function draw() {
    const L = pool(), K = psKpis(L), narrow = matchMedia("(max-width:600px)").matches, short = (t) => (narrow ? t.replace(/^All /, "") : t), sel = (key, label, opts) => html`<select class="select" data-f="${key}" data-search aria-label="${label}"><option value="">${short(label)}</option>${opts.map((o) => html`<option value="${o}" ${o === state[key] ? raw("selected") : raw("")}>${o}</option>`)}</select>`;
    const keep = document.activeElement && document.activeElement.id === "psq" ? document.activeElement.selectionStart : null;
    render(page, html`
      ${Scope.isMgr() ? Scope.bar() : raw("")}
      <div class="page-head ps-head"><div class="ps-title"><span class="ps-ic"><i data-lucide="layers"></i></span><div><h1>Post Sales Pipeline</h1><p class="sub">Leads moved to Post Sale, from agreement to payment and closure.</p></div></div>
        <div class="btns"><button class="btn gold" id="psAdd"><i data-lucide="plus"></i>Add Booking (Post Sale)</button></div></div>
      <div class="kpis k7 ps-kpis">${kpi("Total Bookings", K.total, "", "users")}${kpi("Agreements Completed", K.signed, "(" + K.signedPct + "%)", "file-check")}${kpi("Agreement Pending", K.pending, "", "file-clock")}
        ${kpi("Demands Raised", K.demandCount, psMoney(K.demanded), "layers")}${kpi("Payments Received", K.payCount, psMoney(K.paid) + " (" + K.paidPct + "%)", "indian-rupee")}${kpi("Brokerage Expected", psMoney(K.expected), "", "handshake")}${kpi("Brokerage Received", psMoney(K.received), "(" + K.recPct + "%)", "wallet")}</div>
      <div class="ps-filters"><label class="ps-search"><i data-lucide="search"></i><input id="psq" type="search" placeholder="Search customer, booking no, project, phone…" value="${state.q}" aria-label="Search bookings"></label><div class="ps-frow">
        ${sel("project", "All Projects", uniq((m) => m.project))}${sel("developer", "All Developers", uniq((m) => m.developer))}${sel("exec", "All Executives", uniq((m) => m.agent))}
        <select class="select" data-f="range" aria-label="Booking period">${Object.entries(RANGE).map(([v, l]) => html`<option value="${v}" ${v === state.range ? raw("selected") : raw("")}>${l}</option>`)}</select>
        <select class="select" data-f="due" aria-label="Due date">${Object.entries(DUE).map(([v, l]) => html`<option value="${v}" ${v === state.due ? raw("selected") : raw("")}>${l}</option>`)}</select>
        <div class="seg-toggle" role="group" aria-label="View"><button data-view="board" class="${state.view === "board" ? "on" : ""}" aria-pressed="${state.view === "board"}" aria-label="Board view"><i data-lucide="layout-dashboard"></i></button><button data-view="list" class="${state.view === "list" ? "on" : ""}" aria-pressed="${state.view === "list"}" aria-label="List view"><i data-lucide="list"></i></button></div></div></div>
      ${state.view === "board" ? board(L) : list(L)}`);
    if (window.Dropdown) Dropdown.upgrade(page); if (window.lucide) lucide.createIcons(); psStickyOffset();
    const q = page.querySelector("#psq"); if (q && keep != null) { q.focus(); q.setSelectionRange(keep, keep); }
    wire();
  }
  function wire() {
    Scope.wire(page);
    page.querySelectorAll("[data-cq]").forEach((i) => (i.oninput = () => { state.cq[i.dataset.cq] = i.value.trim(); const pos = i.selectionStart, st = i.dataset.cq; draw(); const n = page.querySelector('[data-cq="' + st + '"]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }));
    page.querySelector("#psq").oninput = (e) => { state.q = e.target.value; draw(); };
    page.querySelectorAll("[data-f]").forEach((s) => (s.onchange = () => { state[s.dataset.f] = s.value; state.shown = {}; draw(); }));
    page.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => { state.view = b.dataset.view; draw(); }));
    page.querySelectorAll("[data-more]").forEach((b) => (b.onclick = () => { state.shown[b.dataset.more] = (state.shown[b.dataset.more] || STEP) + STEP; draw(); }));
    page.querySelector("#psAdd").onclick = addBooking;
    page.querySelectorAll("[data-pshist]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const m = M.find((x) => x.id === Number(b.dataset.pshist)); if (m) openPsHistory(m); }));
    page.querySelectorAll("[data-bk]").forEach((c) => { const open = (e) => { if (e.target.closest("a,button")) return; openPanel(Number(c.dataset.bk)); }; c.onclick = open; c.onkeydown = (e) => { if (e.target.closest("a,button")) return; if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(e); } }; });
  }
  const refresh = async () => { const ok = await load(); if (ok) { draw(); if (state.sel != null) renderPanel(); } return ok; };
  Data.onRemote(refresh);

  const addBooking = () => psAddBooking(leads, bookings, refresh);

  // ---------- details panel ----------
  let panel = null;
  function openPanel(id) {
    state.sel = id; if (!panel) { panel = document.createElement("div"); panel.className = "ps-overlay"; panel.innerHTML = '<aside class="ps-panel" role="dialog" aria-modal="true" aria-label="Booking details"></aside>'; document.body.appendChild(panel);
      panel.addEventListener("mousedown", (e) => { if (e.target === panel) closePanel(); }); document.addEventListener("keydown", onKey); }
    renderPanel(); panel.querySelector(".ps-panel").focus();
  }
  const onKey = (e) => { if (e.key === "Escape" && panel && !document.querySelector(".overlay.open")) closePanel(); };
  function closePanel() { state.sel = null; if (panel) { panel.remove(); panel = null; document.removeEventListener("keydown", onKey); } }
  const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { alert("Could not save: " + (e.message || e)); } };
  // Received / Pending toggle for one of the three charges
  const chgBtn = (m, k) => { const col = PS_CHARGES.find((c) => c[0] === k), on = m.chg[k]; return html`<span class="chg-st ${on ? "rec" : "pen"}">${on ? "Received" : "Pending"}</span> <button type="button" class="btn sm" data-chg="${col[1]}">${on ? "Mark pending" : "Mark received"}</button>`; };
  function renderPanel() {
    const m = M.find((x) => x.id === state.sel); if (!panel) return; if (!m) { closePanel(); return; }
    const a = m.agreement, ps = (d) => (d ? ymd(d) : "");
    const aside = panel.querySelector(".ps-panel");
    if (m.pending) {
      aside.innerHTML = html`<div class="psp-h"><div><b>${m.name}</b><small>${m.project}</small></div><button type="button" class="icon-btn" id="pClose" aria-label="Close"><i data-lucide="x"></i></button></div>
        <div class="psp-b"><div class="ban pend"><i data-lucide="alert-triangle"></i><div><b>No booking details yet</b>This lead is in ${m.lead.status} but its booking details (project, flat, agreement value, closing manager) were never saved.</div></div>
        <button type="button" class="btn gold" id="pAddDet"><i data-lucide="plus"></i>Add booking details</button> <a class="btn sm" href="customer.html?id=${m.lead.id}"><i data-lucide="user"></i>Open lead profile</a></div>`.__raw;
      aside.querySelector("#pClose").onclick = closePanel; aside.querySelector("#pAddDet").onclick = () => { closePanel(); openBooking(m.lead, refresh); };
      if (window.lucide) lucide.createIcons(); return;
    }
    aside.innerHTML = html`<div class="psp-h"><div><b>${m.name}</b><small>${m.bk} · ${m.project}${m.flat ? " · " + m.flat : ""} ${mandChip(m)}</small></div><div class="psp-hb"><button type="button" class="btn sm" id="pHist"><i data-lucide="history"></i>History</button><button type="button" class="icon-btn" id="pClose" aria-label="Close"><i data-lucide="x"></i></button></div></div>
      <div class="psp-b"><div class="ps-chip st-${sc(m.stage)}">${m.stage === "Agreement scheduled" && m.agreement.status !== "Agreement schedule" ? "Agreement scheduled" : m.agreement.status}</div>
      <section class="psp-s"><h4>Booking</h4><dl class="psp-kv"><dt>Sale value</dt><dd>${psVal(m)}</dd>${Number(m.b.booking_amount) ? html`<dt>Booking amount</dt><dd>${psMoney(Number(m.b.booking_amount))}</dd>` : !m.demands.length ? html`<dt>Booking amount</dt><dd><button type="button" class="link-btn" id="pAddBk">Add booking amount</button></dd>` : raw("")}<dt>Booked</dt><dd>${fmtDayTime(m.bookedTs)}</dd>${m.config ? html`<dt>Configuration</dt><dd>${m.config}</dd>` : raw("")}${m.b.closing_manager_name || m.b.closing_manager_mobile ? html`<dt>Closing manager</dt><dd>${m.b.closing_manager_name || ""} ${m.b.closing_manager_mobile ? html`<a href="${telHref(m.b.closing_manager_mobile)}">${m.b.closing_manager_mobile}</a>` : raw("")}</dd>` : raw("")}
        <dt>Developer</dt><dd>${m.developer || "—"}</dd><dt>Executive</dt><dd>${m.agent || "Unassigned"}</dd><dt>Agreement</dt><dd>${a.status}${!psSigned(a.status) && a.due ? " · due " + shortD(a.due) : ""}</dd>${m.lastPay ? html`<dt>Last payment</dt><dd>${psLastPaid(m)}</dd>` : raw("")}${m.nextDue && m.stage !== "Closed" ? html`<dt>Next due</dt><dd>${shortD(m.nextDue)}</dd>` : raw("")}<dt>Payment progress</dt><dd><div class="pc-prog"><div class="ps-bar"><i style="width:${psProgress(m)}%"></i></div><b>${psProgress(m)}%</b></div></dd></dl><a class="btn sm" href="customer.html?id=${m.lead.id}"><i data-lucide="user"></i>Open lead profile</a> <button type="button" class="btn sm" id="pEditBk"><i data-lucide="pencil"></i>Edit booking details</button> <button type="button" class="btn sm" id="pBkLetter" hidden><i data-lucide="file-down"></i>Booking details (PDF)</button></section>
      <section class="psp-s"><h4>Total value</h4><dl class="psp-kv"><dt>Agreement value</dt><dd>${psMoney(m.cost.agreement)}</dd><dt>Stamp duty (${m.cost.stampPct}%)</dt><dd>${psMoney(m.cost.stamp)} ${chgBtn(m, "stamp")}</dd><dt>Registration</dt><dd>${psMoney(m.cost.registration)} ${chgBtn(m, "reg")}</dd><dt>GST (${m.cost.gstPct}%)</dt><dd>${psMoney(m.cost.gst)} ${m.gstPartial ? html`<span class="chg-st pen">Partial</span> <small class="muted">collected with demands: ${psMoney(m.demandedGst)}</small>` : chgBtn(m, "gst")}</dd><dt><b>Total value</b></dt><dd><b>${psMoney(m.cost.total)}</b></dd></dl>
        <dl class="psp-kv psp-dues"><dt>Booking amount received</dt><dd>${psMoney(m.booking)}</dd><dt>Charges received</dt><dd>${psMoney(m.chargesPaid)}</dd><dt>Charges pending</dt><dd>${psMoney(m.chargesPending)}</dd><dt>Left to demand</dt><dd>${psMoney(m.toDemand)}</dd><dt>Pending payment (demanded, unpaid)</dt><dd>${psMoney(m.pendingPay)}</dd><dt><b>Total outstanding</b></dt><dd><b>${psMoney(m.outstanding)}</b></dd></dl>
        <form id="pCost" class="psp-f"><label>Stamp duty (%)<input type="number" name="stamp_duty_pct" min="0" max="100" step="0.01" value="${m.cost.stampPct}" required></label><label>Registration (₹)<input type="number" name="registration_value" min="0" step="1" value="${m.cost.regSetting}" required></label><label>GST type<select name="gst_type"><option value="one_time" ${m.gstPartial ? raw("") : raw("selected")}>One time</option><option value="partial" ${m.gstPartial ? raw("selected") : raw("")}>Partial (a GST % on each demand)</option></select></label>
        <p class="full muted" style="font-size:12px;margin:0">GST: ${m.cost.gstPct}% (5% above ₹45 lakh, 1% up to ₹45 lakh) on the agreement value. One time: the full GST is one charge. Partial: enter a GST % on each demand; it is added to that demand.</p><div class="full"><button class="btn gold sm" type="submit">Save charges</button></div></form></section>
      <section class="psp-s"><h4>Agreement</h4><form id="pAgr" class="psp-f"><label>Status<select name="agreement_status">${PS_AGREEMENT.map((s) => html`<option ${s === a.status ? raw("selected") : raw("")}>${s}</option>`)}</select></label>
        <label>Agreement due<input type="date" name="agreement_due" value="${ps(a.due)}"></label>
        <div class="full"><button class="btn gold sm" type="submit">Save agreement</button></div></form></section>
      <section class="psp-s"><h4>Payment demands <button type="button" class="btn sm" id="pAddD"><i data-lucide="plus"></i>Add demand</button></h4>
        ${m.demands.length ? html`<ul class="psp-l">${m.demands.map((d) => html`<li><div><b>${d.title}</b><small>${psMoney(d.amount)}${d.gst ? " + GST " + psMoney(d.gst) + " (" + d.gstPct + "%)" : ""} · due ${d.due ? shortD(d.due) : "—"} · paid ${psMoney(d.paid)}</small></div>
          <span class="ps-chip ${d.balance === 0 ? "st-completed" : d.due && d.due < psDay(new Date()) ? "st-payment-follow-up" : "st-payment-demands"}">${d.balance === 0 ? "Paid" : d.due && d.due < psDay(new Date()) ? "Overdue" : "Open"}</span>
          <span class="psp-act">${d.balance > 0 ? html`<button type="button" class="btn sm" data-pay="${d.id}">Record payment</button>` : raw("")}<button type="button" class="icon-btn" data-sh="${d.id}" aria-label="Share demand with client" title="Share by email / WhatsApp"><i data-lucide="send"></i></button><button type="button" class="icon-btn" data-ed="${d.id}" aria-label="Edit demand"><i data-lucide="pencil"></i></button>${admin ? html`<button type="button" class="icon-btn" data-dd="${d.id}" aria-label="Delete demand"><i data-lucide="trash-2"></i></button>` : raw("")}</span></li>`)}</ul>` : html`<div class="empty-sm">No demands raised yet.</div>`}
        <div class="psp-tot">Demanded <b>${psMoney(m.demanded)}</b> · Paid <b>${psMoney(m.paid)}</b> · Balance <b>${psMoney(Math.max(0, m.demanded - m.paid))}</b></div></section>
      <section class="psp-s"><h4>Payments received</h4>${m.payments.length ? html`<ul class="psp-l">${[...m.payments].sort((x, y) => String(y.paid_on).localeCompare(String(x.paid_on))).map((p) => html`<li><div><b>${psMoney(p.amount)}</b><small>${shortD(psDate(p.paid_on))}${p.mode ? " · " + p.mode : ""}${p.ref_no ? " · " + p.ref_no : ""}</small></div>${admin ? html`<button type="button" class="icon-btn" data-dp="${p.id}" aria-label="Delete payment"><i data-lucide="trash-2"></i></button>` : raw("")}</li>`)}</ul>` : html`<div class="empty-sm">No payments recorded.</div>`}</section>
      <section class="psp-s"><h4>Brokerage <button type="button" class="btn sm" id="pAddR"><i data-lucide="plus"></i>Add receipt</button></h4>
        <div class="psp-tot">Expected <b>${psMoney(m.expected)}</b> · Received <b>${psMoney(m.received)}</b> · Pending <b>${psMoney(Math.max(0, m.expected - m.received))}</b></div>
        ${m.receipts.length ? html`<ul class="psp-l">${[...m.receipts].sort((x, y) => String(y.received_on).localeCompare(String(x.received_on))).map((r) => html`<li><div><b>${psMoney(r.amount)}</b><small>${shortD(psDate(r.received_on))}${r.notes ? " · " + r.notes : ""}</small></div>${admin ? html`<button type="button" class="icon-btn" data-dr="${r.id}" aria-label="Delete receipt"><i data-lucide="trash-2"></i></button>` : raw("")}</li>`)}</ul>` : raw("")}</section></div>`.__raw;
    if (window.lucide) lucide.createIcons(); if (window.Dropdown) Dropdown.upgrade(aside);
    const $ = (s) => aside.querySelector(s);
    $("#pClose").onclick = closePanel;
    $("#pHist").onclick = () => openPsHistory(m);
    { const ab = $("#pAddBk"); if (ab) ab.onclick = () => demandDialog(m, null); }
    $("#pEditBk").onclick = () => openBooking(m.lead, refresh);
    $("#pBkLetter").onclick = guard(() => shareBooking(m));
    Data.getProjects().then((ps) => { const pr = ps.find((p) => k(p.name) === k(m.project)), btn = aside.querySelector("#pBkLetter"); if (btn && pr && pr.is_mandate) btn.hidden = false; }).catch(() => {});     // the Booking details PDF is only for mandate projects
    $("#pAgr").onsubmit = guard(async (e) => {
      e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), was = m.agreement, due = f.agreement_due || "";
      await Data.savePostSales(m.id, { agreement_status: f.agreement_status, agreement_due: due || null });
      const ch = []; if (f.agreement_status !== was.status) ch.push("Status: " + was.status + " → " + f.agreement_status);
      if (due !== ymd(was.due)) ch.push("Agreement due: " + (due || "none"));
      if (ch.length) await logPS(m, f.agreement_status !== was.status ? "Status" : "Agreement", ch.join("; "));
      toast("Agreement saved"); await refresh(); });
    aside.querySelectorAll("[data-chg]").forEach((b) => (b.onclick = guard(async () => {
      const col = b.dataset.chg, def = PS_CHARGES.find((c) => c[1] === col), now = !m.chg[def[0]], next = { ...m.chg, [def[0]]: now }, all = next.stamp && next.reg && (m.gstPartial || next.gst), patch = { [col]: now };
      const move = all && ["Draft pending", "Draft shared"].includes(m.agreement.status), moved = all && m.stage === "Post Sale"; if (move) patch.agreement_status = "Agreement schedule";     // all three in: the agreement is scheduled
      await Data.savePostSales(m.id, patch);
      await logPS(m, def[2] + (now ? " received" : " pending"), def[2] + ": " + (now ? "Received" : "Pending") + (moved ? " · all three received, moved to Agreement scheduled" : ""));
      toast(moved ? "All three received — moved to Agreement scheduled" : def[2] + " marked " + (now ? "received" : "pending")); await refresh(); })));
    $("#pCost").onsubmit = guard(async (e) => {
      e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), pct = Number(f.stamp_duty_pct), reg = Number(f.registration_value);
      if (!(pct >= 0 && pct <= 100)) throw new Error("Stamp duty must be between 0 and 100%."); if (!(reg >= 0)) throw new Error("Registration must be 0 or more.");
      const was = m.cost, gt = f.gst_type === "partial" ? "partial" : "one_time", gtChanged = gt !== (m.gstPartial ? "partial" : "one_time"); await Data.savePostSales(m.id, { stamp_duty_pct: pct, registration_value: reg, ...(gtChanged ? { gst_type: gt } : {}) });
      const ch = []; if (pct !== was.stampPct) ch.push("Stamp duty: " + was.stampPct + "% → " + pct + "%"); if (reg !== was.regSetting) ch.push("Registration: " + psMoney(was.regSetting) + " → " + psMoney(reg)); if (gtChanged) ch.push("GST type: " + (gt === "partial" ? "One time → Partial" : "Partial → One time"));
      if (ch.length) await logPS(m, "Charges", ch.join("; ")); toast("Charges saved"); await refresh(); });
    $("#pAddD").onclick = () => demandDialog(m);
    $("#pAddR").onclick = () => receiptDialog(m);
    aside.querySelectorAll("[data-pay]").forEach((b) => (b.onclick = () => paymentDialog(m, m.demands.find((d) => String(d.id) === b.dataset.pay))));
    aside.querySelectorAll("[data-sh]").forEach((b) => (b.onclick = () => shareDemand(m, m.demands.find((d) => String(d.id) === b.dataset.sh))));
    aside.querySelectorAll("[data-ed]").forEach((b) => (b.onclick = () => demandDialog(m, m.demands.find((d) => String(d.id) === b.dataset.ed))));
    aside.querySelectorAll("[data-dd]").forEach((b) => (b.onclick = guard(async () => { if (!confirm("Delete this demand? Payments linked to it stay on the booking.")) return; { const d = m.demands.find((x) => String(x.id) === b.dataset.dd); await Data.psDelete("payment_demands", Number(b.dataset.dd)); await logPS(m, "Deleted demand", d ? d.title + " · " + psMoney(d.amount) : "A payment demand was deleted"); } await refresh(); })));
    aside.querySelectorAll("[data-dp]").forEach((b) => (b.onclick = guard(async () => { if (!confirm("Delete this payment?")) return; { const p = m.payments.find((x) => String(x.id) === b.dataset.dp); await Data.psDelete("payments", Number(b.dataset.dp)); await logPS(m, "Deleted payment", p ? psMoney(p.amount) + " on " + shortD(psDate(p.paid_on)) : "A payment was deleted"); } await refresh(); })));
    aside.querySelectorAll("[data-dr]").forEach((b) => (b.onclick = guard(async () => { if (!confirm("Delete this brokerage receipt?")) return; { const r = m.receipts.find((x) => String(x.id) === b.dataset.dr); await Data.psDelete("brokerage_receipts", Number(b.dataset.dr)); await logPS(m, "Deleted brokerage receipt", r ? psMoney(r.amount) + " on " + shortD(psDate(r.received_on)) : "A brokerage receipt was deleted"); } await refresh(); })));
  }
  // ---- history of one Post Sale booking: stage moves, status changes (logged on the lead), and the demands / payments / receipts rows ----
  const logPS = async (m, title, description) => { try { await Data.addActivity(m.lead, "Post Sale · " + title, description); } catch { /* the change itself is saved */ } };
  function psHistory(m) {
    const t = [], by = (x) => (x ? "by " + x : "");
    (m.lead.acts || []).forEach((a) => {
      if (!a || !a.at) return;
      if (a.type === "stage" && a.to === "Post Sale") t.push({ type: "stage", title: "Moved to Post Sale", description: a.from ? "From " + a.from : "", ts: a.at, by: by(a.by) });
      else if (String(a.title || "").startsWith("Post Sale")) t.push({ type: "doc", title: a.title, description: a.description || "", ts: a.at, by: by(a.by) });
    });
    if (m.b && (m.b.created_at || m.b.booked_at)) t.push({ type: "deal", title: "Booking recorded", description: (m.project || "") + (m.value ? " · " + psMoney(m.value) : ""), ts: m.b.booked_at || m.b.created_at, by: by(m.b.created_by) });
    m.demands.forEach((d) => d.created_at && t.push({ type: "deal", title: "Payment demand raised", description: d.title + " · " + psMoney(d.amount) + (d.due ? " · due " + shortD(d.due) : ""), ts: d.created_at, by: by(d.created_by) }));
    m.payments.forEach((p) => p.created_at && t.push({ type: "call", title: "Payment recorded", description: psMoney(p.amount) + " on " + shortD(psDate(p.paid_on)) + (p.mode ? " · " + p.mode : "") + (p.ref_no ? " · " + p.ref_no : ""), ts: p.created_at, by: by(p.created_by) }));
    m.receipts.forEach((r) => r.created_at && t.push({ type: "deal", title: "Brokerage received", description: psMoney(r.amount) + " on " + shortD(psDate(r.received_on)) + (r.notes ? " · " + r.notes : ""), ts: r.created_at, by: by(r.created_by) }));
    return t.sort((a, b) => new Date(b.ts) - new Date(a.ts));
  }
  const openPsHistory = (m) => { const items = psHistory(m); showDialog("Post Sale history · " + m.name, items.length ? timelineList(items) : html`<div class="empty-sm">No post-sale activity yet.</div>`, [["Close", null]], true); if (window.lucide) lucide.createIcons(); };
  const money = (v) => { const n = Number(v); if (!(n > 0)) throw new Error("Enter an amount greater than 0."); return n; };
  // Share a payment demand with the client: editable message, then WhatsApp or email (both pre-filled).
  // The client's email: this lead's own, else one already saved on another lead of the same client (same phone, then same name), newest first.
  function clientEmail(m) {
    const ok = (l) => l && /^\S+@\S+\.\S+$/.test(String(l.email || "").trim()), own = String(m.lead.email || "").trim();
    if (own) return { email: own, from: "" };
    const ph = psPhone10(m.mobile), nm = String(m.name || "").trim().toLowerCase(), byDate = [...leads].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const hit = (ph && byDate.find((l) => ok(l) && psPhone10(l.mobile) === ph)) || (nm && byDate.find((l) => ok(l) && String(l.name || "").trim().toLowerCase() === nm));
    return hit ? { email: String(hit.email).trim(), from: hit.id } : { email: "", from: "" };
  }
  // Demand letter (A4 PDF) in the developer's format. jsPDF is loaded on first use; its built-in font has no rupee sign, so amounts read "Rs.".
  const loadJsPdf = () => window.jspdf ? Promise.resolve(window.jspdf) : new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"; sc.onload = () => ok(window.jspdf); sc.onerror = () => no(new Error("Could not load the PDF library")); document.head.appendChild(sc); });
  // File name for a PDF: <Kind>-<Customer>-<Flat>-<Project>[-<Extra>].pdf, symbols and spaces turned into single hyphens.
  const pdfName = (kind, m, extra) => [kind, m.name, m.flat, m.project && m.project !== "—" ? m.project : "", extra].filter(Boolean).join("-").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "") + ".pdf";
  // Letter pieces shared by the demand letter and the booking details: letterhead (logos, project, site address) and the bank block. Each takes the current y and returns the next one.
  function pdfHeader(doc, pr, title, site, y = 40) {
    const L = 48, R = 547;
    const logo = (src, left) => { if (!src) return; try { const ip = doc.getImageProperties(src), sc = Math.min(110 / ip.width, 64 / ip.height), w = ip.width * sc, h = ip.height * sc; doc.addImage(src, ip.fileType || "PNG", left ? L : R - w, y, w, h); } catch { /* a bad logo never blocks the letter */ } };
    logo(pr.logo_left, true); logo(pr.logo_right, false);
    doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.text(title, 297.5, y + 16, { align: "center" }); doc.setFont("helvetica", "normal"); doc.setFontSize(10);
    if (site) { const r = doc.splitTextToSize("Site Address : " + site, 270); doc.text(r, 297.5, y + 30, { align: "center" }); }
    return y + 86;
  }
  // "Powered by keys99.com" at the foot of every page of a PDF (call once, just before saving).
  function pdfFooter(doc) {
    for (let i = 1; i <= doc.getNumberOfPages(); i++) {
      doc.setPage(i); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(120);
      const w = doc.getTextWidth("Powered by keys99.com"), x = (doc.internal.pageSize.getWidth() - w) / 2, y = doc.internal.pageSize.getHeight() - 24, pw = doc.getTextWidth("Powered by ");
      doc.text("Powered by ", x, y); doc.setTextColor(15, 122, 107); doc.textWithLink("keys99.com", x + pw, y, { url: "https://keys99.com" }); doc.setTextColor(0);
    }
  }
  function pdfBank(doc, pr, y) {
    const L = 48, R = 547, W = R - L, bank = [["Name of Beneficiary", pr.bank_beneficiary], ["Name Of Bank", pr.bank_name], ["Beneficiary account", pr.bank_account], ["IFSC Code", pr.bank_ifsc], ["Address Of Bank", pr.bank_branch]].filter(([, v]) => v);
    if (!bank.length) return y;
    const bh = 16, h = bh * (bank.length + 1); doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.rect(L, y, W, h); doc.text("Bank Details for Installment / GST", 297.5, y + 11, { align: "center" }); doc.line(L + 110, y + bh, L + 110, y + h);
    bank.forEach(([lab, val], i) => { const yy = y + bh * (i + 1); doc.line(L, yy, R, yy); doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text(lab, L + 4, yy + 11); doc.setFont("helvetica", "normal"); doc.text(doc.splitTextToSize(String(val), W - 120)[0], L + 116, yy + 11); });
    return y + h + 22;
  }
  async function demandLetter(m, d, x) {
    const { jsPDF } = await loadJsPdf(), doc = new jsPDF({ unit: "pt", format: "a4" }), L = 48, R = 547, W = R - L, pr = x.pr || {}, devName = pr.signatory_company || m.developer || "";
    const rs = (n) => { const v = Math.round((Number(n) || 0) * 100) / 100; return v.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 }); }, dmy = (dt) => new Date(dt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).replace(/ /g, "-");
    const proj = m.project && m.project !== "—" ? m.project : "", site = pr.site_address || "";
    const font = (b, sz) => { doc.setFont("helvetica", b ? "bold" : "normal"); doc.setFontSize(sz || 10); };
    let y = pdfHeader(doc, pr, proj || "Demand Letter", site);
    const para = (t, o = {}) => { font(o.b, o.size || 10); const r = doc.splitTextToSize(t, W); doc.text(r, o.center ? 297.5 : L, y, o.center ? { align: "center" } : undefined); y += r.length * (o.size || 10) * 1.35 + (o.gap == null ? 6 : o.gap); };
    para("Demand Letter", { b: true, center: true, size: 11, gap: 16 });
    font(false, 10); doc.text("Date: ", R - 85, y); font(true, 10); doc.text(dmy(new Date()), R - 55, y); y += 16;
    para("To", { b: true, gap: 2 }); para(String(m.name || "").toUpperCase(), { b: true, gap: 2 }); if (m.lead.location) para(String(m.lead.location).toUpperCase(), { gap: 2 }); if (m.mobile) para("Mob No. " + m.mobile, { gap: 12 });
    const saleDate = m.b && m.b.booking_date ? " sale dated " + dmy(m.b.booking_date) : "", wing = x.wing ? ` in the Building "${/wing/i.test(x.wing) ? x.wing : x.wing + " Wing"}"` : "";
    para(`Subject: Pay Due for Flat No. "${m.flat || "-"}",${saleDate}${wing}${proj ? ` of our Project "${proj}"` : ""}${site ? " situated at " + site : ""}.`, { gap: 10 });
    para("Dear Sir/Madam,", { b: true, gap: 4 });
    const pct = Number(d.stage_pct) || 0;
    para(`We are pleased to inform you that${x.stage ? ` the construction of the above mentioned flat has reached the following stage: "${x.stage}".` : " a payment demand has been raised against the above mentioned flat."}${pct ? ` The payment due from you against the present stage of construction as per work is ${pct.toFixed(2)} % completed.` : ""}`, { gap: 10 });
    // amounts: the agreement value only. Stamp duty, registration and GST are one-time charges, listed below with their status (not added to every demand).
    const agr = Number(m.value) || 0, B = Number(m.booking) || 0, at = m.demands.findIndex((z) => z.id === d.id), upto = (at < 0 ? m.demands : m.demands.slice(0, at + 1)).reduce((t, z) => t + (z.total != null ? z.total : z.amount), 0) || Number(d.amount) || 0, got = x.paidAll;
    const payable = Math.max(0, upto - got), toDemand = Math.max(0, agr - B - m.demandedBase), c = m.cost, ch = m.chg || {}, pendCh = (ch.stamp ? 0 : c.stamp) + (ch.reg ? 0 : c.registration) + (ch.gst || ch.partial ? 0 : c.gst), total = payable + pendCh, st = (on) => (on ? "Received" : "Pending");
    const rows = [...(agr ? [["Total Agreement Value", agr]] : []), ...(B ? [["Less: booking amount paid in advance", B], ["Net agreement value payable", Math.max(0, agr - B)]] : []), ...(m.gstPartial && d.gst ? [[`This demand (${d.title}) - amount`, d.amount], [`GST (${d.gstPct} %) on this demand`, d.gst]] : []), ["Demand raised till date", upto], ["Payment received till date", got], ["Balance payable now", payable], ["Balance still to be demanded", toDemand],
      [`Stamp duty (${c.stampPct} %) - ${st(ch.stamp)}`, c.stamp], [`Registration - ${st(ch.reg)}`, c.registration], [`GST (${c.gstPct} %) - ${ch.partial ? "added to each demand" : st(ch.gst)}`, c.gst], ["Total amount pending (with pending charges)", total]];
    const rh = 15, c1 = R - 150, c2 = R - 118;
    doc.setLineWidth(0.6); doc.setDrawColor(0); doc.rect(L, y, W, rh * (rows.length + 1)); font(true, 10); doc.text("Description", (L + c1) / 2, y + 11, { align: "center" }); doc.text("Amount", (c2 + R) / 2 + 20, y + 11, { align: "center" });
    doc.line(c1, y, c1, y + rh * (rows.length + 1)); doc.line(c2, y + rh, c2, y + rh * (rows.length + 1));
    rows.forEach(([lab, val], i) => { const yy = y + rh * (i + 1); doc.line(L, yy, R, yy); font(true, 10); doc.text(lab, L + 4, yy + 11); font(false, 10); doc.text("Rs.", c1 + 4, yy + 11); doc.text(rs(val), R - 4, yy + 11, { align: "right" }); });
    y += rh * (rows.length + 1) + 18;
    const byDate = d.due ? "on or before " + x.shortD : "within 7 days", terms = String(pr.letter_terms || "").trim();
    para(`You are requested to remit a sum of Rs.${rs(total)}/- (${inWords(total.toFixed(2))}) Against the above mentioned flat ${byDate}.${terms ? " " + terms : ""}`, { gap: 12 });
    y = pdfBank(doc, pr, y);
    if (pr.rera_no) para("RERA Registration No : " + pr.rera_no, { gap: 2 });
    if (devName) { font(false, 10); doc.text("For ", L, y); font(true, 10); doc.text(devName, L + 20, y); y += 40; }
    para("Authorized Signatory", { gap: 0 }); para("(This is a computer generated letter, signature not required.)", { size: 9, gap: 0 });
    pdfFooter(doc); doc.save(pdfName("Demand-Letter", m, d.title));
  }
  // Booking details (mandate projects): a one-page confirmation of the booking in the developer's letterhead, shared like a payment demand.
  async function bookingLetter(m, pr) {
    const { jsPDF } = await loadJsPdf(), doc = new jsPDF({ unit: "pt", format: "a4" }), L = 40, R = 555, W = R - L, X1 = L + 150, X2 = L + 330, X3 = L + 400;
    const rs = (n) => (Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), plain = (n) => { const v = Math.round((Number(n) || 0) * 100) / 100; return v.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 }); }, dmy = (dt) => new Date(dt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).replace(/ /g, "-");
    const font = (b, sz) => { doc.setFont("helvetica", b ? "bold" : "normal"); doc.setFontSize(sz || 10); };
    const b = m.b || {}, c = m.cost, amt = Number(b.booking_amount) || 0, wing = String(b.wing_no || "").trim(), has = (v) => String(v == null ? "" : v).trim() !== "";
    // Helvetica in the PDF cannot encode every character (the rupee sign breaks the whole line), so text is made PDF-safe first.
    let lost = 0;     // characters the PDF font cannot print (e.g. Marathi / Hindi): shown as "?" and the user is told
    const pdfSafe = (t) => String(t == null ? "" : t).replace(/\r\n?/g, "\n").replace(/\u20b9/g, "Rs.").replace(/[\u00a0\u2007\u202f]/g, " ").replace(/[\u201c\u201d\u201e]/g, '"').replace(/[\u2018\u2019]/g, "'").replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...").replace(/[^\n\x20-\x7e\xa1-\xff]/gu, () => { lost++; return "?"; });
    const dfl = m.bookingDefaults || {}, projUp = String(m.project && m.project !== "—" ? m.project : "").toUpperCase(), fill = (t) => pdfSafe(String(t).replace(/\{\s*project\s*name\s*\}/gi, projUp)), note = fill(pr.booking_note || dfl.note || "").trim(), terms = fill(pr.booking_terms || dfl.terms || "").split(/\r?\n/).map((t) => t.trim()).filter(Boolean);
    const y0 = pdfHeader(doc, pr, "", pr.site_address || "", 30) - 6;
    // table rows: t = title (centred, full width) | name | kv (key + value across the right) | amt (key, "Rs", figure) | wide (value across both right columns); g = left group label
    const rows = [{ t: "title", k: "BOOKING FORM" }, { t: "name", g: "NAME", k: String(m.name || "").toUpperCase(), v: dmy(b.booked_at || b.booking_date || new Date()) },
      ...[["Unit No", b.flat_no], ["Unit Type", m.config], ["Wing", wing], ["Floor No", b.floor_no], ["Total Carpet Area", /^\s*\d+(\.\d+)?\s*$/.test(String(b.carpet_area || "")) ? plain(b.carpet_area) + " Sq. ft" : b.carpet_area]].filter(([, v]) => has(v)).map(([k, v], i, a) => ({ t: "kv", g: "UNIT DETAILS", k, v: String(v) })),
      { t: "amt", g: "RATES", k: "Agreement Cost", v: rs(c.agreement) }, { t: "title", k: "CONSIDERATION VALUE" },
      { t: "amt", g: "STATUTORY DUES", k: `Stamp Duty (${c.stampPct} %)`, v: rs(c.stamp) }, { t: "amt", g: "STATUTORY DUES", k: "Registration", v: rs(c.registration) }, { t: "amt", g: "STATUTORY DUES", k: `GST (${c.gstPct} %)`, v: rs(c.gst) },
      { t: "amt", g: "TOTAL", k: "TOTAL AMOUNT", v: rs(c.total), bold: true },
      ...(has(b.parking_type) ? [{ t: "wide", g: "PARKING TYPE", v: String(b.parking_type) }] : []), ...(m.source ? [{ t: "wide", g: "INFO. SOURCE", v: m.source }] : []), { t: "title", k: "CONTACT: " + (m.mobile || "-----------------------") }];
    const SIZES = [[9, 12, 17], [8.5, 11, 15.5], [8, 10, 14.5], [7.5, 9.5, 13.5], [7, 9, 12.5]];     // [terms font, terms line, table row] — stepped down until everything fits one page
    // Note and terms: **bold** words, justified lines, and a hanging indent under numbered terms ("7) ...").
    const richLines = (text, size, maxW, indent) => {
      const toks = []; let bold = false, sp = true;
      String(text).split("**").forEach((seg, i) => { if (i > 0) bold = !bold; seg.split(/(\s+)/).forEach((p) => { if (!p) return; if (/^\s+$/.test(p)) { sp = true; return; } font(bold, size); toks.push({ w: p, b: bold, sp, wd: doc.getTextWidth(p) }); sp = false; }); });
      font(false, size); const space = doc.getTextWidth(" "), lines = []; let cur = { toks: [], x0: 0, w: 0 };
      toks.forEach((t) => { const gap = t.sp && cur.toks.length ? space : 0; if (cur.toks.length && cur.x0 + cur.w + gap + t.wd > maxW) { lines.push(cur); cur = { toks: [], x0: indent, w: 0 }; } const g2 = t.sp && cur.toks.length ? space : 0; cur.toks.push({ ...t, gap: g2 }); cur.w += g2 + t.wd; });
      if (cur.toks.length) lines.push(cur); lines.forEach((l, i) => { l.last = i === lines.length - 1; l.space = space; }); return lines;
    };
    const hang = (t, size) => { const mt = /^\s*(\d+[.)])\s+/.exec(t); if (!mt) return 0; font(false, size); return doc.getTextWidth(mt[1] + " "); };
    const drawRich = (lines, x, y, size, lh, maxW, justify) => lines.forEach((l, i) => { const gaps = l.toks.filter((t) => t.gap).length, extra = justify && !l.last && gaps ? Math.max(0, maxW - l.x0 - l.w) / gaps : 0; let cx = x + l.x0; l.toks.forEach((t) => { cx += t.gap ? t.gap + extra : 0; font(t.b, size); doc.text(t.w, cx, y + i * lh); cx += t.wd; }); });
    const noteParas = note ? note.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).map((x, i) => (i ? x : "**NOTE :** " + x)) : [];
    const measure = ([f, lh, rh]) => { const nl = noteParas.reduce((t, x) => t + richLines(x, f, W - 10, 0).length, 0), tl = terms.reduce((t, x) => t + richLines(x, f, W - 10, hang(x, f)).length, 0); return rows.length * rh + (note || terms.length ? 10 + nl * lh + (note ? 6 : 0) + tl * lh + terms.length * 2 + 6 : 0) + 22 + 86; };
    const sz = SIZES.find((z) => y0 + measure(z) <= 800) || SIZES[SIZES.length - 1], [tf, lh, rh] = sz;
    doc.setLineWidth(0.6); doc.setDrawColor(0); let y = y0;
    const hl = (yy, x0) => doc.line(x0, yy, R, yy), vl = (x, a, z) => doc.line(x, a, x, z);
    rows.forEach((r, i) => {
      const prev = rows[i - 1], same = prev && r.g && prev.g === r.g, yy = y + rh * i;
      hl(yy, same ? X1 : r.t === "title" && r.inset ? X1 : L);
      font(r.t === "title" || r.t === "name" || r.t === "kv" || r.t === "amt" || r.t === "wide" ? true : false, 9.5);
      if (r.t === "title") { if (r.inset) vl(X1, yy, yy + rh); doc.text(r.k, r.inset ? (X1 + R) / 2 : 297.5, yy + rh * 0.68, { align: "center" }); return; }
      vl(X1, yy, yy + rh); if (r.t !== "wide") vl(X2, yy, yy + rh); if (r.t === "name" || r.t === "amt") vl(X3, yy, yy + rh);
      if (r.t === "wide") { doc.text(String(r.v), X1 + 6, yy + rh * 0.68); }
      else if (r.t === "name") { doc.text(r.k, X1 + 6, yy + rh * 0.68); doc.text("Date", (X2 + X3) / 2, yy + rh * 0.68, { align: "center" }); doc.text(r.v, (X3 + R) / 2, yy + rh * 0.68, { align: "center" }); }
      else if (r.t === "kv") { doc.text(r.k, X1 + 6, yy + rh * 0.68); font(false, 9.5); doc.text(r.v, X2 + 6, yy + rh * 0.68); }
      else { doc.text(r.k, X1 + 6, yy + rh * 0.68); doc.text("Rs", (X2 + X3) / 2, yy + rh * 0.68, { align: "center" }); font(!!r.bold, 9.5); doc.text(r.v, R - 6, yy + rh * 0.68, { align: "right" }); }
    });
    // group labels, centred over their rows
    const groups = []; rows.forEach((r, i) => { if (!r.g) return; const g = groups[groups.length - 1]; if (g && g.g === r.g && g.end === i - 1) g.end = i; else groups.push({ g: r.g, start: i, end: i }); });
    font(true, 9.5); groups.forEach((g) => doc.text(g.g, (L + X1) / 2, y + rh * ((g.start + g.end + 1) / 2) + 3, { align: "center" }));
    y += rh * rows.length; hl(y, L);
    if (note || terms.length) {     // the note and numbered terms sit inside the same box
      const top = y; y += 12;
      if (note) { noteParas.forEach((x) => { const r = richLines(x, tf, W - 10, 0); drawRich(r, L + 5, y, tf, lh, W - 10, true); y += r.length * lh; }); y += 6; }
      terms.forEach((t) => { const r = richLines(t, tf, W - 10, hang(t, tf)); drawRich(r, L + 5, y, tf, lh, W - 10, true); y += r.length * lh + 2; });
      y += 6; vl(L, top, y); vl(R, top, y);
    } else { vl(L, y, y); }
    hl(y, L); vl(L, y, y + 16); vl(R, y, y + 16); font(false, 8.5); doc.text("* This is a computer-generated document. Signature is not required.", L + 4, y + 11); y += 16; hl(y, L);
    vl(L, y0, y); vl(R, y0, y);
    y += 34; font(true, 10); doc.text("Allottee(s)", L + 70, y); doc.text("Sales Executive", R - 150, y);
    if (pr.rera_no) { font(false, 8.5); doc.text("RERA Registration No : " + pr.rera_no, 297.5, y + 26, { align: "center" }); }
    pdfFooter(doc); doc.save(pdfName("Booking-Details", m)); if (lost) toast("Note: " + lost + " character(s) in the booking note or terms (non-English text or emoji) cannot be printed in the PDF and show as ?. Use English / numbers in the note and terms.");
  }
  async function withDefaults(m) {
    let out = { ...m, source: m.lead && m.lead.source ? m.lead.source : "" };
    try { out.bookingDefaults = await Data.getBookingDefaults(); } catch { /* the project's own terms (if any) are used */ }
    try { if (m.lead && m.lead.partnerId) { const cp = (await Data.partnersCached()).find((x) => String(x.id) === String(m.lead.partnerId)); if (cp) out.source = (out.source ? out.source + " " : "") + (cp.company || cp.name || ""); } } catch { /* source stays as the lead's */ }
    return out;
  }
  async function shareBooking(m) {
    let pr = null; try { pr = (await Data.getProjects()).find((p) => k(p.name) === k(m.project)) || null; } catch { /* no letterhead */ }
    if (!pr || !pr.is_mandate) { toast("Booking details are available for mandate projects only"); return; }
    const first = String(m.name || "").trim().split(/\s+/)[0] || "there", flat = m.flat ? " " + m.flat : "", found = clientEmail(m), hasWa = waHref(m.mobile) !== "#", amt = Number(m.b.booking_amount) || 0;
    const subject = `Booking details – ${m.project}${flat}`, text = `Dear ${first},\n\nThank you for booking${m.project && m.project !== "—" ? " in " + m.project : ""}. Your booking ${m.bk}${m.flat ? " for flat " + m.flat : ""} is confirmed.\n\nAgreement value: ${psMoney(m.cost.agreement)}\nTotal value (with stamp duty, registration and GST): ${psMoney(m.cost.total)}\n\nThe booking details are in the attached PDF.\n\nRegards,\n${m.agent || (window.ME && window.ME.name) || "Keys99 team"}`;
    const dlg = showDialog("Share booking details with " + m.name, html`<div class="form"><label class="full">Message<textarea id="shMsg" rows="9" maxlength="2000">${text}</textarea></label>
      <label class="full">To (email)<input id="shTo" type="email" value="${found.email}" placeholder="client@example.com"></label>
      <small class="full muted">${hasWa ? "WhatsApp: " + m.mobile : "No mobile number on this booking."} · The PDF downloads; attach it from your downloads when sending by email or WhatsApp.</small></div>`,
      [["Close", null], ["Send email", async () => { const t = dlg.el.querySelector("#shMsg").value.trim(), to = dlg.el.querySelector("#shTo").value.trim(); if (!t) throw new Error("Write a message first"); if (!/^\S+@\S+\.\S+$/.test(to)) throw new Error("Enter the client's email address"); await bookingLetter(await withDefaults(m), pr); await logPS(m, "Booking details shared", "Booking details PDF shared by email").catch(() => {}); location.href = `mailto:${encodeURIComponent(to).replace(/%40/g, "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(t)}`; }],
        ["Download PDF", async () => { await bookingLetter(await withDefaults(m), pr); await logPS(m, "Booking details downloaded", "Booking details PDF downloaded").catch(() => {}); }],
        ["Send on WhatsApp", async (close) => { const t = dlg.el.querySelector("#shMsg").value.trim(); if (!t) throw new Error("Write a message first"); if (!hasWa) throw new Error("This booking has no mobile number"); await bookingLetter(await withDefaults(m), pr); await logPS(m, "Booking details shared", "Booking details PDF shared on WhatsApp").catch(() => {}); window.open(waHref(m.mobile) + "?text=" + encodeURIComponent(t), "_blank", "noopener"); close(); }, "gold"]], true);
  }
  async function shareDemand(m, d) {
    let team = [], pr = null; try { team = await Data.getTeamCached(); } catch { /* the message just omits the number */ } try { pr = (await Data.getProjects()).find((p) => k(p.name) === k(m.project)) || null; } catch { /* the letter then has no letterhead */ }
    const inr = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN"), first = String(m.name || "").trim().split(/\s+/)[0] || "there", mgr = String(m.agent || m.lead.agent || "").trim(), mem = team.find((t) => mgr && k(t.name) === k(mgr)) || team.find((t) => m.lead.agentEmail && k(t.email) === k(m.lead.agentEmail)), me = mgr || (mem && mem.name) || (window.ME && window.ME.name) || "Keys99 team", ph = (mem && mem.phone) || "", bal = Math.max(0, (d.balance != null ? d.balance : d.amount - (d.paid || 0)));
    const b = m.b || {}, cfg = String(b.configuration || "").split(" · ").map((x) => x.trim()).filter(Boolean).join(" · "), wing = String(b.wing_no || "").trim(), flatNo = String(b.flat_no || "").trim();
    const subject = `Payment demand – ${d.title} – ${m.project || "your booking"}${m.flat ? " " + m.flat : ""}`;
    const text = `Dear ${first},\n\nThis is to inform you that a payment demand has been raised for your booking ${m.bk}${m.project && m.project !== "—" ? " at " + m.project : ""}.\n\nBooking details:${cfg ? "\nConfiguration: " + cfg : ""}${wing ? "\nWing: " + wing : ""}${flatNo ? "\nFlat no: " + flatNo : ""}\n\nDemand: ${d.title}\nAmount: ${inr(d.amount)}${d.gst ? "\nGST (" + d.gstPct + "%): " + inr(d.gst) + "\nTotal due: " + inr(d.total) : ""}${d.paid ? "\nPaid so far: " + inr(d.paid) + "\nBalance due: " + inr(bal) : ""}\nDue date: ${d.due ? shortD(d.due) : "as discussed"}\n\nKindly arrange the payment on or before the due date and share the payment confirmation with us.\n\nThank you,${m.project && m.project !== "—" ? "\n" + m.project : ""}\n${me}${ph ? "\nContact: " + ph : ""}`;
    const mand = !!(pr && pr.is_mandate), lx = { first, me, ph, bal, cfg, wing, flatNo, shortD: d.due ? shortD(d.due) : "", pr, stage: d.stage_name || "", paidAll: m.paid || 0 }, found = clientEmail(m), hasWa = waHref(m.mobile) !== "#";
    const dlg = showDialog("Share demand with " + m.name, html`<div class="form"><label class="full">Message<textarea id="shMsg" rows="11" maxlength="2000">${text}</textarea></label>
      <label class="full">To (email)<input id="shTo" type="email" value="${found.email}" placeholder="client@example.com"></label>
      <small class="full muted">${hasWa ? "WhatsApp: " + m.mobile : "No mobile number on this booking."} · ${found.from ? "Email taken from lead " + found.from + "." : found.email ? "Email from the lead." : "No email on file — type one to send by email."}${mand ? " The mail opens with a letter PDF downloaded — attach it from your downloads." : " Non-mandate project: the demand letter PDF is available for mandate projects only."}</small></div>`,
      [["Close", null], ["Send email", async () => { const t = dlg.el.querySelector("#shMsg").value.trim(); const to = dlg.el.querySelector("#shTo").value.trim(); if (!t) throw new Error("Write a message first"); if (!/^\S+@\S+\.\S+$/.test(to)) throw new Error("Enter the client's email address"); let pdf = mand; if (mand) try { await demandLetter(m, d, lx); } catch (e) { pdf = false; toast("Could not create the PDF: " + (e.message || e)); } await logPS(m, "Demand shared", `${d.title} (${inr(d.amount)}) shared by email${pdf ? " with the letter PDF" : ""}`).catch(() => {}); location.href = `mailto:${encodeURIComponent(to).replace(/%40/g, "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(t + (pdf ? "\n\nPlease find the demand letter attached." : ""))}`; }], ...(mand ? [["Download letter (PDF)", async () => { await demandLetter(m, d, lx); }]] : []), ["Send on WhatsApp", async (close) => { const t = dlg.el.querySelector("#shMsg").value.trim(); if (!t) throw new Error("Write a message first"); if (!hasWa) throw new Error("This booking has no mobile number"); await logPS(m, "Demand shared", `${d.title} (${inr(d.amount)}) shared on WhatsApp`).catch(() => {}); window.open(waHref(m.mobile) + "?text=" + encodeURIComponent(t), "_blank", "noopener"); close(); }, "gold"]], true);
  }
  // Demands keep a running (cumulative) % so the letter can say how much of the agreement value is due so far; the form asks for this demand's own %.
  // Running % reached before this demand: a demand with a saved % sets it; one saved without a %, adds its amount's share of the agreement value.
  // `due` ("YYYY-MM-DD" typed in the form) puts the demand where its date sorts among the others (no date sorts last, like the list); without it the demand keeps its current place.
  function prevCum(m, d, due) {
    const at = due === undefined ? null : due ? psDate(due) : "last", before = (x) => (at === null ? true : at === "last" ? true : !!x.due && x.due <= at);
    const earlier = at === null ? (d ? m.demands.slice(0, Math.max(0, m.demands.findIndex((x) => x.id === d.id))) : m.demands) : m.demands.filter((x) => (!d || x.id !== d.id) && before(x));
    return Math.round(earlier.reduce((cum, x) => (x.stage_pct != null && x.stage_pct !== "" ? Math.max(cum, Number(x.stage_pct)) : cum + (m.value > 0 ? (x.amount / m.value) * 100 : 0)), 0) * 100) / 100;
  }
  // After a save: every demand's running % is rebuilt from the demands' own shares, in list order (due date, then id; no date last), with the saved demand's new share and date in place. A backdated or edited demand therefore also moves the running % of the ones after it.
  function rebuildCum(m, d, due, amount, pct) {
    let c = 0; const share = (x) => (m.value > 0 ? (x / m.value) * 100 : 0);
    const items = m.demands.map((x) => { const tagged = x.stage_pct != null && x.stage_pct !== "", cx = tagged ? Number(x.stage_pct) : c + share(x.amount), own = Math.max(0, cx - c); c = Math.max(c, cx); return { id: x.id, due: x.due, share: own, tagged, old: x.stage_pct }; }).filter((x) => !d || x.id !== d.id);
    items.push({ id: d ? d.id : Infinity, due: due ? psDate(due) : null, share: pct || share(amount), mine: true });
    items.sort((a, b) => (a.due ? +a.due : 9e15) - (b.due ? +b.due : 9e15) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    let cum = 0; items.forEach((x) => { cum += x.share; x.cum = Math.round(cum * 100) / 100; });
    const mine = items.find((x) => x.mine);
    return { mine: mine.cum, total: items.length ? items[items.length - 1].cum : 0, updates: items.filter((x) => !x.mine && x.tagged && Math.abs(x.cum - Number(x.old)) > 0.005).map((x) => ({ id: x.id, stage_pct: x.cum })) };
  }
  function demandDialog(m, d) {
    const isFirst = d ? !!m.demands.length && m.demands[0].id === d.id : !m.demands.length, others = m.demands.filter((x) => !d || x.id !== d.id).reduce((t, x) => t + x.amount, 0), num = (v) => { const n = Number(String(v == null ? "" : v).replace(/,/g, "")); return Number.isFinite(n) && n > 0 ? n : 0; };
    let bk = m.booking;     // the booking amount in force while this dialog is open (Demand 1 can change it)
    const getLeft = () => Math.max(0, Math.round((m.value - bk - others) * 100) / 100), left0 = getLeft();
    const prev = prevCum(m, d), left = left0, own0 = d && d.stage_pct != null ? Math.max(0, Math.round((Number(d.stage_pct) - prev) * 100) / 100) : "";
    openModal(d ? "Edit demand" : "Add payment demand", html`<div class="form">${field("Demand *", "title", d ? d.title : "Demand " + (m.demands.length + 1), "text", "required", "full")}${isFirst ? moneyField("Booking amount already paid (₹)", "booking_amount", m.booking || "", { min: 0, step: 1, cls: "full" }) : raw("")}${isFirst ? html`<small class="full muted" style="margin-top:-6px">Paid in advance. It is deducted from the agreement value and counted as already paid.</small>` : raw("")}${moneyField("Amount (₹) *", "amount", d ? d.amount : "", { min: 1, required: true })}<small class="full muted" style="margin-top:-6px">GST on the agreement value (${m.cost.gstPct}%): <b>${psMoney(m.cost.gst)}</b>${m.gstPartial ? " · Partial: it is added to each demand as a %" : " · One time"}</small>${m.gstPartial ? html`<label>GST % on this demand<input name="gst_pct" type="number" min="0" max="100" step="0.01" value="${d ? d.gstPct : m.cost.gstPct}" required></label><small class="muted">GST on this demand: <b id="dmGst">₹ 0</b> · Total due: <b id="dmDue">₹ 0</b></small>` : raw("")}${field("Due date", "due_date", d && d.due ? ymd(d.due) : "", "date")}${field("Construction stage (on the letter)", "stage_name", d && d.stage_name || "", "text", "", "full")}<label>% of agreement value (this demand)<input name="stage_pct" type="number" min="0.01" max="${Math.max(0.01, Math.round((100 - prev) * 100) / 100)}" step="0.01" value="${own0}" placeholder="e.g. 10"></label><small class="muted">Enter the % to fill the amount from the agreement value. Earlier demands add up to ${Math.round(prev * 100) / 100}%. Left to demand: <b id="dmLeft">${psMoney(left)}</b>.</small>${field("Notes", "notes", d && d.notes || "", "text", "", "full")}</div>`,
      async (f) => { if (isFirst) { const nb = num(f.booking_amount); if (nb > m.value) throw new Error("The booking amount cannot be more than the agreement value."); bk = nb; } const left = getLeft(), pct0 = f.stage_pct ? Number(f.stage_pct) : 0, rb = rebuildCum(m, d, f.due_date || "", money(f.amount), pct0), pv = Math.round((rb.total - (pct0 || 0)) * 100) / 100; if (money(f.amount) > left + 0.005) throw new Error("This demand is more than what is left to demand (" + psMoney(left) + " = agreement value less the booking amount and the other demands)."); if (rb.total > 100.0001) throw new Error(f.stage_pct ? "Earlier demands already cover " + pv + "%, so this demand can be at most " + Math.round((100 - pv) * 100) / 100 + "%." : "Saving this demand would take the running % of the demands above 100%. Fill in the % for this demand, or fix the % of the other demands first."); if (isFirst && bk !== m.booking) await Data.psUpdate("bookings", m.id, { booking_amount: bk || null }); const row = { title: f.title, amount: money(f.amount), ...(m.gstPartial ? { gst_pct: Math.min(100, Math.max(0, Number(f.gst_pct) || 0)) } : {}), due_date: f.due_date || null, stage_name: f.stage_name || null, stage_pct: f.stage_pct ? rb.mine : null, notes: f.notes || null }; if (d) await Data.psUpdate("payment_demands", d.id, row); else await Data.psInsert("payment_demands", { booking_id: m.id, ...row }); for (const u of rb.updates) await Data.psUpdate("payment_demands", u.id, { stage_pct: u.stage_pct }); toast("Demand saved"); await refresh(); if (!d) { const nm = M.find((x) => x.id === m.id), nd = nm && nm.demands.find((x) => x.title === row.title && Number(x.amount) === Number(row.amount) && (x.due ? ymd(x.due) : null) === row.due_date); if (nd) shareDemand(nm, nd); } });
    const mo = document.querySelector(".overlay.open .modal"), pc = mo && mo.querySelector('[name="stage_pct"]'), am = mo && mo.querySelector('[name="amount"]');
    { const gp = mo && mo.querySelector('[name="gst_pct"]'), gv = mo && mo.querySelector("#dmGst"), du = mo && mo.querySelector("#dmDue");
      const upd = () => { if (!gp || !am) return; const a = num(am.value), g = Math.round(a * (Number(gp.value) || 0)) / 100; gv.textContent = psMoney(g); du.textContent = psMoney(a + g); };
      if (gp && am) { gp.addEventListener("input", upd); am.addEventListener("input", upd); upd(); } }
    const bm = mo && mo.querySelector('[name="booking_amount"]'), lf = mo && mo.querySelector("#dmLeft");
    if (bm) bm.addEventListener("input", () => { bk = Math.min(m.value, num(bm.value)); if (lf) lf.textContent = psMoney(getLeft()); });
    if (pc && am) pc.addEventListener("input", () => { const p = Number(pc.value); if (!(p > 0) || !m.value) return; const amt = Math.min(getLeft(), Math.round(m.value * p) / 100); am.value = amt ? String(amt) : ""; am.dispatchEvent(new Event("input", { bubbles: true })); });
  }
  function paymentDialog(m, d) {
    openModal("Record payment", html`<div class="form">${moneyField("Amount (₹) *", "amount", d ? d.balance : "", { min: 1, required: true })}${field("Paid on *", "paid_on", dayKey(new Date()), "date", "required")}${selectField("Mode", "mode", MODES, "NEFT / RTGS")}${field("Reference / cheque no", "ref_no", "")}</div>`,
      async (f) => { await Data.psInsert("payments", { booking_id: m.id, demand_id: d ? d.id : null, amount: money(f.amount), paid_on: f.paid_on, mode: f.mode || null, ref_no: f.ref_no || null }); toast("Payment recorded"); await refresh(); });
  }
  function receiptDialog(m) {
    openModal("Add brokerage receipt", html`<div class="form">${moneyField("Amount (₹) *", "amount", Math.max(0, m.expected - m.received) || "", { min: 1, required: true })}${field("Received on *", "received_on", dayKey(new Date()), "date", "required")}${field("Notes", "notes", "", "text", "", "full")}</div>`,
      async (f) => { await Data.psInsert("brokerage_receipts", { booking_id: m.id, amount: money(f.amount), received_on: f.received_on, notes: f.notes || null }); toast("Receipt added"); await refresh(); });
  }

  if (!(await load())) return;
  { const q = new URLSearchParams(location.search); if (DUE[q.get("due")]) state.due = q.get("due"); draw(); const bk = Number(q.get("bk")); if (bk && M.some((m) => m.id === bk)) openPanel(bk); }     // ?bk= opens that booking's panel, ?due= presets the due filter
})();
