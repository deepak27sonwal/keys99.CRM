// Reports: how leads, site visits and bookings performed in a period, by source / project / agent / stage, with target vs achieved.
// Everything is worked out in the browser from the same lists the other pages use (already limited to what this person may see), so the numbers match those pages.
(async function () {
  const page = await mountShell("reports");
  if (!page) return;
  const RANGES = { today: "Today", yesterday: "Yesterday", "7d": "Last 7 days", "30d": "Last 30 days", month: "This month", lastmonth: "Last month", "90d": "Last 3 months", all: "All time", custom: "Custom range…" };
  const TABS = [["source", "By Source", "share-2"], ["project", "By Project", "building-2"], ["agent", "By Agent", "users-round"], ["funnel", "Funnel", "filter"], ["visits", "Site Visits", "map-pin"]];
  const state = { tab: "source", range: "month", cFrom: "", cTo: "", cErr: "", sort: { col: null, dir: -1 }, vby: "project" };
  let leads = [], visits = [], bookings = [], team = [];
  async function load() {
    try {
      [leads, visits, bookings] = await Promise.all([Data.getLeads(), Data.getSiteVisits({ all: true }), Data.getBookings()]);
      ({ leads, visits, bookings } = Scope.apply({ leads, visits, bookings }));
      try { team = await Data.getTeamCached(); } catch { team = []; }
    } catch (e) { page.innerHTML = '<div class="card empty">Could not load the reports: ' + esc(e.message) + "</div>"; return false; }
    return true;
  }
  if (!(await load())) return;
  const ymdOf = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const shortD = (k) => { const d = parseYmd(k); return d ? d.toLocaleString("en-US", { day: "numeric", month: "short", year: "numeric" }) : ""; };
  const periodName = () => (state.range === "custom" ? (state.cFrom && state.cTo && !state.cErr ? shortD(state.cFrom) + " – " + shortD(state.cTo) : "Custom range") : RANGES[state.range]);
  const pc = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  const num = (x) => Number(x) || 0;
  const validRange = () => state.range !== "custom" || (!!state.cFrom && !!state.cTo && !state.cErr);       // an incomplete / reversed / too long custom period shows nothing instead of everything
  const inP = (ts) => { if (!validRange()) return false; if (state.range === "custom") setCustomRange(state.cFrom, state.cTo); return inRangeTs(ts, state.range); };

  // ---------- the numbers ----------
  function compute() {
    const L = leads.filter((l) => inP(l.createdAt));
    const bkBy = new Map(), doneBy = new Set();
    bookings.forEach((b) => { const x = bkBy.get(b.enquiry_id) || { n: 0, comm: 0 }; x.n++; x.comm += num(b.commission_amount); bkBy.set(b.enquiry_id, x); });
    visits.forEach((v) => { if (v.status === "Completed" && (v.kind || "site_visit") !== "video_call") doneBy.add(v.enquiry_id); });
    const group = (keyFn) => {
      const m = new Map();
      L.forEach((l) => {
        const k = keyFn(l) || "—", r = m.get(k) || { key: k, leads: 0, visited: 0, booked: 0, commission: 0 };
        const b = bkBy.get(l.dbId); r.leads++; if (doneBy.has(l.dbId)) r.visited++; if (b) { r.booked++; r.commission += b.comm; }
        m.set(k, r);
      });
      return [...m.values()].map((r) => ({ ...r, v2l: pc(r.visited, r.leads), conv: pc(r.booked, r.leads) }));
    };
    const total = (rows) => { const t = rows.reduce((a, r) => ({ leads: a.leads + r.leads, visited: a.visited + r.visited, booked: a.booked + r.booked, commission: a.commission + r.commission }), { leads: 0, visited: 0, booked: 0, commission: 0 }); return { ...t, v2l: pc(t.visited, t.leads), conv: pc(t.booked, t.leads) }; };
    const bySource = group((l) => l.source || "Unknown"), byProject = group((l) => l.project || "No project"), byAgent = group((l) => l.agent || "Unassigned");
    // target vs achieved: commission on bookings made in the period (same rule as Agents & Teams), by the lead's agent
    const leadById = new Map(leads.map((l) => [l.dbId, l])), earned = new Map();
    bookings.forEach((b) => { if (!b.booking_date || !inP(b.booking_date + "T00:00:00")) return; const a = (leadById.get(b.enquiry_id) || {}).agent || "Unassigned"; earned.set(a, (earned.get(a) || 0) + num(b.commission_amount)); });
    const tgt = new Map(team.map((m) => [m.name, num(m.monthly_target)])), monthly = state.range === "month" || state.range === "lastmonth";
    const names = new Set([...byAgent.map((r) => r.key), ...earned.keys()]);
    const agentRows = [...names].map((k) => { const r = byAgent.find((x) => x.key === k) || { key: k, leads: 0, visited: 0, booked: 0, commission: 0, v2l: 0, conv: 0 }, t = tgt.get(k) || 0, e = earned.get(k) || 0; return { ...r, earned: e, target: t, ach: monthly && t ? pc(e, t) : null }; });
    // funnel: how many leads of the period are at or beyond each stage (Spam and Booking Cancelled sit outside it)
    const live = L.filter((l) => PIPELINE.includes(l.status)), at = (st) => live.filter((l) => PIPELINE.indexOf(l.status) >= PIPELINE.indexOf(st)).length;
    const funnel = PIPELINE.map((s, i) => ({ key: s, count: at(s), now: live.filter((l) => l.status === s).length })).map((r, i, a) => ({ ...r, ofAll: pc(r.count, L.length), drop: i ? pc(a[i - 1].count - r.count, a[i - 1].count) : 0 }));
    const out = { spam: L.filter((l) => l.status === "Spam").length, cancelled: L.filter((l) => l.status === "Booking Cancelled").length };
    // site visits held in the period
    const V = visits.filter((v) => (v.kind || "site_visit") !== "video_call" && inP(v.visit_at)), leadOf = (v) => leadById.get(v.enquiry_id) || {};
    const vg = new Map();
    V.forEach((v) => { const k = (state.vby === "agent" ? leadOf(v).agent || "Unassigned" : v.project || leadOf(v).project || "No project"), r = vg.get(k) || { key: k, total: 0, open: 0, late: 0, done: 0, cancelled: 0 }; r.total++; if (v.status === "Completed") r.done++; else if (v.status === "Cancelled") r.cancelled++; else if (new Date(v.visit_at) > new Date()) r.open++; else r.late++;     /* still Scheduled/Confirmed but already past = nobody updated it */ vg.set(k, r); });
    const vrows = [...vg.values()].map((r) => ({ ...r, rate: pc(r.done, r.done + r.cancelled) }));
    const vt = vrows.reduce((a, r) => ({ total: a.total + r.total, open: a.open + r.open, late: a.late + r.late, done: a.done + r.done, cancelled: a.cancelled + r.cancelled }), { total: 0, open: 0, late: 0, done: 0, cancelled: 0 });
    return { L, bySource, byProject, byAgent: agentRows, total: total(byAgent), funnel, out, vrows, vt: { ...vt, rate: pc(vt.done, vt.done + vt.cancelled) } };
  }

  // ---------- tables ----------
  const COLS = {
    source: [["key", "Source", "t"], ["leads", "Leads", "n"], ["visited", "Visited", "n"], ["v2l", "Visit %", "p"], ["booked", "Booked", "n"], ["conv", "Conversion %", "p"], ["commission", "Commission", "m"]],
    project: [["key", "Project", "t"], ["leads", "Leads", "n"], ["visited", "Visited", "n"], ["v2l", "Visit %", "p"], ["booked", "Booked", "n"], ["conv", "Conversion %", "p"], ["commission", "Commission", "m"]],
    agent: [["key", "Agent", "t"], ["leads", "Leads", "n"], ["visited", "Visited", "n"], ["booked", "Booked", "n"], ["conv", "Conversion %", "p"], ["earned", "Commission earned", "m"], ["target", "Monthly target", "m"], ["ach", "Target achieved", "a"]],
    visits: [["key", "", "t"], ["total", "Visits", "n"], ["open", "Upcoming", "n"], ["done", "Completed", "n"], ["cancelled", "Cancelled", "n"], ["late", "Not updated", "n"], ["rate", "Completion %", "p"]],
  };
  const cell = (type, v) => (type === "m" ? (v ? fmtMoney(v) : "₹0") : type === "p" ? v + "%" : type === "a" ? (v == null ? "—" : v + "%") : v);
  const sorted = (rows, cols) => { const { col, dir } = state.sort, c = cols.find((x) => x[0] === col) || cols[1]; const k = c[0], text = c[2] === "t"; return [...rows].sort((a, b) => (text ? String(a[k]).localeCompare(String(b[k])) * dir : ((a[k] == null ? -1 : a[k]) - (b[k] == null ? -1 : b[k])) * dir) || String(a.key).localeCompare(String(b.key))); };
  function table(rows, cols, totals) {
    const { col, dir } = state.sort, cur = col || cols[1][0];
    if (!rows.length) return emptyState({ icon: "bar-chart-3", title: "Nothing to show", text: validRange() ? "Nothing in this period. Pick a longer period to see results." : "Fix the custom dates above to see results." });
    return html`<div class="table-wrap"><table class="rp-t"><thead><tr>${cols.map(([k, label, t]) => html`<th class="${t === "t" ? "" : "num"}" aria-sort="${cur === k ? (dir > 0 ? "ascending" : "descending") : "none"}"><button type="button" class="rp-sort ${cur === k ? "on" : ""}" data-sort="${k}">${label}<i data-lucide="${cur === k ? (dir > 0 ? "arrow-up" : "arrow-down") : "arrow-up-down"}"></i></button></th>`)}</tr></thead>
      <tbody>${sorted(rows, cols).map((r) => html`<tr>${cols.map(([k, , t]) => (t === "t" ? html`<th scope="row">${r[k]}</th>` : html`<td class="num">${cell(t, r[k])}</td>`))}</tr>`)}</tbody>
      ${totals ? html`<tfoot><tr><th scope="row">Total</th>${cols.slice(1).map(([k, , t]) => html`<td class="num">${totals[k] == null ? "" : cell(t, totals[k])}</td>`)}</tr></tfoot>` : raw("")}</table></div>`;
  }
  function funnelView(R) {
    const top = R.funnel[0] ? R.funnel[0].count : 0;
    return html`<div class="rp-fn">${R.funnel.map((r) => html`<div class="rp-fr"><span class="rp-fl">${r.key}</span><div class="rp-fb"><i style="width:${top ? Math.max(2, pc(r.count, top)) : 0}%"></i></div><b>${r.count}</b><small>${r.ofAll}% of leads${r.drop ? html` · <span class="neg">−${r.drop}% from previous</span>` : raw("")}</small></div>`)}</div>
      <p class="rp-note">Each stage counts leads that are at that stage or further along. Outside the funnel: <b>${R.out.spam}</b> spam, <b>${R.out.cancelled}</b> booking cancelled.</p>`;
  }

  function csvOf(R) {
    const cols = COLS[state.tab], name = `keys99-report-${state.tab}`;
    if (state.tab === "funnel") return [`${name}.csv`, ["Stage", "Leads at or beyond", "Leads now at stage", "% of leads", "Drop from previous %"], R.funnel.map((r) => [r.key, r.count, r.now, r.ofAll, r.drop])];
    const rows = state.tab === "visits" ? R.vrows : R[state.tab === "source" ? "bySource" : state.tab === "project" ? "byProject" : "byAgent"];
    const head = cols.map((c) => c[1] || (state.vby === "agent" ? "Agent" : "Project"));
    return [`${name}${state.tab === "visits" ? "-" + state.vby : ""}.csv`, head, sorted(rows, cols).map((r) => cols.map(([k, , t]) => (t === "m" ? num(r[k]) : r[k] == null ? "" : r[k])))];
  }

  function draw() {
    const R = compute(), bad = !validRange(), k = (label, val, icon) => html`<div class="kpi"><i data-lucide="${icon}"></i><div><div class="lbl">${label}</div><div class="val">${val}</div></div></div>`;
    const body = state.tab === "funnel" ? funnelView(R)
      : state.tab === "visits" ? html`<div class="seg rp-seg"><button type="button" data-vby="project" class="${state.vby === "project" ? "on" : ""}">By project</button><button type="button" data-vby="agent" class="${state.vby === "agent" ? "on" : ""}">By agent</button></div>${table(R.vrows.map((r) => r), COLS.visits.map((c, i) => (i ? c : ["key", state.vby === "agent" ? "Agent" : "Project", "t"])), R.vt)}`
      : state.tab === "agent" ? table(R.byAgent, COLS.agent, { ...R.total, earned: R.byAgent.reduce((t, r) => t + r.earned, 0), target: null, ach: null })
      : table(R[state.tab === "source" ? "bySource" : "byProject"], COLS[state.tab], R.total);
    render(page, html`
      <div class="page-head"><div><h1>Reports</h1><p class="sub">How leads, site visits and bookings performed · ${periodName()}</p></div>
        <div class="btns"><div class="range-box"><select class="select" id="rpRange" aria-label="Period">${Object.entries(RANGES).map(([k2, v]) => html`<option value="${k2}" ${k2 === state.range ? raw("selected") : raw("")}>${v}</option>`)}</select>${state.range === "custom" ? html`<div class="range-custom"><label>From<input type="date" id="cFrom" value="${state.cFrom}" max="${state.cTo || ""}"></label><label>To<input type="date" id="cTo" value="${state.cTo}" min="${state.cFrom || ""}"></label></div>` : raw("")}</div>
          <button class="btn" id="rpCsv" ${bad ? raw("disabled") : raw("")}><i data-lucide="download"></i>Export CSV</button><button class="btn" id="rpPrint"><i data-lucide="printer"></i>Print / PDF</button></div></div>
      ${state.cErr ? html`<p class="rp-err" role="alert">${state.cErr}</p>` : raw("")}${bad && !state.cErr ? html`<p class="rp-err" role="alert">Choose both a From and a To date.</p>` : raw("")}
      <div class="kpis k4">${k("Leads", R.total.leads, "users")}${k("Site visits done", R.total.visited, "map-pin")}${k("Bookings", R.total.booked, "handshake")}${k("Conversion", R.total.conv + "%", "trending-up")}</div>
      <div class="tabs-pill" role="tablist">${TABS.map(([id, label, ic]) => html`<button type="button" role="tab" class="pill ${state.tab === id ? "active" : ""}" data-tab="${id}" aria-selected="${state.tab === id}"><i data-lucide="${ic}"></i> ${label}</button>`)}</div>
      <section class="card p rp-card" data-fx>${body}</section>
      <p class="rp-note">Leads, visits and bookings are counted for the leads <b>created</b> in the period. Commission earned and target achieved (By Agent) count bookings <b>made</b> in the period; target % shows for This month / Last month. <b>Not updated</b> = visits still Scheduled/Confirmed although their time has passed.</p>`);
    page.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { state.tab = b.dataset.tab; state.sort = { col: null, dir: -1 }; draw(); }));
    page.querySelectorAll("[data-sort]").forEach((b) => (b.onclick = () => { const c = b.dataset.sort; state.sort = { col: c, dir: state.sort.col === c ? -state.sort.dir : c === COLS[state.tab][0][0] ? 1 : -1 }; draw(); }));
    page.querySelectorAll("[data-vby]").forEach((b) => (b.onclick = () => { state.vby = b.dataset.vby; draw(); }));
    page.querySelector("#rpRange").onchange = (e) => { state.range = e.target.value; if (state.range === "custom" && !state.cFrom) { const t = new Date(); state.cTo = ymdOf(t); t.setDate(t.getDate() - 29); state.cFrom = ymdOf(t); state.cErr = ""; } draw(); };
    const cf = page.querySelector("#cFrom"), ct = page.querySelector("#cTo");
    if (cf && ct) { const apply = () => { const a = parseYmd(cf.value), z = parseYmd(ct.value); state.cFrom = cf.value; state.cTo = ct.value; state.cErr = !a || !z ? "Choose both a From and a To date." : a > z ? "The From date must be on or before the To date." : (z - a) / 864e5 > 800 ? "Please choose a period of 800 days or less." : ""; draw(); }; cf.onchange = apply; ct.onchange = apply; }
    page.querySelector("#rpCsv").onclick = () => { if (!validRange()) return; const [n, h, r] = csvOf(R); downloadCsv(n, h, r); };
    page.querySelector("#rpPrint").onclick = () => window.print();
  }
  Data.onRemote(async () => { const ok = await load(); if (ok) draw(); return ok; });
  document.getElementById("globalSearch").onkeydown = (e) => { if (e.key === "Enter" && e.target.value.trim()) location.href = "leads.html?q=" + encodeURIComponent(e.target.value.trim()); };
  draw();
})();
