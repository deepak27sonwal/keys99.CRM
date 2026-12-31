// Bookings & Deals (Sales): every booking with its deal value, commission rate and commission, and a way to create a new booking.
// Same data as Booked Customers (Post Sales) but from the sales side: who booked what, for how much, and what commission is due or received.
(async function () {
  const page = await mountShell("bookings");
  if (!page) return;
  const PER = 10;
  const RANGES = { all: "All time", today: "Today", yesterday: "Yesterday", "7d": "Last 7 days", "30d": "Last 30 days", month: "This month", lastmonth: "Last month", "90d": "Last 3 months" };
  const state = { q: "", project: "", developer: "", comm: "", range: "all", page: 1, sort: "date" };
  let leads = [], bookings = [];
  async function load() {
    try { [leads, bookings] = await Promise.all([Data.getLeads(), Data.getBookings()]); ({ leads, bookings } = Scope.apply({ leads, bookings })); }
    catch (e) { page.innerHTML = '<div class="card empty">Could not load bookings: ' + esc(e.message) + "</div>"; return false; }
    return true;
  }
  if (!(await load())) return;
  const num = (x) => Number(x) || 0, k = (s) => String(s || "").trim().toLowerCase();
  const day = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-US", { day: "2-digit", month: "short", year: "numeric" }) : "—");
  const rows = () => {
    const by = new Map(leads.map((l) => [l.dbId, l]));
    return bookings.map((b) => ({ b, l: by.get(b.enquiry_id) || {} })).filter(({ b, l }) =>
      inRangeTs(b.booking_date + "T00:00:00", state.range) && (!state.project || b.project === state.project) && (!state.developer || b.developer === state.developer) && (!state.comm || b.commission_status === state.comm) &&
      (!state.q || [l.name, l.mobile, b.project, b.developer, b.flat_no, b.wing_no, l.agent, l.id].some((x) => k(x).includes(k(state.q)))))
      .sort((a, c) => (state.sort === "value" ? num(c.b.booking_value) - num(a.b.booking_value) : state.sort === "comm" ? num(c.b.commission_amount) - num(a.b.commission_amount) : String(c.b.booking_date).localeCompare(String(a.b.booking_date))));
  };
  const uniq = (key) => [...new Set(bookings.map((b) => b[key]).filter(Boolean))].sort();
  const sel = (id, label, list, cur) => html`<select class="select" id="${id}" aria-label="${label}"><option value="">${label}: All</option>${list.map((x) => html`<option ${x === cur ? raw("selected") : raw("")}>${x}</option>`)}</select>`;

  function draw() {
    const all = rows(), pages = Math.max(1, Math.ceil(all.length / PER)); state.page = Math.min(state.page, pages);
    const slice = all.slice((state.page - 1) * PER, state.page * PER);
    const value = all.reduce((t, r) => t + num(r.b.booking_value), 0), comm = all.reduce((t, r) => t + num(r.b.commission_amount), 0), got = all.filter((r) => r.b.commission_status === "Received").reduce((t, r) => t + num(r.b.commission_amount), 0);
    const kpi = (label, val, icon) => html`<div class="kpi"><i data-lucide="${icon}"></i><div><div class="lbl">${label}</div><div class="val">${val}</div></div></div>`;
    const tableRows = slice.map(({ b, l }) => html`<tr>
      <td data-label="Customer"><div class="row">${avatar(l.name || "?", 32)}<div><b>${l.name || "Unknown"}</b><div class="muted sm">${l.mobile || ""}</div></div></div></td>
      <td data-label="Project"><b>${b.project || "—"}</b><div class="muted sm">${b.developer || ""}</div></td>
      <td data-label="Unit">${(b.wing_no ? b.wing_no + "-" : "") + (b.flat_no || "—")}<div class="muted sm">${String(b.configuration || "").replace(" · ", ", ")}</div></td>
      <td data-label="Deal value" class="num">${fmtMoney(num(b.booking_value))}${num(b.booking_amount) ? html`<div class="muted sm">Booking ${fmtMoney(num(b.booking_amount))}</div>` : raw("")}</td>
      <td data-label="Commission rate" class="num">${num(b.agreement_rate)}%</td>
      <td data-label="Commission" class="num">${fmtMoney(num(b.commission_amount))}<div><span class="badge ${b.commission_status === "Received" ? "b-Completed" : "b-Scheduled"}">${b.commission_status || "Pending"}</span></div></td>
      <td data-label="Booked on">${day(b.booking_date)}</td>
      <td data-label="Agent">${l.agent || "Unassigned"}</td>
      <td data-label="Actions" class="num"><button class="act" data-edit="${b.id}" aria-label="Edit booking" title="Edit booking"><i data-lucide="pencil"></i></button> <a class="act" href="customer.html?id=${encodeURIComponent(l.id || "")}" aria-label="Open customer" title="Open customer"><i data-lucide="user"></i></a></td></tr>`);
    render(page, html`
      <div class="page-head"><div><h1>Bookings &amp; Deals</h1><p class="sub">Every booking with its deal value and commission.</p></div>
        <div class="btns"><button class="btn" id="dlCsv"><i data-lucide="download"></i>Export CSV</button><button class="btn gold" id="dlAdd"><i data-lucide="plus"></i>Add Booking</button></div></div>
      <div class="kpis k4">${kpi("Bookings", all.length, "handshake")}${kpi("Deal value", fmtMoney(value), "indian-rupee")}${kpi("Commission", fmtMoney(comm), "wallet")}${kpi("Fully received", fmtMoney(got), "check-circle-2")}</div>
      <div class="filters dl-f"><div class="search sm"><i data-lucide="search"></i><input id="dlQ" placeholder="Search customer, project, flat, agent…" value="${state.q}"></div>
        ${sel("dlProj", "Project", uniq("project"), state.project)}${sel("dlDev", "Developer", uniq("developer"), state.developer)}${sel("dlComm", "Commission", ["Pending", "Received"], state.comm)}
        <select class="select" id="dlRange" aria-label="Period">${Object.entries(RANGES).map(([key, v]) => html`<option value="${key}" ${key === state.range ? raw("selected") : raw("")}>${v}</option>`)}</select>
        <select class="select" id="dlSort" aria-label="Sort by"><option value="date" ${state.sort === "date" ? raw("selected") : raw("")}>Newest first</option><option value="value" ${state.sort === "value" ? raw("selected") : raw("")}>Highest value</option><option value="comm" ${state.sort === "comm" ? raw("selected") : raw("")}>Highest commission</option></select></div>
      <section class="card p dl-card">${all.length ? html`<div class="table-wrap"><table class="rp-t dl-t"><thead><tr><th>Customer</th><th>Project</th><th>Unit</th><th class="num">Deal value</th><th class="num">Commission rate</th><th class="num">Commission</th><th>Booked on</th><th>Agent</th><th class="num"></th></tr></thead><tbody>${tableRows}</tbody></table></div>
        <div class="dl-pg"><span>Showing ${(state.page - 1) * PER + 1} – ${(state.page - 1) * PER + slice.length} of ${all.length} bookings</span><div class="btns"><button class="btn" id="dlPrev" ${state.page <= 1 ? raw("disabled") : raw("")}>Previous</button><button class="btn" id="dlNext" ${state.page >= pages ? raw("disabled") : raw("")}>Next</button></div></div>`
        : emptyState({ icon: "handshake", title: bookings.length ? "No bookings match" : "No bookings yet", text: bookings.length ? "Try a different search, period or filter." : "When a lead becomes a booking it shows up here. You can also create one directly.", action: bookings.length ? "" : '<button type="button" class="btn primary" id="dlAdd2"><i data-lucide="plus"></i>Add Booking</button>' })}</section>`);
    const q = page.querySelector("#dlQ"); q.oninput = () => { state.q = q.value; state.page = 1; const pos = q.selectionStart; draw(); const n = page.querySelector("#dlQ"); n.focus(); n.setSelectionRange(pos, pos); };
    [["#dlProj", "project"], ["#dlDev", "developer"], ["#dlComm", "comm"], ["#dlRange", "range"], ["#dlSort", "sort"]].forEach(([id, key]) => { page.querySelector(id).onchange = (e) => { state[key] = e.target.value; state.page = 1; draw(); }; });
    const pv = page.querySelector("#dlPrev"), nx = page.querySelector("#dlNext"); if (pv) pv.onclick = () => { state.page--; draw(); }; if (nx) nx.onclick = () => { state.page++; draw(); };
    const refresh = async () => { if (await load()) draw(); };
    page.querySelectorAll("#dlAdd,#dlAdd2").forEach((b) => (b.onclick = () => psAddBooking(leads, bookings, refresh)));
    page.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => { const r = all.find((x) => String(x.b.id) === b.dataset.edit); if (r && r.l.dbId) openBooking(r.l, refresh, r.b.id); }));
    page.querySelector("#dlCsv").onclick = () => downloadCsv("keys99-bookings.csv", ["Customer", "Mobile", "Project", "Developer", "Wing", "Flat", "Configuration", "Deal value", "Booking amount", "Commission rate %", "Commission", "Commission status", "Booked on", "Agent"],
      all.map(({ b, l }) => [l.name || "", l.mobile || "", b.project || "", b.developer || "", b.wing_no || "", b.flat_no || "", b.configuration || "", num(b.booking_value), b.booking_amount == null ? "" : num(b.booking_amount), num(b.agreement_rate), num(b.commission_amount), b.commission_status || "Pending", b.booking_date || "", l.agent || ""]));
  }
  Data.onRemote(async () => { const ok = await load(); if (ok) draw(); return ok; });
  document.getElementById("globalSearch").onkeydown = (e) => { if (e.key === "Enter" && e.target.value.trim()) location.href = "leads.html?q=" + encodeURIComponent(e.target.value.trim()); };
  draw();
})();
