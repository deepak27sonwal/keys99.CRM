// Agents & Teams: the people who work your leads. Two kinds: sales Agents and Relationship Managers (RMs).
// A lead belongs to a person when the name in "Assigned agent" (enquiries.manager_name) matches the member's name.
(async function () {
  const page = await mountShell("agents");
  if (!page) return;
  const PAGE = 8, KIND = { agent: "Agent", rm: "Relationship Manager" };
  const state = { members: [], leads: [], visits: [], bookings: [], tab: "all", q: "", f: { team: "", status: "", location: "" }, page: 1, selId: null, auto: false };
  let charts = [], stats = new Map();
  const key = (n) => String(n || "").trim().toLowerCase();
  const empId = (m) => (m.kind === "rm" ? "RM-" : "AG-") + String(m.id).padStart(3, "0");
  const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); };
  const inMonth = (ts) => { const t = new Date(ts); return !isNaN(t) && t >= monthStart(); };
  const pct = (a, b) => (b ? (a / b) * 100 : 0);
  const fmtPct = (n) => (Math.round(n * 10) / 10).toString().replace(/\.0$/, "") + "%";


  // ---- project routing (mirrors the database rule, only used to show who is covered; the database does the real assignment)
  const normP = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const projMatch = (leadProject, memberProject) => { const n = normP(leadProject), m = normP(memberProject); return n.length >= 3 && m.length >= 3 && (n.startsWith(m) || m.startsWith(n)); };
  const baseName = (p) => String(p || "").split(",")[0].trim();
  // Every project a person receives: the names on their own list plus the projects whose team they were added to (project_members).
  // The registered project a name belongs to, the way the database resolves it (exact name first, else the longest registered name it starts with or that starts with it).
  const resolveProj = (name) => {
    const n = normP(name); if (n.length < 3) return null; let best = null, len = -1;
    (state.projRows || []).forEach((r) => { const k = normP(r.name); if (k.length < 3) return; if (k === n) { best = r; len = 1e9; } else if (len < 1e9 && (n.startsWith(k) || k.startsWith(n)) && k.length > len) { best = r; len = k.length; } });
    return best;
  };
  const allProjects = (m) => {
    const mine = (state.pmembers || []).filter((x) => x.member_id === m.id), nameOf = (x) => ((state.projRows || []).find((p) => p.id === x.project_id) || {}).name;
    const pausedIds = new Set(mine.filter((x) => x.paused).map((x) => x.project_id));
    // paused on a project means no leads for it, even if the person is also on its old per-person list; only entries that RESOLVE to that project are dropped ("Oak Court Phase 2" is its own project)
    const own = (m.projects || []).filter((p) => { const r = resolveProj(p); return !(r && pausedIds.has(r.id)); });
    return [...new Set([...own, ...mine.filter((x) => !x.paused).map(nameOf).filter(Boolean)])];
  };
  // Who would receive a lead for this project, as the database decides: a person paused on the lead's registered project is out; otherwise they are in
  // through the project's team or through a name on their old per-person list.
  const coveredBy = (project) => {
    const r = resolveProj(project);
    return state.members.filter((m) => {
      if (m.status !== "Active") return false;
      const mine = (state.pmembers || []).filter((x) => x.member_id === m.id && r && x.project_id === r.id);
      if (mine.some((x) => x.paused)) return false;
      return mine.length > 0 || (m.projects || []).some((p) => projMatch(project, p));
    });
  };
  const nextOf = (ms) => [...ms].sort((a, b) => (a.last_assigned_at ? new Date(a.last_assigned_at) : 0) - (b.last_assigned_at ? new Date(b.last_assigned_at) : 0) || a.id - b.id)[0];
  const projectNames = () => { const seen = new Map(); state.leads.forEach((l) => { const b = baseName(l.project); if (b && !seen.has(normP(b))) seen.set(normP(b), b); }); state.members.forEach((m) => (m.projects || []).forEach((p) => { if (!seen.has(normP(p))) seen.set(normP(p), p); })); (state.regProj || []).forEach((p) => { if (p && !seen.has(normP(p))) seen.set(normP(p), p); }); return [...seen.values()].sort((a, b) => a.localeCompare(b)); };
  const pj = (arr, max = 2) => (arr || []).length ? html`${arr.slice(0, max).map((x) => html`<span class="pj">${x}</span>`)}${arr.length > max ? html`<span class="pj more">+${arr.length - max}</span>` : raw("")}` : raw("—");


  // ---- employee logins (admin only; the server checks again) ----
  const loginOf = (m) => (state.logins || []).find((u) => u.member_id === m.id && u.role === "employee");
  const loginBadge = (m) => { const u = loginOf(m); return u ? html`<small class="login-b ${u.active ? "on" : "off"}"><i data-lucide="key-round"></i>${u.active ? "Has login" : "Login off"}</small>` : raw(""); };
  const genPassword = () => {
    const A = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz", D = "23456789", all = A + D, r = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
    const out = [A[r(A.length)], D[r(D.length)]]; while (out.length < 12) out.push(all[r(all.length)]);
    for (let i = out.length - 1; i > 0; i--) { const j = r(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
    return out.join("");
  };
  function pwTools() {      // Generate / Show buttons for a password box inside the open dialog
    const m = document.querySelector(".overlay.open .modal"), i = m && m.querySelector('input[name="password"]'); if (!i) return;
    m.querySelector("[data-gen]").onclick = () => { i.value = genPassword(); i.type = "text"; i.dispatchEvent(new Event("input", { bubbles: true })); };
    m.querySelector("[data-show]").onclick = (e) => { i.type = i.type === "password" ? "text" : "password"; e.currentTarget.textContent = i.type === "password" ? "Show" : "Hide"; };
  }
  const pwField = () => html`<label class="full">Temporary password * <small class="muted">(at least 10 characters, letters and numbers; they must change it at first sign-in)</small>
    <span class="pw-row"><input name="password" type="password" autocomplete="off" required minlength="10"><button type="button" class="btn sm" data-gen>Generate</button><button type="button" class="btn sm" data-show>Show</button></span></label>`;
  function openCreateLogin(m, done) {
    openModal("Create login · " + m.name, html`<div class="form">${field("Email *", "email", m.email || "", "email", "required", "full")}${pwField()}
      <p class="sub full">${m.name} will see only their own leads, tasks and follow-ups. Share the email and temporary password with them privately.</p></div>`,
      async (f) => {
        const pe = pwProblem(f.password); if (pe) throw new Error(pe);
        await Data.loginAdmin({ action: "create", member_id: m.id, email: f.email, password: f.password });
        copyText("Keys99 CRM login\nEmail: " + f.email.toLowerCase() + "\nTemporary password: " + f.password + "\n" + new URL("login.html", location.href).href, "Login created for " + m.name + ". Details copied: send them privately.");
        done && done();
      }, "Create login");
    pwTools();
  }
  function openResetLogin(m, done) {
    openModal("Reset password · " + m.name, html`<div class="form">${pwField()}<p class="sub full">They will be asked to choose a new password at their next sign-in.</p></div>`,
      async (f) => {
        const pe = pwProblem(f.password); if (pe) throw new Error(pe);
        await Data.loginAdmin({ action: "reset-password", member_id: m.id, password: f.password });
        copyText("Keys99 CRM temporary password: " + f.password, "Password reset for " + m.name + ". New password copied.");
        done && done();
      }, "Reset password");
    pwTools();
  }
  // the email a person signs in with (and where their password codes go); also keeps their team record and their leads' alert address in step
  // reporting lines: who is below a person (used to stop loops and to show team sizes)
  const kids = (id) => state.members.filter((x) => x.reports_to === id);
  const below = (id) => { const out = new Set(), walk = (i) => kids(i).forEach((x) => { if (!out.has(x.id)) { out.add(x.id); walk(x.id); } }); walk(id); return out; };
  const managerOf = (m) => (m.reports_to ? state.members.find((x) => x.id === m.reports_to) : null);
  const clash = (email, selfId) => state.members.find((x) => x.id !== selfId && x.email && x.email.trim().toLowerCase() === email.trim().toLowerCase());
  async function changeLoginEmail(m, email) {
    const e = String(email || "").trim().toLowerCase(), c = clash(e, m.id);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw new Error("Enter a valid email address");
    if (c) throw new Error("Another team member (" + c.name + ") already uses that email");
    await Data.loginAdmin({ action: "change-email", member_id: m.id, email: e });
    return e;
  }
  function openChangeEmail(m, done) {
    openModal("Change sign-in email · " + m.name, html`<div class="form">${field("New email *", "email", m.email || "", "email", "required maxlength=\"254\" autocomplete=\"off\"", "full")}
      <p class="sub full">${m.name} will sign in with this new email from now on, and password codes and links go to it. Their team record and the alert address on their leads are updated too. Tell them about the change.</p></div>`,
      async (f) => { const e = await changeLoginEmail(m, f.email); toast("Sign-in email changed to " + e); done && done(); }, "Change email");
  }
  const loginAct = (m, action, okMsg, done) => async () => { try { await Data.loginAdmin({ action, member_id: m.id }); toast(okMsg); await done(); } catch (err) { alert(err.message); } };
  function loginMenu(m) {
    const u = loginOf(m);
    if (!u) return [["Create login", "key-round", () => openCreateLogin(m, refresh)]];
    return [["Reset password", "key-round", () => openResetLogin(m, refresh)], ["Change sign-in email", "mail", () => openChangeEmail(m, refresh)],
      u.active ? ["Disable login", "lock", loginAct(m, "disable", "Login disabled", refresh)] : ["Enable login", "unlock", loginAct(m, "enable", "Login enabled", refresh)],
      ["Remove login", "user-minus", async () => { if (!confirm("Remove the login of " + m.name + "? They can no longer sign in. Their leads stay assigned to them.")) return; await loginAct(m, "remove", "Login removed", refresh)(); }, true]];
  }

  async function load() {
    try {
      const [m, l, v, b] = await Promise.all([Data.getTeam(), Data.getLeads(), Data.getSiteVisits(), Data.getBookings()]);
      try { state.projRows = await Data.getProjects(); state.regProj = state.projRows.map((p) => p.name); } catch { state.projRows = []; state.regProj = []; }   // registered projects are suggested too
      try { state.pmembers = await Data.getProjectMembers(); } catch { state.pmembers = []; }
      try { state.logins = await Data.getLogins(); } catch { state.logins = []; }
      Object.assign(state, { members: m, leads: l, visits: v, bookings: b }); state.auto = await Data.getAutoAssign().catch(() => false); compute(); return true;
    } catch (e) {
      render(page, html`<div class="card p" style="margin:24px"><h3>Could not load the team</h3><p class="sub">${e.message}</p></div>`); return false;
    }
  }

  // Everything below is derived from the leads, visits and bookings each person's leads have produced.
  function compute() {
    const byName = new Map(), leadOwner = new Map();
    state.members.forEach((m) => byName.set(key(m.name), m));
    state.leads.forEach((l) => { const m = byName.get(key(l.agent)); if (m) leadOwner.set(l.dbId, m.id); });
    stats = new Map(state.members.map((m) => [m.id, { leads: 0, booked: 0, bookedM: 0, visits: 0, bookings: 0, value: 0, commission: 0, leadsM: 0, visitsM: 0, bookingsM: 0, achieved: 0, commissionM: 0 }]));
    state.leads.forEach((l) => { const s = stats.get(leadOwner.get(l.dbId)); if (!s) return; s.leads++; if (inMonth(l.createdAt)) s.leadsM++; });
    state.visits.forEach((v) => { const s = stats.get(leadOwner.get(v.enquiry_id)); if (!s) return; s.visits++; if (inMonth(v.visit_at || v.created_at)) s.visitsM++; });
    const bookedSeen = new Set(), bookedSeenM = new Set();
    state.bookings.forEach((b) => {
      const s = stats.get(leadOwner.get(b.enquiry_id)); if (!s) return;
      if (!bookedSeen.has(b.enquiry_id)) { bookedSeen.add(b.enquiry_id); s.booked++; }       // a lead counts as converted once, however many bookings it has
      s.bookings++; s.value += Number(b.booking_value) || 0; s.commission += Number(b.commission_amount) || 0;
      if (inMonth(b.booking_date)) { s.bookingsM++; if (!bookedSeenM.has(b.enquiry_id)) { bookedSeenM.add(b.enquiry_id); s.bookedM++; } s.achieved += Number(b.commission_amount) || 0; /* target achievement counts commission earned, not the agreement value */ s.commissionM += Number(b.commission_amount) || 0; }
    });
    state.owner = leadOwner;
  }

  const uniq = (k) => [...new Set(state.members.map((m) => m[k]).filter(Boolean))].sort();
  function visible() {
    const q = state.q.trim().toLowerCase();
    return state.members.filter((m) => (state.tab === "all" || m.kind === state.tab) && (!state.f.team || m.team === state.f.team) && (!state.f.status || m.status === state.f.status) && (!state.f.location || m.location === state.f.location)
      && (!q || [m.name, m.phone, m.email, m.team, m.designation, m.location, empId(m)].join(" ").toLowerCase().includes(q)));
  }

  function draw() {
    charts.forEach((c) => c.destroy()); charts = [];
    const all = state.members, active = all.filter((m) => m.status === "Active"), list = visible();
    const pages = Math.max(1, Math.ceil(list.length / PAGE)); state.page = Math.min(state.page, pages);
    const rows = list.slice((state.page - 1) * PAGE, state.page * PAGE), sel = all.find((m) => m.id === state.selId) || null;
    const S = (m) => stats.get(m.id), sumOf = (arr, f) => arr.reduce((t, m) => t + f(S(m)), 0);
    const target = active.reduce((t, m) => t + Number(m.monthly_target || 0), 0), achieved = sumOf(all, (s) => s.achieved);
    const leadsAll = sumOf(all, (s) => s.leads), bookAll = sumOf(all, (s) => s.booked);
    const kpis = [["Members", all.length, "", "users-round", 1], ["Active", active.length, "", "check-circle-2", 0, 1], ["Inactive", all.length - active.length, "", "user-x"],
      ["Month Target", target ? fmtMoney(target) : "—", "", "target"], ["Achieved", fmtMoney(achieved), "", "bar-chart-3"],
      ["Conversion", leadsAll ? fmtPct(pct(bookAll, leadsAll)) : "0%", "", "trophy"], ["Commission", fmtMoney(sumOf(all, (s) => s.commissionM)), "", "coins"]];
    const tabs = [["all", "All Members", all.length], ["agent", "Agents", all.filter((m) => m.kind === "agent").length], ["rm", "Relationship Managers", all.filter((m) => m.kind === "rm").length], ["hours", "Active hours", null], ["reporting", "Reporting", null], ["routing", "Lead Routing", null]];
    const sel2 = (k, label) => html`<select class="select" data-f="${k}"><option value="">${label}: All</option>${uniq(k).map((v) => html`<option ${state.f[k] === v ? raw("selected") : raw("")}>${v}</option>`)}</select>`;
    const top = [...all].map((m) => [m, S(m).value]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5), topMax = top.length ? top[0][1] : 1;
    const noTeamNote = state.leads.length && !state.owner.size && all.length ? html`<p class="sub" style="margin:0 0 12px">No lead is assigned to anyone in this list yet. A lead belongs to a person when its <b>Assigned agent</b> matches their name.</p>` : raw("");

    render(page, html`
      <div class="split"><div class="left">
        <div class="page-head"><div><h1>Agents &amp; Team Management</h1><p class="sub">Manage your sales agents, relationship managers, targets and performance.</p></div>
          <div class="btns"><button class="btn" id="export"><i data-lucide="download"></i>Export</button><button class="btn" id="addRm"><i data-lucide="user-plus"></i>Add Relationship Manager</button><button class="btn gold" id="addAgent"><i data-lucide="plus"></i>Add Agent</button></div></div>
        <div class="kpis k7">${kpis.map(kpiCard)}</div>
        ${autoCard(active)}
        <div class="tabs-pill">${tabs.map(([k, l, n]) => html`<button class="pill ${k === state.tab ? "active" : ""}" data-tab="${k}">${l}${n === null ? "" : " (" + n + ")"}</button>`)}</div>
        ${state.tab === "routing" ? routingView() : state.tab === "reporting" ? reportingView() : state.tab === "hours" ? hoursView() : html`${noTeamNote}
        <div class="filters fbar"><div class="fb-s"><input class="select team-q" id="q" type="search" placeholder="Search by name, mobile or email…" value="${state.q}" aria-label="Search team"></div><div class="frow">${sel2("team", "Team")}<select class="select" data-f="status"><option value="">Status: All</option>${["Active", "Inactive"].map((v) => html`<option ${state.f.status === v ? raw("selected") : raw("")}>${v}</option>`)}</select>${sel2("location", "Location")}</div></div>
        <div class="card table-wrap"><table class="team-t"><thead><tr>${["Member", "Team", "Projects", "Role", "Leads", "Site Visits", "Bookings", "Deal Value", "Commission", "Conversion", "Status", ""].map((h) => html`<th>${h}</th>`)}</tr></thead>
          <tbody>${rows.length ? rows.map((m) => { const s = S(m); return html`<tr class="tm-row ${m.id === state.selId ? "sel" : ""}" data-id="${m.id}" tabindex="0">
            <td data-label="Member"><div class="row">${avatar(m.name, 34, avatarUrl(m.avatar_path))}<div><b>${m.name}</b><small>${m.phone || m.email || "—"}</small>${managerOf(m) ? html`<small class="rt-line"><i data-lucide="corner-down-right"></i>Reports to ${managerOf(m).name}</small>` : raw("")}${kids(m.id).length ? html`<span class="chip c-ok" title="${below(m.id).size} people below, ${kids(m.id).length} direct">Manager · team of ${below(m.id).size}</span>` : raw("")}${loginBadge(m)}</div></div></td>
            <td data-label="Team">${m.team || "—"}</td><td data-label="Projects" class="pjs">${pj(m.projects)}</td><td data-label="Role">${m.designation || KIND[m.kind]}${m.designation && m.designation !== KIND[m.kind] ? html`<small>${KIND[m.kind]}</small>` : raw("")}</td>
            <td data-label="Leads">${s.leads}</td><td data-label="Site Visits">${s.visits}</td><td data-label="Bookings">${s.bookings}</td>
            <td data-label="Deal Value">${s.value ? fmtMoney(s.value) : "—"}</td><td data-label="Commission">${s.commission ? fmtMoney(s.commission) : "—"}</td><td data-label="Conversion">${s.leads ? fmtPct(pct(s.booked, s.leads)) : "—"}</td>
            <td data-label="Status"><span class="chip ${m.status === "Active" ? "c-ok" : "c-none"}">${m.status}</span></td>
            <td data-label="Actions"><button class="icon-btn" data-menu="${m.id}" aria-label="Actions for ${m.name}"><i data-lucide="more-horizontal"></i></button></td></tr>`; })
            : html`<tr><td colspan="12" class="empty">${all.length ? "No one matches these filters." : "No team members yet. Use Add Agent or Add Relationship Manager."}</td></tr>`}</tbody></table></div>
        <div class="foot"><span>Showing ${list.length ? (state.page - 1) * PAGE + 1 : 0} – ${(state.page - 1) * PAGE + rows.length} of ${list.length} members</span>
          <div class="pager"><button data-page="${state.page - 1}" ${state.page <= 1 ? raw("disabled") : raw("")} aria-label="Previous"><i data-lucide="chevron-left"></i></button><button class="active" disabled>${state.page}</button>
            <button data-page="${state.page + 1}" ${state.page >= pages ? raw("disabled") : raw("")} aria-label="Next"><i data-lucide="chevron-right"></i></button></div></div>`}
        <div class="grid g-team">
          <section class="card p"><div class="ch"><h3><i data-lucide="users-round"></i> Team Performance</h3></div>${target ? html`<div class="donut-wrap"><div class="donut"><canvas id="perf" aria-label="Target achieved"></canvas><div class="mid"><b>${fmtMoney(achieved)}</b><span>Achieved (${fmtPct(pct(achieved, target))})</span></div></div>
            <ul class="legend-l"><li><i style="background:#0f7a6b"></i>Achieved<b>${fmtMoney(achieved)}</b></li><li><i style="background:#e8a91f"></i>Remaining<b>${fmtMoney(Math.max(0, target - achieved))}</b></li></ul></div>` : html`<p class="empty">Set a monthly target on a team member to see progress here.</p>`}</section>
          <section class="card p"><div class="ch"><h3><i data-lucide="award"></i> Top 5 by Deal Value</h3></div>${top.length ? html`<ul class="topbars">${top.map(([m, v]) => html`<li><span>${m.name}</span><div class="bar"><i style="width:${Math.max(4, (v / topMax) * 100)}%"></i></div><b>${fmtMoney(v)}</b></li>`)}</ul>` : html`<p class="empty">Bookings will rank your team here.</p>`}</section>
          <section class="card p"><div class="ch"><h3><i data-lucide="trending-up"></i> Lead to Booking Conversion</h3></div><div class="chart-box"><canvas id="conv" aria-label="Bookings and conversion by month"></canvas></div></section>
          <section class="card p quick"><div class="ch"><h3><i data-lucide="zap"></i> Quick Actions</h3></div>
            <button class="btn" id="qaAgent"><i data-lucide="plus"></i>Add New Agent</button><button class="btn" id="qaRm"><i data-lucide="user-plus"></i>Add Relationship Manager</button><button class="btn" id="qaExport"><i data-lucide="download"></i>Export Team</button></section>
        </div>
      </div>${drawer(sel)}</div>`);
    bind(list); drawCharts(target, achieved); if (state.tab === "hours") drawHrCharts(); if (sel) memberHours(sel);
  }

  // ---- active hours (admin): who was active how long, with period / team / member filters ----
  const hr = { preset: "7d", from: "", to: "", by: "day", team: "", member: "", rows: [], loading: false, err: "", key: "" };
  let hrCalc = null;
  const dayKeyOf = (offset = 0) => Hours.today(offset);
  async function loadHrs(force) {
    const [f, t] = Hours.span(hr.preset, hr.from, hr.to), td = dayKeyOf(0), yd = dayKeyOf(-1), a = f < yd ? f : yd, b = t > td ? t : td, k = a + "|" + b;
    if (!force && hr.key === k) return;
    hr.loading = true; draw();
    try { hr.rows = await Data.getActiveTime(a, b); hr.err = ""; hr.key = k; } catch (e) { hr.err = e.message || String(e); }
    hr.loading = false; draw();
  }
  // the reporting tree: managers with the people under them; people nobody manages sit at the top
  function reportingView() {
    const all = state.members, ids = new Set(all.map((m) => m.id)), roots = all.filter((m) => !m.reports_to || !ids.has(m.reports_to)).sort((p, q) => (kids(q.id).length - kids(p.id).length) || p.name.localeCompare(q.name));
    const node = (m, depth) => { const ks = kids(m.id).sort((p, q) => p.name.localeCompare(q.name)), s = (typeof stats !== "undefined" && stats.get(m.id)) || { leads: 0 };
      const head = html`<div class="rp-n"><div class="row">${avatar(m.name, 30, avatarUrl(m.avatar_path))}<div><b>${m.name}</b><small>${[m.designation, m.team].filter(Boolean).join(" · ") || KIND[m.kind]}${m.status === "Active" ? "" : " · inactive"}</small></div></div><span class="rp-c">${s.leads} lead${s.leads === 1 ? "" : "s"}</span>${ks.length ? html`<span class="chip c-ok">${ks.length} direct · ${below(m.id).size} in team</span>` : raw("")}<button type="button" class="btn sm" data-edit-m="${m.id}"><i data-lucide="pencil"></i>Change manager</button></div>`;
      return ks.length && depth < 12 ? html`<details class="rp" open><summary>${head}</summary><div class="rp-k">${ks.map((x) => node(x, depth + 1))}</div></details>` : html`<div class="rp rp-leaf">${head}</div>`; };
    const mgrs = all.filter((m) => kids(m.id).length).length;
    return html`<p class="sub" style="margin:0 0 12px">Set who each person <b>reports to</b> (Edit → Reports to, or Change manager here). A manager sees the leads, visits, bookings, tasks and hours of everyone below them, plus their own. Right now ${mgrs} ${mgrs === 1 ? "person manages" : "people manage"} a team.</p>
      <section class="card p rp-tree">${roots.length ? roots.map((m) => node(m, 0)) : html`<div class="empty-sm">No team members yet.</div>`}</section>`;
  }
  function hoursView() {
    const [f, t] = Hours.span(hr.preset, hr.from, hr.to), td = dayKeyOf(0), yd = dayKeyOf(-1), mem = Number(hr.member) || 0;
    const people = state.members.filter((m) => (!hr.team || m.team === hr.team) && (!mem || m.id === mem));
    const by = new Map(); hr.rows.forEach((r) => { if (r.memberId == null) return; (by.get(r.memberId) || by.set(r.memberId, []).get(r.memberId)).push(r); });
    const per = people.map((m) => { const all = by.get(m.id) || [], inP = all.filter((r) => r.day >= f && r.day <= t), sm = Hours.summary(inP, f, t);
      return { m, today: Hours.sumDay(all, td), yest: Hours.sumDay(all, yd), total: sm.total, days: sm.daysActive, avg: sm.avg, lastAt: all.reduce((a, r) => (r.lastAt && r.lastAt > a ? r.lastAt : a), ""), hasLogin: !!loginOf(m) }; })
      .sort((a, b) => b.total - a.total || a.m.name.localeCompare(b.m.name));
    const ids = new Set(people.map((m) => m.id)), inRows = hr.rows.filter((r) => r.day >= f && r.day <= t && ids.has(r.memberId));
    hrCalc = { per, inRows, f, t };
    const online = (x) => x.lastAt && Date.now() - new Date(x.lastAt).getTime() < 180000, total = per.reduce((n, x) => n + x.total, 0), activeN = per.filter((x) => x.total > 0).length;
    const kp = [["Total active time", Hours.fmt(total), "timer", 1], ["Active people", `${activeN} of ${per.length}`, "users-round"], ["Average per active person", activeN ? Hours.fmt(total / activeN) : "—", "gauge"], ["Online now", per.filter(online).length, "radio", 0, 1]];
    const teams = uniq("team");
    const extra = html`<label>Team<select class="select" data-hr="team" aria-label="Team"><option value="">All teams</option>${raw(teams.map((v) => `<option ${hr.team === v ? "selected" : ""}>${esc(v)}</option>`).join(""))}</select></label>
      <label>Member<select class="select" data-hr="member" aria-label="Member"><option value="">All members</option>${raw(state.members.filter((m) => !hr.team || m.team === hr.team).map((m) => `<option value="${m.id}" ${mem === m.id ? "selected" : ""}>${esc(m.name)}</option>`).join(""))}</select></label>`;
    const nice = (k) => (k ? new Date(k + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "");
    return html`<section id="hrAdmin" aria-label="Active hours">
      <p class="sub" style="margin:0 0 10px">A minute counts only while the CRM tab is open and the person is using it (mouse, keys, scroll or touch). Days follow Indian time.</p>
      ${hr.err ? html`<div class="pf-note err" role="alert">Could not load active hours: ${hr.err}</div>` : raw("")}
      <div class="kpis k4 hr-akpis">${kp.map((k) => kpiCard([k[0], hr.loading ? "…" : k[1], "", k[2], k[3], k[4]]))}</div>
      <div class="card p">${Hours.controls(hr, extra)}<p class="muted" style="font-size:12.5px;margin:2px 0 0">${nice(f)}${f === t ? "" : " – " + nice(t)} · ${per.length} ${per.length === 1 ? "person" : "people"}</p></div>
      ${hr.loading ? html`<div class="card p"><p class="muted">Loading…</p></div>` : html`
      <div class="grid g-hours"><section class="card p"><div class="ch"><h3><i data-lucide="bar-chart-3"></i> ${mem ? "Daily history" : "Team active time"}</h3></div><div class="hr-chart"><canvas id="hrTeam" role="img" aria-label="Active hours over time"></canvas></div></section>
        ${mem ? raw("") : html`<section class="card p"><div class="ch"><h3><i data-lucide="users-round"></i> Hours by member</h3></div><div class="hr-chart"><canvas id="hrMembers" role="img" aria-label="Active hours by member"></canvas></div></section>`}</div>
      <div class="card table-wrap"><table class="team-t hr-t"><thead><tr>${["Member", "Team", "Today", "Yesterday", "Period total", "Days active", "Avg / active day", "Last seen"].map((h) => html`<th>${h}</th>`)}</tr></thead><tbody>
        ${per.length ? per.map((x) => html`<tr><td data-label="Member"><div class="row">${avatar(x.m.name, 30, avatarUrl(x.m.avatar_path))}<div><b>${x.m.name}</b>${x.hasLogin ? raw("") : html`<small>No login yet</small>`}</div></div></td>
          <td data-label="Team">${x.m.team || "—"}</td><td data-label="Today">${x.today ? Hours.fmt(x.today) : "—"}</td><td data-label="Yesterday">${x.yest ? Hours.fmt(x.yest) : "—"}</td>
          <td data-label="Period total"><b>${x.total ? Hours.fmt(x.total) : "—"}</b></td><td data-label="Days active">${x.days || "—"}</td><td data-label="Avg / active day">${x.days ? Hours.fmt(x.avg) : "—"}</td>
          <td data-label="Last seen">${online(x) ? html`<span class="hr-on"><i></i>Online now</span>` : x.lastAt ? relTime(x.lastAt) : html`<span class="muted">Never</span>`}</td></tr>`) : html`<tr><td colspan="8" class="empty">No one matches these filters.</td></tr>`}</tbody></table></div>`}</section>`;
  }
  function drawHrCharts() {
    if (!hrCalc || hr.loading) return; const { per, inRows, f, t } = hrCalc, c1 = document.getElementById("hrTeam"), c2 = document.getElementById("hrMembers");
    if (c1) charts.push(Hours.chart(c1, Hours.group(inRows, f, t, hr.by)));
    if (c2) charts.push(Hours.chart(c2, per.filter((x) => x.total > 0).slice(0, 12).map((x) => ({ label: x.m.name.split(" ")[0], minutes: x.total }))));
  }
  function exportHours() {
    if (!hrCalc) return toast("Open the Active hours tab first");
    const { per, f, t } = hrCalc; downloadCsv(`keys99-active-hours-${f}-to-${t}.csv`, ["Member", "Team", "Today (min)", "Yesterday (min)", "Period total (min)", "Period total (hours)", "Days active", "Avg per active day (min)", "Last seen"],
      per.map((x) => [x.m.name, x.m.team, x.today, x.yest, x.total, Hours.dec(x.total), x.days, Math.round(x.avg), x.lastAt]));
  }
  // the details panel: a short summary of one person's recent hours (loaded when the panel opens)
  const memHrs = new Map();
  async function memberHours(m) {
    const box = page.querySelector("#tmHours"); if (!box) return; const u = loginOf(m);
    if (!u) { box.innerHTML = '<small class="muted">No login yet, so no active hours.</small>'; return; }
    let rows = memHrs.get(m.id); const stale = !rows || Date.now() - rows.at > 120000;
    if (stale) { box.innerHTML = '<small class="muted">Loading…</small>'; try { rows = { at: Date.now(), rows: await Data.getActiveTime(dayKeyOf(-29), dayKeyOf(0), u.user_id) }; memHrs.set(m.id, rows); } catch (e) { box.innerHTML = '<small class="muted">Could not load active hours.</small>'; return; } }
    const r = rows.rows, sum = (a, b) => r.filter((x) => x.day >= a && x.day <= b).reduce((n, x) => n + x.minutes, 0), td = dayKeyOf(0);
    const cell = (l, v) => `<div><b>${esc(Hours.fmt(v))}</b><small>${l}</small></div>`;
    if (state.selId === m.id && page.querySelector("#tmHours")) page.querySelector("#tmHours").innerHTML = `<div class="tiles4">${cell("Today", sum(td, td))}${cell("Yesterday", sum(dayKeyOf(-1), dayKeyOf(-1)))}${cell("Last 7 days", sum(dayKeyOf(-6), td))}${cell("Last 30 days", sum(dayKeyOf(-29), td))}</div>`;
  }

  function autoCard(active) {
    const covered = new Set(); active.forEach((m) => allProjects(m).forEach((x) => normP(x).length >= 3 && covered.add(normP(x))));
    const noEmail = active.filter((m) => !m.email).length, noProj = active.filter((m) => !allProjects(m).length && m.kind !== "rm").length;
    return html`<section class="card p aa-card"><div class="aa-t"><div><h3>Auto-assign new leads <span class="chip ${state.auto ? "c-ok" : "c-none"}">${state.auto ? "On" : "Off"}</span></h3>
      <p class="sub">New leads from your landing pages, Facebook and Google go to a team member who has that project, taking turns. If nobody has the project, they are shared across all active relationship managers. Leads already in the CRM are not changed.</p>
      <small class="muted">${covered.size} project${covered.size === 1 ? "" : "s"} covered${noEmail ? " · " + noEmail + " active member" + (noEmail === 1 ? "" : "s") + " without an email (their lead alerts go to the fallback address)" : ""}${noProj ? " · " + noProj + " agent" + (noProj === 1 ? "" : "s") + " with no projects" : ""}</small></div>
      <label class="switch"><input type="checkbox" id="aaSwitch" ${state.auto ? raw("checked") : raw("")} aria-label="Auto-assign new leads"><span></span></label></div></section>`;
  }

  // ---- who got how many leads, and the leads nobody owns yet
  function distCards() {
    const day = new Date(); day.setHours(0, 0, 0, 0); const wk = Date.now() - 7 * 864e5, act = state.members.filter((m) => m.status === "Active");
    const n = (m, since) => state.leads.filter((l) => l.agent === m.name && new Date(l.createdAt).getTime() >= since).length;
    const projOf = (m) => [...new Set([...(m.projects || []), ...(state.pmembers || []).filter((x) => x.member_id === m.id).map((x) => ((state.projRows || []).find((p) => p.id === x.project_id) || {}).name).filter(Boolean)])];
    const rows = act.map((m) => ({ m, today: n(m, day.getTime()), week: n(m, wk), projs: projOf(m) })).sort((a, b) => b.today - a.today || b.week - a.week);
    const open = state.leads.filter((l) => !l.agent && l.status !== "Spam" && Date.now() - new Date(l.createdAt).getTime() < 30 * 864e5).slice(0, 8);
    return html`<div class="card table-wrap" style="margin-bottom:14px"><div class="p" style="padding:14px 16px 4px"><h3>Today's distribution</h3><p class="sub" style="margin:2px 0 6px">New leads each active person received (their daily limit is set in Edit details).</p></div>
      <table class="route-t dist-t"><thead><tr><th>Team member</th><th>Projects</th><th>Today</th><th>This week</th><th>Status</th></tr></thead><tbody>
      ${rows.length ? rows.map(({ m, today, week, projs }) => html`<tr><td data-label="Team member"><b>${m.name}</b><small class="muted">${KIND[m.kind]}</small></td><td data-label="Projects">${projs.length ? pj(projs, 3) : html`<span class="muted">—</span>`}</td>
        <td data-label="Today"><b>${today}</b>${m.daily_cap ? html` / ${m.daily_cap}<span class="dbar"><i style="width:${Math.min(100, (today / m.daily_cap) * 100)}%"></i></span>` : raw("")}</td><td data-label="This week">${week}</td>
        <td data-label="Status">${m.daily_cap && today >= m.daily_cap ? html`<span class="badge s-Contacted">At daily limit</span>` : html`<span class="badge s-Booking-Done">Available</span>`}</td></tr>`) : html`<tr><td colspan="5" class="empty">No active team members.</td></tr>`}</tbody></table></div>
      <div class="card p" style="margin-bottom:14px"><h3>Unassigned leads <span class="pj">${open.length}</span></h3><p class="sub" style="margin:2px 0 8px">Recent leads nobody owns yet (for example projects set to manual, or nobody available). Pick a person to assign.</p>
      ${open.length ? html`<ul class="un-list">${open.map((l) => html`<li><div class="un-n"><b>${l.name}</b><small>${[l.project || "No project", l.source].filter(Boolean).join(" · ")} · ${relTime(l.createdAt)}</small></div>
        <select data-unsel="${l.dbId}" aria-label="Assign ${l.name} to"><option value="">Assign to…</option>${act.map((m) => html`<option value="${m.id}">${m.name}</option>`)}</select><button class="btn sm gold" data-unassign="${l.dbId}">Assign</button></li>`)}</ul>` : html`<p class="sub" style="margin:0">Every recent lead has an owner.</p>`}</div>`;
  }
  function routingView() {
    const active = state.members.filter((m) => m.status === "Active"), byProj = new Map();
    state.members.forEach((m) => allProjects(m).forEach((p) => { const k = normP(p); if (k.length < 3) return; if (!byProj.has(k)) byProj.set(k, { name: p, people: [] }); byProj.get(k).people.push(m); }));
    const rows = [...byProj.values()].sort((a, b) => a.name.localeCompare(b.name));
    const since = Date.now() - 90 * 86400000, miss = new Map();
    state.leads.forEach((l) => { const b = baseName(l.project); if (!b || new Date(l.createdAt) < since || coveredBy(l.project).length) return; const k = normP(b); miss.set(k, { name: b, n: ((miss.get(k) || {}).n || 0) + 1 }); });
    const unc = [...miss.values()].sort((a, b) => b.n - a.n), rms = active.filter((m) => m.kind === "rm");
    return html`<div class="card p" style="margin-bottom:14px"><h3>Who gets the next lead?</h3><p class="sub" style="margin:4px 0 10px">Pick a project to see who would receive it. Nothing is assigned by checking.</p>
      <div class="copyrow"><input id="pvIn" placeholder="Type or pick a project" aria-label="Project"><button class="btn sm gold" id="pvGo"><i data-lucide="search"></i>Check</button></div><p class="sub" id="pvOut" style="margin-top:8px"></p>
      </div>${distCards()}
      <div class="card table-wrap"><table class="route-t"><thead><tr><th>Project</th><th>Team members</th><th>Next lead goes to</th><th>Leads</th></tr></thead><tbody>
        ${rows.length ? rows.map((r) => { const ok = r.people.filter((m) => m.status === "Active"), nx = ok.length ? nextOf(ok) : null; return html`<tr><td><b>${r.name}</b></td>
          <td>${r.people.map((m) => html`<span class="pj ${m.status === "Active" ? "" : "off"}" title="${m.status}">${m.name}</span>`)}</td><td>${nx ? html`<b>${nx.name}</b>` : html`<span class="muted">Nobody active</span>`}</td>
          <td>${state.leads.filter((l) => projMatch(l.project, r.name)).length}</td></tr>`; }) : html`<tr><td colspan="4" class="empty">No projects assigned yet. Add projects to a team member (Edit details).</td></tr>`}</tbody></table></div>
      <div class="card p" style="margin-top:14px"><h3>Projects nobody is assigned to</h3>
        ${unc.length ? html`<p class="sub" style="margin:4px 0 8px">Leads for these (last 90 days) are shared across ${rms.length} active relationship manager${rms.length === 1 ? "" : "s"}. Assign them to someone to route them properly.</p><div>${unc.map((u) => html`<span class="pj warn">${u.name} · ${u.n}</span>`)}</div>`
          : html`<p class="sub" style="margin:4px 0 0">Every project your recent leads asked about has someone assigned.</p>`}</div>`;
  }

  function drawer(m) {
    if (!m) return raw("");
    const s = stats.get(m.id), tgt = Number(m.monthly_target || 0);
    return html`<aside class="card drawer" aria-label="Team member details"><div class="drawer-h"><h2>${KIND[m.kind]} Details – ${m.name}</h2><button id="closeDrawer" aria-label="Close"><i data-lucide="x"></i></button></div>
      <div class="drawer-b">
        <div class="tm-head">${avatar(m.name, 64, avatarUrl(m.avatar_path))}<div><h3>${m.name}</h3><p>${m.designation || KIND[m.kind]}</p><span class="chip ${m.status === "Active" ? "c-ok" : "c-none"}">${m.status}</span></div></div>
        <ul class="tm-info">
          ${m.phone ? html`<li><i data-lucide="phone"></i><a href="${telHref(m.phone)}">${m.phone}</a></li>` : raw("")}${m.email ? html`<li><i data-lucide="mail"></i><a href="mailto:${m.email}">${m.email}</a></li>` : raw("")}
          <li><i data-lucide="user-check"></i><span class="k">Type</span>${KIND[m.kind]}</li><li><i data-lucide="corner-down-right"></i><span class="k">Reports to</span>${managerOf(m) ? managerOf(m).name : "—"}</li>${kids(m.id).length ? html`<li><i data-lucide="users-round"></i><span class="k">Manages</span>${kids(m.id).map((x) => x.name).join(", ")}</li>` : raw("")}<li><i data-lucide="users"></i><span class="k">Team</span>${m.team || "—"}</li><li><i data-lucide="map-pin"></i><span class="k">Location</span>${m.location || "—"}</li>
          <li class="pj-li"><i data-lucide="folder-kanban"></i><span class="k">Projects</span><span>${(m.projects || []).length ? pj(m.projects, 20) : "None yet"}</span></li><li><i data-lucide="shuffle"></i><span class="k">Last lead</span>${m.last_assigned_at ? relTime(m.last_assigned_at) : "—"}</li>
          <li><i data-lucide="calendar"></i><span class="k">Joined On</span>${m.joined_on ? new Date(m.joined_on + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—"}</li><li><i data-lucide="id-card"></i><span class="k">Employee ID</span>${empId(m)}</li></ul>
        <div class="tm-target"><div><small>Monthly Target</small><b>${tgt ? fmtMoney(tgt) : "Not set"}</b></div><div><small>Achieved</small><b>${fmtMoney(s.achieved)}${tgt ? " (" + fmtPct(pct(s.achieved, tgt)) + ")" : ""}</b></div></div>
        <h4 class="tm-h">Active hours</h4><div id="tmHours" class="tm-hours"><small class="muted">Loading…</small></div>
        <h4 class="tm-h">Performance (This Month)</h4>
        <div class="tiles4"><div><b>${s.leadsM}</b><small>Leads</small></div><div><b>${s.visitsM}</b><small>Site Visits</small></div><div><b>${s.bookingsM}</b><small>Bookings</small></div><div><b>${s.leadsM ? fmtPct(pct(s.bookedM, s.leadsM)) : "—"}</b><small>Conversion</small></div></div>
        <p class="sub" style="margin-top:10px">All time: ${s.leads} leads · ${s.bookings} bookings · ${s.value ? fmtMoney(s.value) : "no deal value"}. <a href="leads.html?q=${encodeURIComponent(m.name)}">View their leads</a></p>
      </div>
      <div class="drawer-f"><button class="btn outline" id="dEdit"><i data-lucide="pencil"></i>Update Details</button><button class="btn outline" id="dToggle"><i data-lucide="${m.status === "Active" ? "user-x" : "user-check"}"></i>${m.status === "Active" ? "Deactivate" : "Activate"}</button></div></aside>`;
  }

  function drawCharts(target, achieved) {
    const grid = { color: Theme.grid() }, ticks = { font: { size: 11 } };
    const pc = document.getElementById("perf");
    if (pc && window.Chart) charts.push(new Chart(pc, { type: "doughnut", data: { labels: ["Achieved", "Remaining"], datasets: [{ data: [Math.min(achieved, target), Math.max(0, target - achieved)], backgroundColor: ["#0f7a6b", "#e8a91f"], borderWidth: 0 }] }, options: { cutout: "72%", plugins: { legend: { display: false } }, maintainAspectRatio: false } }));
    const cv = document.getElementById("conv"); if (!cv || !window.Chart) return;
    const now = new Date(), months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1)), mk = (d) => d.getFullYear() * 12 + d.getMonth();
    const lm = new Map(), bm = new Map(), cm = new Map(), seenCm = new Set();
    state.leads.forEach((l) => { if (state.owner.has(l.dbId)) { const k = mk(new Date(l.createdAt)); lm.set(k, (lm.get(k) || 0) + 1); } });
    state.bookings.forEach((b) => { if (state.owner.has(b.enquiry_id)) { const k = mk(new Date(b.booking_date)); bm.set(k, (bm.get(k) || 0) + 1); if (!seenCm.has(b.enquiry_id + "|" + k)) { seenCm.add(b.enquiry_id + "|" + k); cm.set(k, (cm.get(k) || 0) + 1); } } });
    const bk = months.map((d) => bm.get(mk(d)) || 0), rate = months.map((d) => Math.round(pct(cm.get(mk(d)) || 0, lm.get(mk(d)) || 0) * 10) / 10);
    charts.push(new Chart(cv, { data: { labels: months.map((d) => d.toLocaleString("en-US", { month: "short" })), datasets: [
      { type: "bar", label: "Bookings", data: bk, backgroundColor: "#0f7a6b", borderRadius: 4, yAxisID: "y" }, { type: "line", label: "Conversion Rate (%)", data: rate, borderColor: "#e8a91f", backgroundColor: "#e8a91f", tension: 0.3, yAxisID: "y1" }] },
      options: { maintainAspectRatio: false, plugins: { legend: { position: "top", labels: { boxWidth: 10, font: { size: 11 } } } }, scales: { x: { grid: { display: false }, ticks }, y: { beginAtZero: true, grid, ticks: { ...ticks, precision: 0 } }, y1: { position: "right", beginAtZero: true, grid: { display: false }, ticks } } } }));
  }

  // ---------- add / edit ----------
  // "Reports to": any active person except this one and the people already below them (that would make a loop); the current manager stays listed even if inactive
  function reportsToField(m) {
    const out = m ? below(m.id) : new Set(), cur = m ? m.reports_to : null;
    const opts = state.members.filter((x) => (!m || (x.id !== m.id && !out.has(x.id))) && (x.status === "Active" || x.id === cur)).sort((p, q) => p.name.localeCompare(q.name));
    return html`<label>Reports to<select name="reports_to" data-search data-placeholder="— Nobody —"><option value="">— Nobody (top of the team) —</option>${opts.map((x) => html`<option value="${x.id}" ${x.id === cur ? raw("selected") : raw("")}>${x.name}${x.designation ? " · " + x.designation : ""}${x.status === "Active" ? "" : " (inactive)"}</option>`)}</select></label>`;
  }
  async function openMember(m, kind, done) {
    const k = m ? m.kind : kind, ms = await Data.mastersCached().catch(() => ({ teams: [], departments: [], cities: [], localities: [], designations: [] }));
    openModal(m ? "Edit " + m.name : k === "rm" ? "Add Relationship Manager" : "Add Agent", html`<div class="form">
      ${selectField("Type", "kind_label", ["Agent", "Relationship Manager"], KIND[k])}${selectField("Status", "status", ["Active", "Inactive"], m ? m.status : "Active")}
      ${field("Name *", "name", m ? m.name : "", "text", "required maxlength=\"120\"")}${field("Mobile * (10 digits)", "phone", m ? m.phone || "" : "", "tel", 'required pattern="[0-9+ \\-]{10,15}"')}
      ${field("Email", "email", m ? m.email || "" : "", "email")}${masterSelect("Team", "team", ms.teams.map((x) => x.name), m ? m.team || "" : "")}
      ${reportsToField(m)}${masterSelect("Department", "department", ms.departments.map((x) => x.name), m ? m.department || "" : "")}${designationPicker(ms, { department: m ? m.department || "" : "", value: m ? m.designation || "" : "", placeholder: k === "rm" ? "Relationship Manager" : "Sales Executive" })}
      ${locPicker(ms, { city: m ? m.location || "" : "", locality: m ? m.locality || "" : "", cityName: "location", locName: "locality", fallback: html`${field("Location", "location", m ? m.location || "" : "", "text", 'placeholder="e.g. Pune"')}<input type="hidden" name="locality" value="${m ? m.locality || "" : ""}">` })}
      ${moneyField("Monthly target (₹)", "monthly_target", m ? m.monthly_target || "" : "", { min: 0, step: 1000, placeholder: "e.g. 1,00,00,000" })}${field("Daily lead limit", "daily_cap", m ? m.daily_cap || "" : "", "number", 'min="1" step="1" placeholder="No limit"')}${field("Joined on", "joined_on", m ? m.joined_on || "" : dayKey(new Date()), "date")}
      <div class="full proj-picker"><label>Projects (new leads for these go to this person)</label><div class="chips" data-chips></div>
        <div class="copyrow"><input placeholder="Start typing a project name, then press Enter" aria-label="Add a project" data-pin><button type="button" class="btn sm" data-padd><i data-lucide="plus"></i>Add</button></div>
        <input type="hidden" name="projects" value="${JSON.stringify((m && m.projects) || [])}"></div>
      ${m ? html`<p class="sub full" style="margin:0">Leads are matched to a person by name. If you rename them, leads already assigned keep the old name until you change them.</p>` : raw("")}
      ${m && loginOf(m) ? html`<p class="sub full" id="mailNote" style="margin:0"><i data-lucide="key-round" style="width:14px;height:14px;vertical-align:-2px"></i> ${m.name} has a login: changing the email here also changes the email they sign in with. If their sign-in email still shows an old address, use <b>Change sign-in email</b> in the ⋯ menu.</p>` : raw("")}</div>`,
      async (f) => {
        if (m && loginOf(m)) {
          const next = String(f.email || "").trim().toLowerCase(), cur = String(m.email || "").trim().toLowerCase();
          if (!next) throw new Error("A person with a login needs an email address");
          if (next !== cur) {
            if (!confirm("Change the email " + m.name + " signs in with from " + (cur || "(none)") + " to " + next + "?\n\nThey must use the new email next time. Their leads' alert address is updated too.")) throw new Error("The email was not changed");
            f.email = await changeLoginEmail(m, next);
          }
        } else if (m && f.email) { const c = clash(f.email, m.id); if (c) throw new Error("Another team member (" + c.name + ") already uses that email"); }
        f.kind = f.kind_label === "Relationship Manager" ? "rm" : "agent"; try { f.projects = JSON.parse(f.projects || "[]"); } catch { f.projects = []; } await Data.saveMember(m ? m.id : null, f); toast(m ? "Saved" : (f.kind === "rm" ? "Relationship manager added" : "Agent added")); done && (await done()); });
    setupPicker(); { const mod = document.querySelector(".overlay.open .modal") || document; wireLocations(mod, ms, "location", "locality"); wireDesignations(mod, ms); }
  }
  function setupPicker() {
    const box = document.querySelector(".overlay .proj-picker"); if (!box) return;
    const hid = box.querySelector("[name=projects]"), chips = box.querySelector("[data-chips]"), inp = box.querySelector("[data-pin]"); let list = []; try { list = JSON.parse(hid.value || "[]"); } catch { /* start empty */ }
    const paint = () => { hid.value = JSON.stringify(list); chips.innerHTML = list.map((x, i) => `<span class="pj">${esc(x)}<button type="button" data-rm="${i}" aria-label="Remove ${esc(x)}">×</button></span>`).join("") || '<small class="muted">No projects yet</small>'; };
    const add = () => { const v = inp.value.trim(); if (v && !list.some((x) => normP(x) === normP(v))) list.push(v); inp.value = ""; paint(); };
    attachSuggest(inp, () => projectNames().filter((n) => !list.some((x) => normP(x) === normP(n))), (v) => { inp.value = v; add(); inp.focus(); });   // suggestions narrow as you type
    box.querySelector("[data-padd]").onclick = add; inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } };
    chips.onclick = (e) => { const b = e.target.closest("[data-rm]"); if (b) { list.splice(Number(b.dataset.rm), 1); paint(); } };
    box.closest("form").addEventListener("submit", () => { if (inp.value.trim()) add(); }, true); paint();
  }
  const refresh = async () => { if (await load()) draw(); };

  function exportCsv() {
    if (state.tab === "hours") return exportHours();
    downloadCsv("keys99-team.csv", ["Employee ID", "Name", "Type", "Designation", "Mobile", "Email", "Team", "Location", "Status", "Joined", "Monthly target", "Leads", "Site visits", "Bookings", "Deal value", "Commission", "Conversion %"],
      visible().map((m) => { const s = stats.get(m.id); return [empId(m), m.name, KIND[m.kind], m.designation, m.phone, m.email, m.team, m.location, m.status, m.joined_on, m.monthly_target, s.leads, s.visits, s.bookings, s.value, s.commission, s.leads ? Math.round(pct(s.booked, s.leads) * 10) / 10 : ""]; }));
  }

  function bind(list) {
    page.querySelectorAll("[data-edit-m]").forEach((b) => (b.onclick = () => { const m = state.members.find((x) => x.id === Number(b.dataset.editM)); if (m) openMember(m, m.kind, refresh); }));
    page.querySelectorAll("[data-tab]").forEach((x) => (x.onclick = () => { state.tab = x.dataset.tab; state.page = 1; draw(); if (state.tab === "hours") loadHrs(); }));
    const ha = page.querySelector("#hrAdmin"); if (ha) Hours.wire(ha, hr, (k) => { if (k === "preset" || k === "from" || k === "to") loadHrs(); else { if (k === "team") hr.member = ""; draw(); } });
    page.querySelectorAll("[data-f]").forEach((x) => (x.onchange = () => { state.f[x.dataset.f] = x.value; state.page = 1; draw(); }));
    const q = page.querySelector("#q"); if (q) q.oninput = () => { state.q = q.value; state.page = 1; const pos = q.selectionStart; draw(); const n = page.querySelector("#q"); n.focus(); n.setSelectionRange(pos, pos); };
    page.querySelectorAll("[data-page]").forEach((x) => (x.onclick = () => { state.page = Number(x.dataset.page); draw(); }));
    page.querySelectorAll("tr.tm-row").forEach((r) => { const open = () => { state.selId = Number(r.dataset.id); draw(); }; r.onclick = (e) => { if (!e.target.closest("button,a")) open(); }; r.onkeydown = (e) => { if (e.key === "Enter" && e.target === r) open(); }; });
    page.querySelectorAll("[data-menu]").forEach((b) => (b.onclick = (e) => {
      e.stopPropagation(); const m = state.members.find((x) => x.id === Number(b.dataset.menu));
      popMenu(b, [["Edit details", "pencil", () => openMember(m, m.kind, refresh)], [m.status === "Active" ? "Deactivate" : "Activate", m.status === "Active" ? "user-x" : "user-check", async () => { try { await Data.setMemberStatus(m.id, m.status === "Active" ? "Inactive" : "Active"); toast("Saved"); await refresh(); } catch (err) { alert(err.message); } }],
        ...loginMenu(m),
        ["Delete", "trash-2", async () => { if (!confirm("Delete " + m.name + "? Leads already assigned to this name keep it.")) return; try { await Data.deleteMember(m.id); if (state.selId === m.id) state.selId = null; toast("Deleted"); await refresh(); } catch (err) { alert(err.message); } }, true]]);
    }));
    const add = (kind) => () => openMember(null, kind, refresh);
    ["#addAgent", "#qaAgent"].forEach((s) => (page.querySelector(s).onclick = add("agent"))); ["#addRm", "#qaRm"].forEach((s) => (page.querySelector(s).onclick = add("rm")));
    ["#export", "#qaExport"].forEach((s) => (page.querySelector(s).onclick = exportCsv));
    const sw = page.querySelector("#aaSwitch"); if (sw) sw.onchange = async () => {
      const want = sw.checked, noEmail = state.members.filter((m) => m.status === "Active" && !m.email).length;
      if (want && !confirm("Turn on auto-assign? From now on, every new lead is assigned automatically." + (noEmail ? "\n\n" + noEmail + " active member(s) have no email, so alerts for their leads go to the fallback address." : ""))) { sw.checked = false; return; }
      try { await Data.setAutoAssign(want); state.auto = want; toast(want ? "Auto-assign is on" : "Auto-assign is off"); draw(); } catch (err) { sw.checked = !want; alert("Could not change it: " + err.message); }
    };
    page.querySelectorAll("[data-unassign]").forEach((b) => (b.onclick = async () => {
      const id = Number(b.dataset.unassign), sel = page.querySelector(`[data-unsel="${id}"]`), m = state.members.find((x) => x.id === Number(sel.value)), l = state.leads.find((x) => x.dbId === id);
      if (!m) return toast("Pick a team member first");
      b.disabled = true; try { await Data.updateLead(id, { agent: m.name, agentEmail: m.email }); await Data.addActivity(l, "Assigned", "Assigned to " + m.name + " (from the unassigned list)"); toast(l.name + " assigned to " + m.name); await refresh(); } catch (e) { b.disabled = false; toast("Could not assign: " + (e.message || e)); }
    }));
    const pg = page.querySelector("#pvGo"); if (pg) { const run = async () => { const out = page.querySelector("#pvOut"), v = page.querySelector("#pvIn").value.trim(); out.textContent = "Checking…";
      try { const r = await Data.whoGetsNext(v); out.innerHTML = r ? `<b>${esc(r.name)}</b> — ${r.matched ? "has this project" : "no one has this project, so it goes to the shared relationship manager rotation"}.${r.email ? "" : " They have no email, so the alert goes to the fallback address."}${state.auto ? "" : " <i>Auto-assign is off, so nothing is assigned yet.</i>"}` : "Nobody is available, so the lead would stay unassigned (alert goes to the fallback address)."; } catch (err) { out.textContent = "Could not check: " + err.message; } };
      pg.onclick = run; attachSuggest(page.querySelector("#pvIn"), projectNames, (v) => { page.querySelector("#pvIn").value = v; run(); }); page.querySelector("#pvIn").onkeydown = (e) => { if (e.key === "Enter") run(); }; }
    const c = page.querySelector("#closeDrawer"); if (c) c.onclick = () => { state.selId = null; draw(); };
    const e = page.querySelector("#dEdit"); if (e) e.onclick = () => openMember(state.members.find((m) => m.id === state.selId), null, refresh);
    const t = page.querySelector("#dToggle"); if (t) t.onclick = async () => { const m = state.members.find((x) => x.id === state.selId); try { await Data.setMemberStatus(m.id, m.status === "Active" ? "Inactive" : "Active"); toast("Saved"); await refresh(); } catch (err) { alert(err.message); } };
    if (window.lucide) lucide.createIcons();
  }

  if (await load()) draw();
})();
