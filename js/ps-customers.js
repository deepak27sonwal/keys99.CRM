// Booked Customers (Post Sales): every confirmed booking with its post-sales progress (Booking View), or one record per customer with all their bookings (Customer View).
// Everything is computed from the bookings, agreement status, demands, payments and brokerage receipts (see ps-core.js).
(async function () {
  const page = await mountShell("ps-customers");
  if (!page) return;
  const PER = 10, STATUS = ["Active", "Payment Ongoing", "Completed"];
  const url = new URLSearchParams(location.search); let saved = ""; try { saved = localStorage.getItem("k99.pscview") || ""; } catch { /* not saved */ }
  const state = { view: url.get("view") === "customer" || (!url.get("view") && saved === "customer") ? "customer" : "booking", page: 1, q: "", project: "", developer: "", status: "", from: "", to: "", sel: new Set(), open: new Set(), rowOpen: new Set(), dateOpen: false };
  let leads = [], bookings = [], psRaw = {}, M = [];
  const k = (s) => String(s || "").trim().toLowerCase(), shortD = (d) => (d ? d.toLocaleDateString("en-US", { day: "2-digit", month: "short", year: "numeric" }) : "—"), sc = (st) => String(st).toLowerCase().replace(/[^a-z]+/g, "-");

  async function load() {
    try { [leads, bookings, psRaw] = await Promise.all([Data.getLeads(), Data.getBookings(), Data.getPostSales()]); ({ leads, bookings } = Scope.apply({ leads, bookings })); M = psModel(bookings, leads, psRaw); return true; }
    catch (e) { page.innerHTML = '<div class="card empty">Could not load Booked Customers: ' + esc(e.message || e) + "</div>"; return false; }
  }
  const dayOf = (d) => (d ? dayKey(d) : "");
  // bookings after the Project / Developer / Status / search filters (the date filter differs per view)
  function base() {
    return M.filter((m) => (!state.project || m.project === state.project) && (!state.developer || m.developer === state.developer) && (!state.status || psStatus(m) === state.status));
  }
  const matches = (m, q) => [m.name, m.bk, m.project, m.mobile, m.flat, m.lead.email].some((x) => k(x).includes(q));
  function bookingPool() {
    return base().filter((m) => { if (state.q && !matches(m, k(state.q))) return false; const d = dayOf(m.bookedTs && new Date(m.bookedTs)); if (state.from && d < state.from) return false; if (state.to && d > state.to) return false; return true; });
  }
  function customerPool() {
    return psCustomers(base()).filter((c) => { if (state.q) { const q = k(state.q); if (![c.name, c.mobile, c.email].some((x) => k(x).includes(q))) return false; } const d = dayOf(c.created); if (state.from && d < state.from) return false; if (state.to && d > state.to) return false; return true; });
  }
  const uniq = (f) => [...new Set(M.map(f).filter((x) => x && x !== "—"))].sort((a, b) => a.localeCompare(b));

  // ---------- pieces ----------
  const kpi = (label, val, icon, cls) => html`<div class="kpi ps-kpi ${cls}"><i data-lucide="${icon}"></i><div><div class="lbl">${label}</div><div class="val">${val}</div></div></div>`;
  const statusChip = (m) => html`<span class="ps-chip st-${sc(psStatus(m))}">${psStatus(m)}</span>`;
  const progress = (pct) => html`<div class="pc-prog"><div class="ps-bar"><i style="width:${pct}%"></i></div><b>${pct}%</b></div>`;
  const nextCell = (m) => (m.stage === "Completed" ? html`<span class="muted">—</span>` : html`<div class="pc-next"><b>${m.chip}</b>${m.nextDue ? html`<small class="${m.overdue ? "ps-over" : ""}">Due: ${shortD(m.nextDue)}</small>` : raw("")}</div>`);
  function pager(total) {
    const pages = Math.max(1, Math.ceil(total / PER)), cur = Math.min(state.page, pages), from = total ? (cur - 1) * PER + 1 : 0, to = Math.min(total, cur * PER);
    const nums = []; const add = (n) => nums.push(n); if (pages <= 7) for (let i = 1; i <= pages; i++) add(i); else { add(1); if (cur > 3) add("…"); for (let i = Math.max(2, cur - 1); i <= Math.min(pages - 1, cur + 1); i++) add(i); if (cur < pages - 2) add("…"); add(pages); }
    return html`<div class="pc-pager"><span>Showing ${from}–${to} of ${total} ${state.view === "customer" ? "customers" : "bookings"}</span><div class="pc-pages"><button data-pg="${cur - 1}" ${cur <= 1 ? raw("disabled") : raw("")} aria-label="Previous page"><i data-lucide="chevron-left"></i></button>
      ${nums.map((n) => (n === "…" ? html`<span>…</span>` : html`<button data-pg="${n}" class="${n === cur ? "on" : ""}" ${n === cur ? raw('aria-current="page"') : raw("")}>${n}</button>`))}<button data-pg="${cur + 1}" ${cur >= pages ? raw("disabled") : raw("")} aria-label="Next page"><i data-lucide="chevron-right"></i></button></div></div>`;
  }
  function bookingTable(L) {
    const pages = Math.max(1, Math.ceil(L.length / PER)); state.page = Math.min(state.page, pages);
    const rows = L.slice((state.page - 1) * PER, state.page * PER), all = rows.length && rows.every((m) => state.sel.has(m.id));
    return html`<div class="card table-wrap pc-card"><table class="leads-t pl-t ps-t pc-t"><thead><tr><th><input type="checkbox" id="pcAll" ${all ? raw("checked") : raw("")} aria-label="Select all on this page"></th><th>#</th><th>Customer &amp; Contact</th><th>Booking Details</th><th>Post Sales Progress</th><th>Status</th><th>Next Action / Due</th><th>Action</th></tr></thead><tbody>
      ${rows.length ? rows.map((m, i) => html`<tr class="lead-row ${state.rowOpen.has(m.id) ? "open" : ""}" data-bk="${m.id}" tabindex="0" aria-expanded="${state.rowOpen.has(m.id)}"><td data-label="Select"><input type="checkbox" data-sel="${m.id}" ${state.sel.has(m.id) ? raw("checked") : raw("")} aria-label="Select ${m.name}"></td><td data-label="#">${(state.page - 1) * PER + i + 1}</td>
        <td data-label="Customer"><div class="row">${avatar(m.name, 34)}<div class="pc-who"><b>${m.name}</b><small>${m.mobile ? html`<a href="${telHref(m.mobile)}" data-lead="${m.lead.dbId}">${m.mobile}</a>` : raw("")}</small></div></div></td>
        <td data-label="Booking"><div class="ps-proj"><span class="ps-thumb"><i data-lucide="building-2"></i></span><div><b>${m.project}</b><small>${m.bk}${m.flat ? " | " + m.flat : ""}${m.config ? " (" + m.config + ")" : ""}</small><small><b>${psVal(m)}</b></small><small class="pc-meta">${m.developer ? m.developer + " · " : ""}${m.agent || "Unassigned"}</small></div></div></td>
        <td data-label="Progress">${progress(psProgress(m))}<small class="pc-meta">Agreement: ${m.agreement.status}${m.lastPay ? " · Last paid " + psLastPaid(m) : ""}</small></td><td data-label="Status">${statusChip(m)}<span class="pc-chv" aria-hidden="true"><i data-lucide="chevron-down"></i></span></td><td data-label="Next action">${nextCell(m)}</td><td data-label="Action"><a class="btn gold sm" href="ps-pipeline.html?bk=${m.id}">View Post Sales <i data-lucide="arrow-right"></i></a></td></tr>`)
        : html`<tr><td colspan="8"><div class="empty-sm">No bookings match.</div></td></tr>`}</tbody></table>${pager(L.length)}</div>`;
  }
  function customerList(C) {
    const pages = Math.max(1, Math.ceil(C.length / PER)); state.page = Math.min(state.page, pages);
    const rows = C.slice((state.page - 1) * PER, state.page * PER);
    return html`<div class="pc-cust">${rows.length ? rows.map((c) => { const open = state.open.has(c.key);
      return html`<section class="card pc-c ${open ? "open" : ""}" data-ck="${c.key}"><div class="pc-ch" data-hd="${c.key}"><div class="pc-who2">${avatar(c.name, 46)}<div><b>${c.name}</b><small>${c.mobile}</small><small class="pc-em">${c.email}</small><small class="pc-line">${c.bookings} booking${c.bookings > 1 ? "s" : ""} · Paid ${fmtMoney(c.paid)} of ${fmtMoney(c.value)}</small></div></div>
        <div class="pc-stats"><span><i data-lucide="briefcase"></i><small>Total Bookings</small><b>${c.bookings}</b></span><span><i data-lucide="file-check"></i><small>Agreement Signed</small><b>${c.signed}</b></span><span><i data-lucide="indian-rupee"></i><small>Total Demands</small><b>${fmtMoney(c.demanded)}</b></span><span><i data-lucide="wallet"></i><small>Total Paid</small><b>${fmtMoney(c.paid)}</b></span>
          <span class="pc-ring-w"><i class="ps-ring" style="--p:${c.progress}"><em>${c.progress}%</em></i><small>Overall Progress</small></span></div>
        <a class="btn gold" href="customer.html?id=${c.leadId}">View Customer <i data-lucide="arrow-right"></i></a><button type="button" class="icon-btn pc-tg" data-tg="${c.key}" aria-expanded="${open}" aria-label="${open ? "Hide" : "Show"} bookings of ${c.name}"><i data-lucide="${open ? "chevron-up" : "chevron-right"}"></i></button></div>
        ${open ? html`<div class="table-wrap pc-sub"><table class="leads-t pl-t ps-t pc-st"><thead><tr><th>#</th><th>Booking No.</th><th>Project &amp; Unit</th><th>Sale Value</th><th>Agreement</th><th>Payment Progress</th><th>Brokerage</th><th>Status</th><th>Next Action / Due</th></tr></thead><tbody>${c.models.map((m, i) => html`<tr class="lead-row" data-bk="${m.id}"><td data-label="#">${i + 1}</td><td data-label="Booking No."><span class="ps-bk">${m.bk}</span></td>
          <td data-label="Project &amp; Unit"><div class="ps-proj"><span class="ps-thumb"><i data-lucide="building-2"></i></span><div><b>${m.project}</b><small>${m.flat}${m.config ? " (" + m.config + ")" : ""}</small><small class="pc-meta">${m.agent || "Unassigned"}</small></div></div></td><td data-label="Sale Value">${psVal(m)}</td>
          <td data-label="Agreement"><span class="ps-chip st-${psSigned(m.agreement.status) ? "completed" : "agreement-in-progress"}">${psSigned(m.agreement.status) ? "Signed" : m.agreement.status}</span></td><td data-label="Payment Progress">${progress(psProgress(m))}</td>
          <td data-label="Brokerage">${fmtMoney(m.expected - m.received > 0 ? m.expected - m.received : m.received)}<small class="${m.expected - m.received > 0 ? "ps-over" : "muted"}"> (${m.expected - m.received > 0 ? (m.received > 0 ? "Pending" : "Outstanding") : "Received"})</small></td><td data-label="Status">${statusChip(m)}</td><td data-label="Next action">${nextCell(m)}</td></tr>`)}</tbody></table></div>` : raw("")}</section>`; }) : html`<div class="card p empty-sm">No customers match.</div>`}${pager(C.length)}</div>`;
  }
  function side(L) {
    const S = psSummary(L), up = psUpcoming(L).slice(0, 5), dot = { demand: "#3b82f6", agreement: "#f59e0b", brokerage: "#ea8a1f", action: "#a78bfa" };
    return html`<aside class="pc-side"><section class="card p pc-sum"><h3><i data-lucide="bar-chart-3"></i>Post Sales Summary</h3><dl><dt>Total Sale Value</dt><dd>${fmtMoney(S.value)}</dd><dt>Developer Paid</dt><dd>${fmtMoney(S.paid)}</dd><dt>Customer Outstanding</dt><dd>${fmtMoney(S.outstanding)}</dd><dt>Expected Brokerage</dt><dd>${fmtMoney(S.expected)}</dd><dt>Brokerage Received</dt><dd>${fmtMoney(S.received)}</dd><dt>Brokerage Outstanding</dt><dd class="ps-over">${fmtMoney(S.brokerageOut)}</dd></dl></section>
      <section class="card p pc-up"><h3><i data-lucide="calendar-clock"></i>Upcoming Follow-ups (Next 7 Days)</h3>${up.length ? html`<ul>${up.map((u) => html`<li><i style="background:${dot[u.kind]}"></i><span class="d">${shortD(u.date).replace(/, \d{4}$/, "")}</span><a href="ps-pipeline.html?bk=${u.bk}">${u.label} – ${u.name}</a></li>`)}</ul>` : html`<div class="empty-sm">Nothing due in the next 7 days.</div>`}<a class="btn outline pc-all" href="ps-pipeline.html?due=week">View All Follow-ups <i data-lucide="arrow-right"></i></a></section></aside>`;
  }
  function draw() {
    const customer = state.view === "customer", L = customer ? null : bookingPool(), C = customer ? customerPool() : null, models = customer ? C.flatMap((c) => c.models) : L;
    const narrow = matchMedia("(max-width:600px)").matches, sel = (key, label, opts) => html`<select class="select" data-f="${key}" data-search aria-label="${label}"><option value="">${narrow ? label : label + ": All"}</option>${opts.map((o) => html`<option value="${o}" ${o === state[key] ? raw("selected") : raw("")}>${o}</option>`)}</select>`;
    const kb = customer ? [kpi("Total Customers", C.length, "users", "k1"), kpi("Total Bookings", models.length, "layers", "k2"), kpi("Active Customers", C.filter((c) => c.active).length, "user-check", "k3"), kpi("Agreement Signed", models.filter((m) => psSigned(m.agreement.status)).length, "file-check", "k4"), kpi("Payment Ongoing", models.filter((m) => psStatus(m) === "Payment Ongoing").length, "credit-card", "k5"), kpi("Brokerage Pending", models.filter((m) => m.stage === "Brokerage Pending").length, "handshake", "k6")]
      : [kpi("Total Bookings", models.length, "users", "k1"), kpi("Active (Post Sales)", models.filter((m) => m.stage !== "Completed").length, "check-circle-2", "k2"), kpi("Agreement Signed", models.filter((m) => psSigned(m.agreement.status)).length, "file-check", "k3"), kpi("Payment Ongoing", models.filter((m) => psStatus(m) === "Payment Ongoing").length, "credit-card", "k4"), kpi("Brokerage Pending", models.filter((m) => m.stage === "Brokerage Pending").length, "handshake", "k5"), kpi("Due Actions", models.filter((m) => m.overdue).length, "clock", "k6")];
    const keep = document.activeElement && document.activeElement.id === "pcq" ? document.activeElement.selectionStart : null;
    render(page, html`
      ${Scope.isMgr() ? Scope.bar() : raw("")}
      <nav class="pc-crumb" aria-label="Breadcrumb"><a href="index.html"><i data-lucide="home"></i></a><span>Post Sales</span><i data-lucide="chevron-right"></i><b>Booked Customers</b></nav>
      <div class="page-head ps-head"><div class="ps-title"><span class="ps-ic"><i data-lucide="users"></i></span><div><h1>Booked Customers (${customer ? "Customer View" : "Post Sales"})</h1><p class="sub">${customer ? "One record per customer with all their bookings and post-sales progress." : "Manage all confirmed bookings and track their post-sales progress."}</p></div></div>
        <div class="btns"><div class="seg-toggle pc-view" role="group" aria-label="View"><button data-view="booking" class="${!customer ? "on" : ""}" aria-pressed="${!customer}"><i data-lucide="building"></i>Booking View</button><button data-view="customer" class="${customer ? "on" : ""}" aria-pressed="${customer}"><i data-lucide="user"></i>Customer View</button></div>
          <button class="btn gold" id="pcAdd"><i data-lucide="plus"></i>Add Booking (Post Sale)</button></div></div>
      <div class="kpis k6 pc-kpis">${kb}</div>
      <div class="ps-filters pc-filters"><label class="ps-search"><i data-lucide="search"></i><input id="pcq" type="search" placeholder="${customer ? "Search customer by name, phone, email…" : "Search customer or booking no…"}" value="${state.q}" aria-label="Search"></label><div class="ps-frow">${sel("project", "Project", uniq((m) => m.project))}${sel("developer", "Developer", uniq((m) => m.developer))}${sel("status", "Status", STATUS)}
        <div class="pc-date"><label><i data-lucide="calendar"></i><span>${customer ? "Customer Added" : "Booking Date"}</span><input type="date" id="pcFrom" value="${state.from}" aria-label="From date"><em>–</em><input type="date" id="pcTo" value="${state.to}" aria-label="To date"></label></div>
        <button class="btn outline" id="pcExport"><i data-lucide="download"></i>Export${!customer && state.sel.size ? " (" + state.sel.size + ")" : ""}</button></div></div>
      <div class="${customer ? "" : "pc-grid"}"><div>${customer ? customerList(C) : bookingTable(L)}</div>${customer ? raw("") : side(L)}</div>`);
    if (window.Dropdown) Dropdown.upgrade(page); if (window.lucide) lucide.createIcons(); psStickyOffset();
    const q = page.querySelector("#pcq"); if (q && keep != null) { q.focus(); q.setSelectionRange(keep, keep); }
    wire(L, C);
  }
  function wire(L, C) {
    Scope.wire(page);
    page.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => { state.view = b.dataset.view; state.page = 1; try { localStorage.setItem("k99.pscview", state.view); } catch { /* not saved */ } draw(); }));
    page.querySelector("#pcq").oninput = (e) => { state.q = e.target.value; state.page = 1; draw(); };
    page.querySelectorAll("[data-f]").forEach((s) => (s.onchange = () => { state[s.dataset.f] = s.value; state.page = 1; draw(); }));
    page.querySelector("#pcFrom").onchange = (e) => { state.from = e.target.value; state.page = 1; draw(); }; page.querySelector("#pcTo").onchange = (e) => { state.to = e.target.value; state.page = 1; draw(); };
    page.querySelectorAll("[data-pg]").forEach((b) => (b.onclick = () => { state.page = Number(b.dataset.pg); draw(); }));
    page.querySelector("#pcAdd").onclick = () => psAddBooking(leads, bookings, async () => { if (await load()) draw(); });
    page.querySelectorAll("[data-sel]").forEach((c) => (c.onchange = () => { const id = Number(c.dataset.sel); c.checked ? state.sel.add(id) : state.sel.delete(id); draw(); }));
    const all = page.querySelector("#pcAll"); if (all) all.onchange = () => { const ids = L.slice((state.page - 1) * PER, state.page * PER).map((m) => m.id); ids.forEach((id) => (all.checked ? state.sel.add(id) : state.sel.delete(id))); draw(); };
    const phone = () => matchMedia("(max-width:900px)").matches, skip = (e) => e.target.closest("a,button,input,label,select");
    page.querySelectorAll(".pc-t tr[data-bk]").forEach((tr) => { const tog = () => { const id = Number(tr.dataset.bk), on = !state.rowOpen.has(id); on ? state.rowOpen.add(id) : state.rowOpen.delete(id); tr.classList.toggle("open", on); tr.setAttribute("aria-expanded", String(on)); };
      tr.onclick = (e) => { if (phone() && !skip(e)) tog(); }; tr.onkeydown = (e) => { if (phone() && e.target === tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); tog(); } }; });
    page.querySelectorAll(".pc-ch[data-hd]").forEach((h) => (h.onclick = (e) => { if (!phone() || skip(e)) return; const key = h.dataset.hd; state.open.has(key) ? state.open.delete(key) : state.open.add(key); draw(); }));
    page.querySelectorAll("[data-tg]").forEach((b) => (b.onclick = () => { const key = b.dataset.tg; state.open.has(key) ? state.open.delete(key) : state.open.add(key); draw(); }));
    page.querySelector("#pcExport").onclick = () => {
      if (state.view === "customer") return psDownload("booked-customers.csv", [["Customer", "Phone", "Email", "Bookings", "Agreement signed", "Total demands", "Total paid", "Progress %"], ...C.map((c) => [c.name, c.mobile, c.email, c.bookings, c.signed, c.demanded, c.paid, c.progress])]);
      const rows = state.sel.size ? M.filter((m) => state.sel.has(m.id)) : L;     // ticked bookings are exported even if a filter now hides them, so the file always matches the count on the button
      psDownload("booked-customers.csv", [["Booking no", "Customer", "Phone", "Developer", "Executive", "Project", "Flat", "Sale value", "Agreement", "Paid", "Outstanding", "Last payment date", "Progress %", "Status", "Next action", "Due", "Closing manager", "Closing manager mobile"], ...rows.map((m) => [m.bk, m.name, m.mobile, m.developer, m.agent, m.project, m.flat, m.pending ? "" : m.value, m.agreement.status, m.paid, m.pending ? "" : Math.max(0, m.value - m.paid), m.lastPay ? m.lastPay.paid_on : "", psProgress(m), psStatus(m), m.stage === "Completed" ? "" : m.chip, m.nextDue ? dayKey(m.nextDue) : "", m.b.closing_manager_name || "", m.b.closing_manager_mobile || ""])]);
    };
  }
  Data.onRemote(async () => { if (await load()) draw(); });
  if (await load()) draw();
})();
