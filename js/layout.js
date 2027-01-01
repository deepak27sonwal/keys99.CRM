// Shared shell: sidebar + top bar + auth guard. Returns the <main> element.
// Sidebar: single links and collapsible groups. Item = [label, href, icon, key]; key is what each page passes to mountShell() to highlight itself.
const NAV = [
  ["Dashboard", "index.html", "layout-dashboard", "dashboard"],
  ["Calendar", "calendar.html", "calendar-days", "calendar"],
  { group: "Sales", id: "sales", icon: "trending-up", items: [
    ["Leads Management", "leads.html", "user-search", "leads"], ["Customers", "customer.html", "users", "customer"], ["Sales Pipeline", "pipeline.html", "filter", "pipeline"],
    ["Site Visits", "site-visits.html", "map-pin", "visits"], ["Reports", "reports.html", "bar-chart-3", "reports"], ["My Team", "team.html", "users-round", "team"], ["Bookings & Deals", "bookings.html", "file-signature", "bookings"], ["Call Now", "call-now.html", "phone-call", "callnow"], ["Tasks & Follow-ups", "tasks.html", "list-checks", "tasks"], ["Commissions", "#", "wallet"]] },
  { group: "Post Sales", id: "postsales", icon: "house", items: [
    ["Pipeline", "ps-pipeline.html", "filter", "ps-pipeline"], ["Overview", "ps-overview.html", "layout-dashboard", "ps-overview"], ["Booked Customers", "ps-customers.html", "users", "ps-customers"],
    ["Agreement Tracking", "ps-agreements.html", "file-text", "ps-agreements"], ["Payment Demands", "ps-demands.html", "receipt", "ps-demands"],
    ["Payment Tracking", "ps-payments.html", "indian-rupee", "ps-payments"], ["Brokerage Tracking", "ps-brokerage.html", "shield-check", "ps-brokerage"],
    ["Documents & Records", "ps-documents.html", "folder-open", "ps-documents"], ["Activity Timeline", "ps-timeline.html", "history", "ps-timeline"]] },
  { group: "Property", id: "property", icon: "building-2", items: [["Developers", "developers.html", "building-2", "developers"], ["Projects", "projects.html", "landmark", "projects"]] },
  { group: "Manage", id: "manage", icon: "briefcase", items: [
    ["Agents & Teams", "agents.html", "users-round", "agents"], ["Marketing & Campaigns", "#", "megaphone"], ["Integrations", "integrations.html", "plug-zap", "integrations"],
    ["Documents", "#", "file-text"], ["Reports & Analytics", "#", "bar-chart-3"]] },
  ["Settings", "settings.html", "settings", "settings"],
];
const niceName = (e) => String(e || "").split("@")[0].split(/[._-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ") || "You";
const navLink = ([label, href, icon, key], active) => html`<a href="${href}" class="${key && key === active ? "active" : ""}" ${key && key === active ? raw('aria-current="page"') : raw("")}><i data-lucide="${icon}"></i>${label}</a>`;
const PS_KEYS = ["ps-pipeline", "ps-overview", "ps-customers", "ps-agreements", "ps-demands", "ps-payments", "ps-brokerage", "ps-documents", "ps-timeline"];   // Post Sales: admins and reporting managers only
const EMP_KEYS = ["dashboard", "reports", "bookings", "leads", "customer", "pipeline", "visits", "tasks", "callnow", "team", "calendar", "profile"], ADMIN_KEYS = ["agents", "integrations", "projects", "developers", "settings"];
// employees only get the pages that work on their own leads; everything else is hidden (and blocked by the database anyway)
// "My Team" is only for people who have someone reporting to them
const navFor = (role, mgr) => {
  const keep = (it) => it[3] !== "team" || mgr;
  return role === "employee"
    ? NAV.map((n) => (Array.isArray(n) ? ((EMP_KEYS.includes(n[3]) || (mgr && PS_KEYS.includes(n[3]))) && keep(n) ? n : null) : { ...n, items: n.items.filter((it) => (EMP_KEYS.includes(it[3]) || (mgr && PS_KEYS.includes(it[3]))) && keep(it)) })).filter((n) => n && (Array.isArray(n) || n.items.length))
    : NAV.map((n) => (Array.isArray(n) ? (keep(n) ? n : null) : { ...n, items: n.items.filter(keep) })).filter(Boolean);
};
function navHtml(active, role, mgr) {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem("k99.nav") || "{}"); } catch { /* no saved choice */ }
  return navFor(role, mgr).map((n) => {
    if (Array.isArray(n)) return navLink(n, active);
    const has = n.items.some((it) => it[3] && it[3] === active), open = has || saved[n.id] === true;     // the group holding this page is always open
    return html`<div class="ng ${open ? "open" : ""}" data-g="${n.id}"><button type="button" class="ng-h ${has ? "has-active" : ""}" aria-expanded="${open}" aria-controls="ng-${n.id}"><i data-lucide="${n.icon}"></i><span>${n.group}</span><i class="ng-c" data-lucide="chevron-down"></i></button>
      <div class="ng-b" id="ng-${n.id}"><div class="ng-in">${n.items.map((it) => navLink(it, active))}</div></div></div>`;
  });
}

// phone only: the four pages used all day sit in a bar under the thumb, "More" opens the full menu (same role rules as the sidebar)
const BOTTOM = ["dashboard", "leads", "pipeline", "visits"], BOTTOM_LABEL = { dashboard: "Home", leads: "Leads", pipeline: "Pipeline", visits: "Visits" };
function bottomNav(active, role, mgr) {
  const flat = navFor(role, mgr).flatMap((n) => (Array.isArray(n) ? [n] : n.items)), pick = BOTTOM.map((k) => flat.find((it) => it[3] === k)).filter(Boolean);
  return html`<nav class="bnav" id="bnav" aria-label="Main">${pick.map(([label, href, icon, key]) => html`<a href="${href}" class="${key === active ? "active" : ""}" ${key === active ? raw('aria-current="page"') : raw("")}><i data-lucide="${icon}"></i><span>${BOTTOM_LABEL[key] || label}</span></a>`)}
    <button type="button" id="bnMore" aria-label="More menu" aria-controls="sidebar"><i data-lucide="layout-grid"></i><span>More</span></button></nav>`;
}

const SCOPED = ["dashboard", "reports", "bookings", "leads", "pipeline", "tasks", "visits", "callnow"];   // pages a manager can narrow to "my team / my leads / one person"
async function mountShell(active) {
  const root = document.getElementById("root");
  if (!Data.configured) { root.innerHTML = '<div style="padding:40px;font-family:sans-serif">Supabase is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY in <code>js/config.js</code>.</div>'; return null; }
  const sess = await Data.session();
  if (!sess) { location.replace("login.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search)); return null; }
  const email = sess.user.email;
  let me = null;
  try { me = await Data.getMe(sess); } catch (e) { root.innerHTML = '<div style="padding:40px;font-family:sans-serif">Could not check your access: ' + esc(e.message || e) + '. <a href="">Try again</a></div>'; return null; }
  if (me) me.uid = sess.user.id;
  window.ME = me;
  if (me && me.role === "employee") { try { me.team = await Data.getMyTeam(); } catch { me.team = []; } me.isManager = me.team.length > 1; } else if (me) { me.team = []; me.isManager = false; }   // a manager = someone with people reporting to them
  if (me && active === "team" && !me.isManager) { location.replace("index.html"); return null; }
  if (!me || !me.active) { accessScreen(root, me ? "Your login has been switched off. Please ask an admin." : "Your login has no access yet. Please ask an admin to set you up."); return null; }
  if (me.mustChange) { changePasswordScreen(root, email); return null; }
  if (me.role !== "admin" && !me.isManager && PS_KEYS.includes(active)) { location.replace("index.html"); return null; }
  if (me.role !== "admin" && ADMIN_KEYS.includes(active)) { location.replace("index.html"); return null; }
  const role = me.role === "admin" ? "Admin" : "Employee", who = me.member ? me.member.name : niceName(email), photo = avatarUrl(me.avatarPath);
  me.name = who;
  render(root, html`
    <div class="app">
      <div class="sidebar-backdrop" id="backdrop"></div>
      <aside class="sidebar" id="sidebar">
        <button type="button" class="sb-close" id="sbClose" aria-label="Close menu"><i data-lucide="x"></i></button>
        <div class="logo"><b>Keys<span>99</span></b><em>CRM</em><small>Channel Partner CRM</small></div>
        <nav class="nav">
          ${navHtml(active, me.role, me.isManager)}
        </nav>
        <div class="sidebar-logo"><img src="icons/logo-mark.jpg" alt="Keys99 CRM logo" width="480" height="320"></div>
        <a class="sb-profile ${active === "profile" ? "active" : ""}" href="profile.html" aria-label="My profile" ${active === "profile" ? raw('aria-current="page"') : raw("")}>${avatar(who, 40, photo)}<span class="sb-pn"><b>${who}</b><small>${role}${me.member && me.member.designation ? " · " + me.member.designation : ""}</small></span><i data-lucide="chevron-right"></i></a>
      </aside>
      <div class="main-col">
        <header class="topbar">
          <button class="menu-btn" id="menuBtn" aria-label="Menu"><i data-lucide="menu"></i></button>
          <div class="search"><i data-lucide="search"></i><input id="globalSearch" placeholder="Search leads, customers, projects, developers..."></div>
          <div class="top-actions">
            <div class="bell-wrap"><button type="button" class="bell" id="bellBtn" aria-label="Notifications" aria-haspopup="dialog" aria-expanded="false"><i data-lucide="bell"></i><span class="bell-n" id="bellN" hidden></span></button></div>
            <div class="bell-wrap" id="fuWrap"><button type="button" class="bell al-btn" id="fuBtn" aria-label="Follow-ups" aria-haspopup="dialog" aria-expanded="false" title="Follow-ups"><i data-lucide="phone-call"></i><span class="bell-n" hidden></span></button></div>
            <div class="bell-wrap" id="tkWrap"><button type="button" class="bell al-btn" id="tkBtn" aria-label="Tasks" aria-haspopup="dialog" aria-expanded="false" title="Tasks"><i data-lucide="list-checks"></i><span class="bell-n" hidden></span></button></div>
            ${me.isManager ? html`<div class="bell-wrap" id="tmaWrap"><button type="button" class="bell al-btn" id="tmaBtn" aria-label="Team alerts" aria-haspopup="dialog" aria-expanded="false" title="Team alerts"><i data-lucide="users-round"></i><span class="bell-n" hidden></span></button></div>` : raw("")}
            <button type="button" class="bell rf-btn" id="refreshBtn" aria-label="Refresh" title="Refresh data"><i data-lucide="refresh-cw"></i></button>
            <button type="button" class="bell th-btn" id="themeBtn" data-theme-toggle aria-label="Theme" title="Theme"><i data-lucide="monitor"></i></button>
            <i data-lucide="message-circle" class="wa"></i>
            <a href="calendar.html" class="cal-link" aria-label="Open the calendar" title="Calendar"><i data-lucide="calendar-days" class="cal"></i></a>
            <button class="user" id="userBtn" title="Your profile" aria-haspopup="dialog" aria-expanded="false">
              ${avatar(who, 40, photo)}<span class="who"><b>${email}</b><span>${role}</span></span>
            </button>
          </div>
        </header>
        ${me.isManager && SCOPED.includes(active) ? Scope.bar() : raw("")}
        <main id="main"><div id="page">${window.skeletonPage ? skeletonPage() : raw('<div class="empty">Loading…</div>')}</div></main>
      </div>
      ${bottomNav(active, me.role, me.isManager)}
    </div>`);
  if (me.isManager && SCOPED.includes(active)) Scope.wire(root);
  if (window.Theme) Theme.paint();
  if (!window.MoneyChips) await new Promise((done) => { const ms = document.createElement("script"); ms.src = "js/money.js"; ms.onload = done; ms.onerror = () => { let keepHidden = true; try { keepHidden = localStorage.getItem("k99.hideMoney") !== "0"; } catch { /* storage blocked: hidden is the default */ } try { if (keepHidden) { const st = document.createElement("style"); st.textContent = ".kpi .val,.kpi .sub-l,.bc .box b,.tm-target b,.pp-val b,.legend-l b,.pc-sum dd,.pill-g,.mid b,.topbars li>b,.pp-st b{visibility:hidden}"; document.head.appendChild(st); } } catch { /* storage blocked: leave as is */ } done(); }; document.head.appendChild(ms); });     // loaded before the page draws; if it cannot load, the amounts are hidden by CSS instead
  const sb = document.getElementById("sidebar"), bd = document.getElementById("backdrop");
  const toggle = (open) => { sb.classList.toggle("open", open); bd.classList.toggle("open", open); };
  // Refresh: reload the data on this page without leaving it; a page with nothing to re-read (settings, team, projects...) is simply reloaded.
  const rfBtn = document.getElementById("refreshBtn");
  if (rfBtn) rfBtn.onclick = async () => {
    if (rfBtn.classList.contains("is-spinning")) return;
    if (document.querySelector(".overlay.open, .pp-panel[role=dialog], .ps-panel[role=dialog], .nf-panel:not([hidden]), .al-panel:not([hidden]), dialog[open]")) { toast("Close the open dialog first"); return; }
    rfBtn.classList.add("is-spinning");
    const t0 = Date.now(), minSpin = () => new Promise((r) => setTimeout(r, Math.max(0, 600 - (Date.now() - t0))));     // long enough to be seen
    try { const r = await Data.refreshAll(); if (!r.ran) { location.reload(); return; } await minSpin(); toast(r.failed ? "Could not refresh everything - check your connection" : "Refreshed"); }
    catch { toast("Could not refresh - check your connection"); }
    rfBtn.classList.remove("is-spinning");
  };
  document.getElementById("menuBtn").onclick = () => toggle(!sb.classList.contains("open"));
  const bm = document.getElementById("bnMore"); if (bm) bm.onclick = () => toggle(!sb.classList.contains("open"));
  const bn = document.getElementById("bnav");      // the bar steps aside while a field is being typed in (on-screen keyboard)
  if (bn) { document.addEventListener("focusin", (e) => bn.classList.toggle("kbd", /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !/^(checkbox|radio|button)$/.test(e.target.type || ""))); document.addEventListener("focusout", () => bn.classList.remove("kbd")); }
  bd.onclick = () => { toggle(false); document.getElementById("menuBtn").focus(); };      // same as Escape and the X: focus goes back to the opener
  document.getElementById("sbClose").onclick = () => { toggle(false); document.getElementById("menuBtn").focus(); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && sb.classList.contains("open")) { toggle(false); document.getElementById("menuBtn").focus(); } });
  sb.querySelectorAll("a").forEach((a) => (a.onclick = () => toggle(false)));
  sb.querySelectorAll(".ng-h").forEach((h) => (h.onclick = () => {
    if (h.classList.contains("has-active")) return;                                  // the group holding the current page stays open
    const g = h.closest(".ng"), open = !g.classList.contains("open"); g.classList.toggle("open", open); h.setAttribute("aria-expanded", String(open));
    try { const st = JSON.parse(localStorage.getItem("k99.nav") || "{}"); st[g.dataset.g] = open; localStorage.setItem("k99.nav", JSON.stringify(st)); } catch { /* remembering is optional */ }
  }));
  document.getElementById("userBtn").onclick = (e) => { e.stopPropagation(); openProfile(e.currentTarget, sess, me); };
  const gs = document.getElementById("globalSearch");
  if (active !== "leads") gs.onkeydown = (e) => { if (e.key === "Enter" && gs.value.trim()) location.href = "leads.html?q=" + encodeURIComponent(gs.value.trim()); };
  // height of the sticky top bar, so every pinned search / filter bar (.fbar) sits right under it
  const tbH = () => { const tb = document.querySelector(".topbar"); document.documentElement.style.setProperty("--tb-h", (tb ? Math.round(tb.getBoundingClientRect().height) : 56) + "px"); };
  tbH(); window.addEventListener("resize", tbH);
  // the bell: loaded after the page shell so it never delays the page
  const ns = document.createElement("script"); ns.src = "js/notify.js"; ns.onload = () => window.Notify && Notify.init(sess); document.head.appendChild(ns);
  const ac = document.createElement("script"); ac.src = "js/activity.js"; ac.onload = () => window.Activity && Activity.init(); document.head.appendChild(ac);
  const as = document.createElement("script"); as.src = "js/alerts.js"; as.onload = () => window.Alerts && Alerts.init(); document.head.appendChild(as);
  if (me.isManager) { const ts = document.createElement("script"); ts.src = "js/teamalerts.js"; ts.onload = () => window.TeamAlerts && TeamAlerts.init(); document.head.appendChild(ts); }
  const ws = document.createElement("script"); ws.src = "js/workflow.js"; ws.onload = () => window.Workflow && Workflow.init(); document.head.appendChild(ws);
  return document.getElementById("page");
}

// Profile card under the avatar: who is signed in, their team details (matched by email on Agents & Teams), password reset and log out.
function openProfile(btn, sess, me) {
  const old = document.querySelector(".profile-pop");
  if (old) { old.remove(); btn.setAttribute("aria-expanded", "false"); return; }
  const u = sess.user || {}, email = u.email || "", nice = (e) => String(e).split("@")[0].split(/[._-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ") || "You";
  const when = (t) => { const d = new Date(t); return isNaN(d) ? "" : d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }); };
  const pop = document.createElement("div"); pop.className = "profile-pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Your profile");
  const draw = (m) => {
    const rows = [["Role", me && me.role === "employee" ? "Employee" : "Admin"], ...(m ? [["Designation", m.designation || (m.kind === "rm" ? "Relationship Manager" : "Agent")], ["Team", m.team], ["Mobile", m.phone], ["Location", m.location]] : []),
      ["Last sign-in", when(u.last_sign_in_at)], ["Account created", when(u.created_at)]].filter(([, v]) => v);
    pop.innerHTML = `<div class="pp-top">${avatar(m ? m.name : nice(email), 56, avatarUrl((window.ME && window.ME.avatarPath) || (m && m.avatar_path))).__raw}<div><b>${esc(m ? m.name : nice(email))}</b><span>${esc(email)}</span></div></div>
      <dl class="pp-d">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
      <div class="pp-a"><a class="btn sm" href="profile.html" id="ppEdit"><i data-lucide="user-cog"></i>Edit profile</a><button type="button" class="btn sm red" id="ppOut"><i data-lucide="log-out"></i>Log out</button></div>`;
    if (window.lucide) lucide.createIcons();
    pop.querySelector("#ppOut").onclick = () => Data.signOut();
  };
  draw(null); document.body.appendChild(pop); btn.setAttribute("aria-expanded", "true");
  Data.getTeamCached().then((t) => { const m = (t || []).find((x) => x.email && x.email.toLowerCase() === email.toLowerCase()); if (m && pop.isConnected) draw(m); }).catch(() => {});
  const close = () => { pop.remove(); btn.setAttribute("aria-expanded", "false"); document.removeEventListener("mousedown", away, true); document.removeEventListener("keydown", onKey); };
  const away = (e) => { if (!pop.contains(e.target) && !btn.contains(e.target)) close(); }, onKey = (e) => { if (e.key === "Escape") { close(); btn.focus(); } };
  document.addEventListener("mousedown", away, true); document.addEventListener("keydown", onKey);
  new MutationObserver((_, o) => { if (!pop.isConnected) { o.disconnect(); close(); } }).observe(document.body, { childList: true });
}

function kpiCard([label, value, delta, icon, primary, green]) {
  const neg = String(delta).startsWith("-");
  return html`<div class="kpi ${primary ? "primary" : ""} ${green ? "greenic" : ""}"><i data-lucide="${icon}"></i>
    <div><div class="lbl">${label}</div><div class="val">${value}</div>${delta ? html`<div class="dl ${neg ? "neg" : ""}"><i data-lucide="${neg ? "arrow-down" : "arrow-up"}"></i>${delta}</div>` : raw('<div class="dl">&nbsp;</div>')}</div></div>`;
}

// A signed-in person with no (or a switched-off) access row sees nothing but this notice.
function accessScreen(root, msg) {
  root.innerHTML = `<div class="auth"><main class="auth-main" style="grid-column:1/-1"><div class="auth-card"><div class="m-logo" style="display:block"><b>Keys<span>99</span> CRM</b></div><h1>No access</h1><p class="sub">${esc(msg)}</p><p class="auth-foot"><button type="button" class="auth-link" id="noAccOut">Log out</button></p></div></main></div>`;
  document.getElementById("noAccOut").onclick = () => Data.signOut();
}
// First sign-in with a temporary password: choose a new one before anything else is shown.
function pwProblem(p, old) {
  if (p.length < 10) return "Use at least 10 characters.";
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return "Use letters and numbers.";
  if (old && p === old) return "Choose a password different from the temporary one.";
  return "";
}
function changePasswordScreen(root, email) {
  root.innerHTML = `<div class="auth"><main class="auth-main" style="grid-column:1/-1"><div class="auth-card"><div class="m-logo" style="display:block"><b>Keys<span>99</span> CRM</b></div>
    <h1>Choose your password</h1><p class="sub">You signed in with a temporary password. Set your own to continue.</p>
    <form id="cpForm" novalidate><label>New password<input id="cpA" type="password" autocomplete="new-password" required></label>
    <label>Confirm password<input id="cpB" type="password" autocomplete="new-password" required></label>
    <div class="auth-msg" id="cpMsg" role="alert" aria-live="polite"></div><button class="btn gold auth-submit" id="cpBtn" type="submit">Save password</button></form>
    <p class="auth-foot">${esc(email)} · <button type="button" class="auth-link" id="cpOut">Log out</button></p></div></main></div>`;
  const msg = document.getElementById("cpMsg"), say = (t) => { msg.textContent = t; msg.className = "auth-msg" + (t ? " err" : ""); };
  document.getElementById("cpOut").onclick = () => Data.signOut();
  document.getElementById("cpForm").onsubmit = async (e) => {
    e.preventDefault(); const a = document.getElementById("cpA").value, b = document.getElementById("cpB").value;
    const pr = pwProblem(a); if (pr) return say(pr); if (a !== b) return say("The two passwords do not match.");
    const btn = document.getElementById("cpBtn"); btn.disabled = true; say("");
    try { await Data.changePassword(a); location.reload(); } catch (x) { btn.disabled = false; say(/different|same/i.test(x.message) ? "Choose a password different from the temporary one." : "Could not save: " + x.message); }
  };
}
