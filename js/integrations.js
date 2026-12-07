(async function () {
  const page = await mountShell("integrations");
  if (!page) return;
  const DAY = 86400000;
  const state = { sel: "meta", tab: "overview", integrations: [], events: [], saved: {}, metaForms: [], sources: [], projects: [], perm: null, syncMsg: "", formsErr: "", q: "", pg: "", ft: "", ds: "", dn: 25 };

  // ---------- platform catalogue ----------
  const sampleWA = { object: "whatsapp_business_account", entry: [{ id: "W1", changes: [{ field: "messages", value: { contacts: [{ profile: { name: "Test Lead" }, wa_id: "919876543210" }], messages: [{ from: "919876543210", id: "wamid.TEST", type: "text", text: { body: "Hi, I want to know about 2 BHK options" } }] } }] }] };
  const PLATS = [
    { key: "meta", name: "Facebook & Instagram", desc: "Meta Lead Ads and Lead Forms", long: "Capture leads from Facebook and Instagram Lead Ads directly into Keys99 CRM.", account: "Meta Business account", page: "Facebook page",
      needs: ["A Meta Business page with Lead Ads", "Either an automation tool (Zapier, Make, Pabbly) or a Meta developer app with a Page access token"],
      sample: { full_name: "Test Lead", phone_number: "+91 98765 43210", email: "test@example.com", "What is your budget?": "70L - 1Cr", form_name: "Home Buying Enquiry", platform: "fb" } },
    { key: "google", name: "Google Ads", desc: "Lead Form Ads", long: "Receive leads from Google Ads lead form assets through Google's webhook delivery.", account: "Google Ads account", page: "Customer ID",
      needs: ["A Google Ads lead form asset", "Access to its “Lead delivery option” settings"],
      sample: { lead_id: "test-1", form_id: "123", user_column_data: [{ column_id: "FULL_NAME", string_value: "Test Lead" }, { column_id: "PHONE_NUMBER", string_value: "+91 98765 43210" }, { column_id: "EMAIL", string_value: "test@example.com" }] } },
    { key: "linkedin", name: "LinkedIn", desc: "LinkedIn Lead Gen Forms", long: "Bring LinkedIn Lead Gen Form submissions into Keys99 CRM.", account: "LinkedIn page", page: "Ad account",
      needs: ["A LinkedIn page with Lead Gen Forms", "An automation tool (Zapier or Make) to forward submissions"],
      sample: { firstName: "Test", lastName: "Lead", phoneNumber: "+91 98765 43210", emailAddress: "test@example.com", formName: "Lead Gen Form" } },
    { key: "whatsapp", name: "WhatsApp Business", desc: "Capture enquiries & conversations", long: "Create a lead from the first message a new customer sends to your WhatsApp Business number.", account: "WhatsApp business account", page: "Phone number",
      needs: ["A WhatsApp Business Platform (Cloud API) account", "Access to the webhook settings of your Meta app"], sample: sampleWA },
    { key: "youtube", name: "YouTube", desc: "Track leads from campaigns", long: "Tag leads that come from your YouTube campaigns.", account: "YouTube channel", page: "Campaign",
      needs: ["A landing page or form tool that can send a webhook"], sample: { name: "Test Lead", mobile: "+91 98765 43210", email: "test@example.com", utm_campaign: "youtube-launch" } },
    { key: "website", name: "Website / Webhook", desc: "Capture leads from forms or external apps", long: "Receive leads from your website forms, landing pages or any app that can send a webhook.", account: "Website", page: "Site address",
      needs: ["A form handler or server that can send an HTTPS POST"], sample: { name: "Test Lead", mobile: "+91 98765 43210", email: "test@example.com", message: "2 BHK in Pune", form: "Contact page", page_url: "https://keys99.com/contact" } },
  ];
  const P = (k) => PLATS.find((p) => p.key === k);
  const FIELDS = [["name", "Name"], ["phone", "Phone"], ["email", "Email"], ["interest", "Requirement / message"], ["project", "Project"], ["budget", "Budget"], ["location", "Location"], ["developer", "Developer"]];
  const BUILTIN = { name: "full_name, name, first_name + last_name", phone: "phone_number, phone, mobile, contact…", email: "email, email_address", interest: "message, requirement, comments, bhk…", project: "project, project_name, property", budget: "budget, “… budget …”", location: "location, city, area", developer: "developer, builder" };

  // ---------- icons ----------
  function icon(key, s = 44) {
    const box = (inner) => raw(`<svg class="pi" width="${s}" height="${s}" viewBox="0 0 48 48" aria-hidden="true">${inner}</svg>`);
    if (key === "meta") return raw(`<span class="pi pi-meta" style="width:${s}px;height:${s}px"><i data-lucide="infinity"></i></span>`);
    if (key === "website") return raw(`<span class="pi pi-web" style="width:${s}px;height:${s}px"><i data-lucide="link"></i></span>`);
    if (key === "google") return box('<path d="M7 35 21 9a5 5 0 0 1 9 5L16 40a5 5 0 0 1-9-5z" fill="#fbbc04"/><path d="M30 14l12 21a5 5 0 0 1-9 5L21 19z" fill="#4285f4"/><circle cx="11.5" cy="36.5" r="5" fill="#34a853"/>');
    if (key === "linkedin") return box('<rect width="48" height="48" rx="9" fill="#0a66c2"/><text x="24" y="35" font-size="27" font-weight="700" fill="#fff" text-anchor="middle" font-family="Arial,sans-serif">in</text>');
    if (key === "whatsapp") return box('<circle cx="24" cy="24" r="22" fill="#25d366"/><path d="M16.5 14.5c-1 1-1.6 2.6-1.1 4.2 1.9 5.2 6 9.2 11.2 11.1 1.6.6 3.2 0 4.2-1l-3.3-3.2-2.1 1.1c-2-1-3.9-2.9-4.9-4.9l1.1-2.1-3.1-3.2z" fill="#fff"/>');
    if (key === "youtube") return box('<rect x="3" y="11" width="42" height="27" rx="8" fill="#f00"/><path d="M20 18l11 6.5L20 31z" fill="#fff"/>');
    return raw("");
  }
  const mini = (label) => label === "Instagram"
    ? raw('<svg class="mi" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="ig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#feda75"/><stop offset=".4" stop-color="#d62976"/><stop offset="1" stop-color="#4f5bd5"/></linearGradient></defs><rect width="24" height="24" rx="7" fill="url(#ig)"/><rect x="6" y="6" width="12" height="12" rx="4" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="12" cy="12" r="2.8" fill="none" stroke="#fff" stroke-width="1.8"/></svg>')
    : label === "Facebook" ? raw('<svg class="mi" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#1877f2"/><text x="12.8" y="19" font-size="19" font-weight="700" fill="#fff" text-anchor="middle" font-family="Arial,sans-serif">f</text></svg>')
    : icon(PLATS.find((p) => p.name === label || p.long === label)?.key || "website", 22);

  // ---------- data ----------
  async function load() {
    try {
      state.integrations = await Data.getIntegrations();
      state.events = await Data.getIntegrationEvents(new Date(Date.now() - 90 * DAY).toISOString()); try { state.sources = await Data.getProjectSources(); state.projects = await Data.getProjects(); } catch { state.sources = []; state.projects = []; }
      try { state.metaForms = await Data.getMetaForms(); state.formsErr = ""; } catch (e) { state.metaForms = []; state.formsErr = e.message || "unknown error"; }
    } catch (e) { page.innerHTML = '<div class="card empty">Could not load integrations: ' + esc(e.message) + "</div>"; return false; }
    return true;
  }
  const integ = (k) => state.integrations.find((i) => i.platform === k);
  const evOf = (i) => state.events.filter((e) => e.integration_id === i.id);
  const real = (L) => L.filter((e) => e.status === "ok");
  // ---------- search: one box (and a Page filter) for the Facebook Pages and lead forms of the open platform ----------
  const norm = (x) => String(x == null ? "" : x).toLowerCase();
  const has = (fields) => { const q = norm(state.q).trim(); return !q || fields.some((x) => norm(x).includes(q)); };
  const pagesOf = (i) => ((i.config || {}).pages || []).filter((g) => g && g.id);
  const projOfForm = (f) => { const sr = state.sources.find((x) => x.kind === "meta_form" && String(x.ref_id) === String(f.form_id)), pr = sr && state.projects.find((x) => x.id === sr.project_id); return pr ? pr.name : ""; };
  const metaFormsOf = (i) => state.metaForms.filter((f) => f.integration_id === i.id).sort((a, b) => String(a.name || "~").localeCompare(String(b.name || "~")));
  // the Page filter also narrows deliveries and seen forms (they carry only a form name, so match it to that Page's forms)
  const pgOk = (i, name) => { if (!state.pg) return true; const n = norm(name); return metaFormsOf(i).some((f) => String(f.page_id) === state.pg && norm(f.name) === n); };
  const fbMatch = (f, i) => { const pn = (pagesOf(i).find((g) => String(g.id) === String(f.page_id)) || {}).name || ""; return (!state.pg || String(f.page_id) === state.pg) && has([f.name, f.form_id, f.page_id, pn, f.status, projOfForm(f)]); };
  const searching = () => !!state.q.trim() || !!state.pg;
  const noMatch = (what) => emptyState({ icon: "search-x", title: "No " + what + " match", text: state.q.trim() ? "Nothing matches \u201c" + state.q.trim() + "\u201d" + (state.pg ? " on that Page" : "") + "." : "Nothing on that Page.", action: '<button type="button" class="btn" data-clearsearch><i data-lucide="x"></i>Clear search</button>' });
  function searchBar(p, i) {
    const pg = p.key === "meta" ? pagesOf(i) : [];
    return html`<div class="int-search" role="search"><div class="search sm"><i data-lucide="search"></i><input id="intQ" type="search" placeholder="${p.key === "meta" ? "Search Facebook Pages or lead forms…" : "Search lead forms…"}" value="${state.q}" aria-label="Search pages and forms" autocomplete="off"></div>
      <button type="button" class="btn gold" id="intSearch"><i data-lucide="search"></i>Search</button>
      ${pg.length ? html`<select class="select" id="intPg" aria-label="Facebook Page"><option value="">All Pages</option>${pg.map((g) => html`<option value="${g.id}" ${String(g.id) === state.pg ? raw("selected") : raw("")}>${g.name || g.id}</option>`)}</select>` : raw("")}
      ${searching() ? html`<button type="button" class="btn" data-clearsearch aria-label="Clear search"><i data-lucide="x"></i>Clear</button>` : raw("")}</div>`;
  }
  function statsFor(i) {
    const L = real(evOf(i)), m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
    const recentErr = evOf(i).filter((e) => e.status === "error").sort((a, b) => new Date(b.received_at) - new Date(a.received_at))[0];
    const lastOk = L.sort((a, b) => new Date(b.received_at) - new Date(a.received_at))[0];
    const erroring = recentErr && (!lastOk || new Date(recentErr.received_at) > new Date(lastOk.received_at)) && Date.now() - new Date(recentErr.received_at) < DAY;
    return { total: L.length, month: L.filter((e) => new Date(e.received_at) >= m0).length, last: i.last_event_at || (lastOk && lastOk.received_at) || null, erroring };
  }
  function status(i) { return !i ? ["Not Connected", "none"] : i.status === "pending" ? ["Setup pending", "pend"] : i.auto_capture ? ["Connected", "ok"] : ["Paused", "pause"]; }
  function forms(i) {
    const m = new Map();
    real(evOf(i)).forEach((e) => { const k = (e.form_platform || "") + "|" + (e.form_name || "—"), r = m.get(k) || { name: e.form_name || "—", platform: e.form_platform || P(i.platform).name, n: 0, first: e.received_at, last: e.received_at }; r.n++; if (e.received_at < r.first) r.first = e.received_at; if (e.received_at > r.last) r.last = e.received_at; m.set(k, r); });
    return [...m.values()].sort((a, b) => b.n - a.n);
  }

  // ---------- views ----------
  function kpis() {
    const L = state.events.filter((e) => e.status === "ok"), now = Date.now();
    const cur = L.filter((e) => now - new Date(e.received_at) < 30 * DAY).length, prev = L.filter((e) => { const a = now - new Date(e.received_at); return a >= 30 * DAY && a < 60 * DAY; }).length;
    const growth = prev ? Math.round(((cur - prev) / prev) * 100) : null, errs = state.events.filter((e) => e.status === "error" && now - new Date(e.received_at) < 7 * DAY).length;
    const active = state.integrations.filter((i) => i.status === "connected" && i.auto_capture).length;
    const cards = [["users", L.length.toLocaleString("en-IN"), "Leads Captured", "Last 90 days, via integrations", ""], ["refresh-cw", active, "Active Integrations", "Receiving leads", "green"],
      ["trending-up", growth === null ? (cur ? "New" : "—") : (growth >= 0 ? "+" : "") + growth + "%", "Lead Growth", "vs. previous 30 days", "green"], ["zap", errs, "Sync Errors", "Last 7 days", errs ? "red" : "gold"]];
    return html`<div class="ikpis">${cards.map(([ic, v, l, s, c]) => html`<div class="ikpi"><span class="ikpi-i ${c}"><i data-lucide="${ic}"></i></span><div><b>${v}</b><div class="l">${l}</div><small>${s}</small></div></div>`)}</div>`;
  }
  function list() {
    return html`<section class="card p int-list"><h3 class="int-h">Connect a Platform</h3>${PLATS.map((p) => { const i = integ(p.key), [txt, k] = status(i); return html`<button class="plat ${state.sel === p.key ? "sel" : ""}" data-sel="${p.key}" aria-pressed="${state.sel === p.key}">${icon(p.key)}<span class="pt"><b>${p.name}</b><small>${p.desc}</small></span><span class="chip c-${k}">${k === "ok" ? raw('<i data-lucide="check"></i>') : raw("")}${txt}</span></button>`; })}</section>`;
  }
  function detail() {
    const p = P(state.sel), i = integ(p.key);
    if (!i) return html`<section class="card p int-detail"><div class="d-head">${icon(p.key, 54)}<div class="grow"><h2>${p.name}</h2><p>${p.long}</p></div><span class="chip c-none">Not Connected</span></div>
      <div class="empty-big"><h3>Connect ${p.name}</h3><p>We create a private webhook address and secret for this platform. Leads sent to it are added to your CRM with the source, campaign and form details.</p>
        <b>You'll need</b><ul>${p.needs.map((n) => html`<li>${n}</li>`)}</ul><button class="btn gold" id="connect"><i data-lucide="plug-zap"></i>Connect ${p.name}</button></div></section>`;
    const st = status(i), [txt, k] = st, s = statsFor(i);
    const tabs = [["overview", "Overview"], ["forms", "Lead Forms"], ["mapping", "Field Mapping"], ["settings", "Sync Settings"]];
    return html`<section class="card p int-detail"><div class="d-head">${icon(p.key, 54)}<div class="grow"><h2>${p.name}</h2><p>${p.long}</p></div><span class="chip c-${k}">${k === "ok" ? raw('<i data-lucide="check"></i>') : raw("")}${txt}</span>
      <button class="icon-btn kebab" id="more" aria-label="More actions"><i data-lucide="more-vertical"></i></button></div>
      ${searchBar(p, i)}
      <div class="tabs-line" role="tablist">${tabs.map(([t, l]) => html`<button role="tab" aria-selected="${state.tab === t}" data-tab="${t}" class="${state.tab === t ? "active" : ""}">${l}</button>`)}</div>
      ${state.tab === "overview" ? overview(p, i, s, k) : state.tab === "forms" ? formsTab(p, i) : state.tab === "mapping" ? mappingTab(p, i) : settingsTab(p, i)}</section>`;
  }

  function formsTable(i, limit, pred) {
    const all = forms(i).filter((f) => !pred || pred(f)), F = all.filter((f) => has([f.name, f.platform]) && pgOk(i, f.name)).slice(0, limit || 99), now = Date.now();
    if (!F.length && all.length && searching()) return noMatch("lead forms");
    return F.length ? html`<div class="table-wrap"><table class="mini-t cards"><thead><tr><th>Lead Form</th><th>Platform</th><th>Status</th><th>Leads</th><th>First lead</th></tr></thead><tbody>${F.map((f) => html`<tr><td data-label="Lead Form" data-wide><b>${f.name}</b></td><td data-label="Platform"><span class="row">${mini(f.platform)}${f.platform}</span></td>
      <td data-label="Status"><span class="chip ${now - new Date(f.last) < 30 * DAY ? "c-ok" : "c-none"}">${now - new Date(f.last) < 30 * DAY ? "Active" : "Idle"}</span></td><td data-label="Leads">${f.n}</td><td data-label="First lead">${fmtDay(f.first)}</td></tr>`)}</tbody></table></div>`
      : html`<div class="empty-sm">No leads have arrived yet. Forms appear here automatically with their lead counts.</div>`;
  }
  // ---------- insights: per-form lead counts, things that need attention, 14-day activity ----------
  const formStats = (i) => { const m = new Map(), now = Date.now(); real(evOf(i)).forEach((e) => { const k = norm(e.form_name), r = m.get(k) || { n30: 0, n: 0, last: "" }; r.n++; if (now - new Date(e.received_at) < 30 * DAY) r.n30++; if (e.received_at > r.last) r.last = e.received_at; m.set(k, r); }); return m; };
  // deliveries only record a form's NAME, so forms that share a name cannot be told apart: show no per-form numbers for them
  const sharedName = (i) => { const c = new Map(); metaFormsOf(i).forEach((f) => c.set(norm(f.name), (c.get(norm(f.name)) || 0) + 1)); return (f) => c.get(norm(f.name)) > 1; };
  function alerts(p, i, s) {
    const out = [], now = Date.now(), meta = p.key === "meta", pn = (n, a, b) => n + " " + (n === 1 ? a : b);
    const e24 = evOf(i).filter((e) => e.status === "error" && now - new Date(e.received_at) < DAY).length;
    if (e24) out.push(["bad", "alert-triangle", pn(e24, "delivery failed", "deliveries failed") + " in the last 24 hours", "Leads that could not be saved are listed with the reason.", "errors", "View failures"]);
    if (meta) {
      const pages = ((i.config || {}).pages || []), all = metaFormsOf(i), fs = formStats(i);
      if (!pages.length) out.push(["warn", "plug", "No Facebook Pages connected", "Paste your Facebook token once so the CRM can read your Pages and forms.", "settings", "Add token"]);
      else if (!all.length) out.push(["warn", "refresh-cw", "Forms have not been read yet", "Press Sync Pages & forms to load every lead form.", "forms", "Open forms"]);
      const dup = sharedName(i), un = all.filter((f) => !srcOf(f) && !dup(f) && (fs.get(norm(f.name)) || {}).n30 > 0);
      if (un.length) out.push(["warn", "link", pn(un.length, "form sends", "forms send") + " leads but " + (un.length === 1 ? "is" : "are") + " not connected", "Those leads get no project. Connect each form to a project.", "unconnected", "Connect forms"]);
    }
    if (!i.auto_capture) out.push(["warn", "pause-circle", "Auto Lead Capture is off", "Incoming leads are logged but not added to the CRM.", "auto", "Turn on"]);
    else if (i.status !== "pending" && s.last && now - new Date(s.last) > 7 * DAY) out.push(["warn", "clock", "Quiet for " + Math.floor((now - new Date(s.last)) / DAY) + " days", "No lead has arrived for a week. Check your campaigns, or send a test lead.", "test", "Send test lead"]);
    return out;
  }
  function attention(p, i, s) {
    const A = alerts(p, i, s);
    return A.length ? html`<h3 class="sec">Needs attention (${A.length})</h3><div class="att">${A.map(([lv, ic, t, tx, act, lab]) => html`<div class="att-i ${lv}"><i data-lucide="${ic}"></i><div><b>${t}</b><small>${tx}</small></div><button type="button" class="btn sm" data-alert="${act}">${lab}</button></div>`)}</div>`
      : html`<div class="ban ok att-ok"><i data-lucide="shield-check"></i><div><b>All good</b><small>No failures in the last 24 hours and nothing needs your attention.</small></div></div>`;
  }
  function activity(i) {
    const t0 = new Date(); t0.setHours(0, 0, 0, 0); const days = [];
    for (let d = 13; d >= 0; d--) { const x = new Date(t0); x.setDate(x.getDate() - d); days.push({ k: x.toDateString(), d: x, ok: 0, bad: 0 }); }
    evOf(i).forEach((e) => { if (e.status === "test") return; const x = days.find((y) => y.k === new Date(e.received_at).toDateString()); if (!x) return; if (e.status === "ok") x.ok++; else if (e.status === "error") x.bad++; });
    const total = days.reduce((a, d) => a + d.ok, 0), bad = days.reduce((a, d) => a + d.bad, 0), mx = Math.max(1, ...days.map((d) => d.ok + d.bad));
    if (!total && !bad) return raw("");
    return html`<h3 class="sec">Last 14 days <small class="muted">${total} captured${bad ? ", " + bad + " failed" : ""}</small></h3>
      <div class="iact" role="img" aria-label="Leads captured per day over the last 14 days: ${total} captured, ${bad} failed">${days.map((d) => html`<div class="iact-c" title="${d.d.toLocaleDateString(undefined, { day: "numeric", month: "short" })}: ${d.ok} captured${d.bad ? ", " + d.bad + " failed" : ""}"><div class="iact-s"><i class="bad" style="height:${(d.bad / mx) * 100}%"></i><i class="ok" style="height:${(d.ok / mx) * 100}%"></i></div><small>${d.d.getDate()}</small></div>`)}</div>`;
  }
  // deliveries: status filter, details, export
  const dRows = (i) => evOf(i).filter((e) => e.status !== "test").sort((a, b) => new Date(b.received_at) - new Date(a.received_at)).filter((e) => has([e.form_name, e.message, e.form_platform]) && pgOk(i, e.form_name));
  function deliveries(i, evAll) {
    const base = dRows(i), C = {}; base.forEach((e) => (C[e.status] = (C[e.status] || 0) + 1));
    const rows = state.ds ? base.filter((e) => e.status === state.ds) : base, chip = { ok: "c-ok", duplicate: "c-pause", skipped: "c-none", error: "c-err" };
    const L = [["", "All", base.length], ["ok", "Captured", C.ok || 0], ["duplicate", "Duplicate", C.duplicate || 0], ["skipped", "Skipped", C.skipped || 0], ["error", "Failed", C.error || 0]];
    return html`<div class="dl-bar"><div class="ft-tabs dl-chips" role="group" aria-label="Filter by result">${L.map(([v, l, n]) => html`<button type="button" class="ft-tab ${state.ds === v ? "active" : ""}" aria-pressed="${state.ds === v}" data-ds="${v}">${l} <span class="ft-n">${n}</span></button>`)}</div>
      <span class="dl-act"><button type="button" class="btn sm" id="dlRefresh"><i data-lucide="refresh-cw"></i>Refresh</button><button type="button" class="btn sm" id="dlExport" ${rows.length ? raw("") : raw("disabled")}><i data-lucide="download"></i>Export CSV</button></span></div>
      ${rows.length ? html`<div class="table-wrap"><table class="mini-t cards"><thead><tr><th>Time</th><th>Result</th><th>Form</th><th>Details</th><th></th></tr></thead><tbody>${rows.slice(0, state.dn).map((e) => html`<tr><td class="nw" data-label="Time">${fmtDate(e.received_at)}</td><td data-label="Result"><span class="chip ${chip[e.status] || "c-none"}">${e.status}</span></td><td data-label="Form" data-wide>${e.form_name || "—"}</td><td data-label="Details" data-wide>${e.message || ""}</td><td>${e.payload ? html`<button type="button" class="btn sm" data-evp="${e.id}">View data</button>` : raw("")}</td></tr>`)}</tbody></table></div>
        ${rows.length > state.dn ? html`<div style="text-align:center;margin-top:10px"><button type="button" class="btn" id="dlMore">Show more (${rows.length - state.dn} left)</button></div>` : raw("")}`
        : base.length ? html`<div class="empty-sm">No deliveries with this result${searching() ? " for your search" : ""}.</div>` : evAll.length && searching() ? noMatch("deliveries") : html`<div class="empty-sm">Nothing received yet.</div>`}`;
  }
  function overview(p, i, s, k) {
    const banner = i.status === "pending"
      ? html`<div class="ban pend"><i data-lucide="hourglass"></i><div><b>Waiting for the first lead</b><small>Finish setup in <a href="#" data-go="settings">Sync Settings</a>, then send a test lead from ${p.name}.</small></div><button class="btn" id="testConn"><i data-lucide="refresh-cw"></i>Test Connection</button></div>`
      : html`<div class="ban ok"><i data-lucide="circle-check"></i><div><b>${k === "pause" ? "Connected, capture is paused" : "Connected to " + p.name}</b><small>${[(i.config || {}).account && p.account + ": " + i.config.account, (i.config || {}).page && p.page + ": " + i.config.page, s.last && "Last lead " + relTime(s.last)].filter(Boolean).join("  |  ") || "Webhook is active"}</small></div><button class="btn" id="testConn"><i data-lucide="refresh-cw"></i>Test Connection</button></div>`;
    const sync = s.erroring ? ["Error", "Check Lead Forms → Recent deliveries", "err"] : !i.auto_capture ? ["Paused", "Auto capture is off", "pause"] : i.status === "pending" ? ["Waiting", "No leads yet", "pend"] : ["Running Automatically", "", "ok"];
    return html`${banner}<div class="tiles4">${[["users", s.total, "Leads Captured"], ["calendar", s.month, "This Month"], ["refresh-cw", s.last ? relTime(s.last) : "—", "Last Sync"], ["circle-check", sync[0], "Sync Status"]].map(([ic, v, l], n) => html`<div class="t4"><i data-lucide="${ic}"></i><div><b class="${n === 3 ? "s-" + sync[2] : ""}">${v}</b><span>${l}</span></div></div>`)}</div>
      ${attention(p, i, s)}${activity(i)}
      <h3 class="sec">Selected Lead Forms (${forms(i).length})</h3>${formsTable(i, 6)}
      <div class="ban auto"><i data-lucide="info"></i><div><b>Auto Lead Capture</b><small>Leads from this integration are created automatically in Keys99 CRM with source, campaign and form details.</small></div>
        <label class="switch"><input type="checkbox" id="auto" ${i.auto_capture ? raw("checked") : raw("")} aria-label="Auto Lead Capture"><span></span></label></div>`;
  }
  // Forms read from Facebook itself (name, status, questions). Filled by "Sync Pages & forms" and by each new lead.
  const srcOf = (f) => state.sources.find((x) => x.kind === "meta_form" && String(x.ref_id) === String(f.form_id));
  const fbTable = (i, rows, total, what, empty) => {
    const pages = new Map(((i.config || {}).pages || []).map((g) => [g.id, g.name])), fs = formStats(i), dup = sharedName(i);
    return !rows.length && total && searching() ? noMatch(what) : rows.length ? html`<div class="table-wrap"><table class="mini-t cards"><thead><tr><th>Form</th><th>Page</th><th>Status</th><th>Project</th><th>Leads (30d)</th><th>Last lead</th><th>Questions</th><th></th></tr></thead><tbody>${rows.map((f) => html`<tr><td data-label="Form" data-wide><b>${f.name || "Form " + f.form_id}</b>${f.name ? "" : html` <small class="muted">(name not available)</small>`}</td>
        <td data-label="Page">${pages.get(f.page_id) || f.page_id || "—"}</td><td data-label="Status">${f.status ? html`<span class="chip ${f.status === "ACTIVE" ? "c-ok" : "c-none"}">${f.status.toLowerCase()}</span>` : "—"}</td>
        <td data-label="Project">${(() => { const s = srcOf(f), p = s && state.projects.find((x) => x.id === s.project_id); return p ? html`<a class="chip c-ok fproj" href="projects.html?q=${encodeURIComponent(p.name)}" title="Leads from this form go to ${p.name}">${p.name}</a> <button class="btn sm" data-fconnect="${f.form_id}">Change</button>` : html`<button class="btn sm outline" data-fconnect="${f.form_id}"><i data-lucide="link"></i>Connect</button>`; })()}</td>
        <td data-label="Leads (30d)">${dup(f) ? html`<span title="Another form has the same name, so its leads cannot be counted separately">—</span>` : (fs.get(norm(f.name)) || {}).n30 || 0}</td><td data-label="Last lead">${!dup(f) && (fs.get(norm(f.name)) || {}).last ? relTime(fs.get(norm(f.name)).last) : "—"}</td>
        <td data-label="Questions">${(f.questions || []).length || "—"}</td><td>${(f.questions || []).length ? html`<button class="btn sm" data-fq="${f.form_id}">View questions</button>` : raw("")}</td></tr>`)}</tbody></table></div>`
      : html`<div class="empty-sm">${empty}</div>`;
  };
  function syncBar(i) {
    const canSync = ((i.config || {}).pages || []).length > 0;
    return html`<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><button class="btn sm gold" id="syncForms"><i data-lucide="refresh-cw"></i>Sync Pages &amp; forms</button><small class="muted" id="syncMsg">${state.syncMsg || (canSync ? "Finds new Pages and reads every lead form, so you never need to open Facebook." : "Finds your Pages and forms. Paste your Facebook token once in Sync Settings first.")}</small></div>
      ${state.formsErr ? html`<div class="ban pend"><i data-lucide="alert-triangle"></i><div><b>Could not load the saved forms</b>${state.formsErr}</div></div>` : raw("")}`;
  }
  function permPanel() {
    const R = state.perm; if (!R) return raw("");
    if (R.error) return html`<div class="ban pend"><i data-lucide="alert-triangle"></i><div><b>Could not check</b>${R.error}</div></div>`;
    const n = R.results.length, val = (r, k) => (r.permissions.find((p) => p.key === k) || {}).has, has = (k) => R.results.filter((r) => val(r, k) === true).length, unk = (k) => R.results.filter((r) => val(r, k) === null || val(r, k) === undefined).length, labels = R.results[0] ? R.results[0].permissions : [];
    const probeErr = new Map(); R.results.forEach((r) => r.probes.filter((p) => !p.ok).forEach((p) => { const k = p.name + " — " + p.error; probeErr.set(k, (probeErr.get(k) || 0) + 1); }));
    const missingAds = (labels.some((p) => p.key === "pages_manage_ads") && has("pages_manage_ads") + unk("pages_manage_ads") < n) || (unk("pages_manage_ads") > 0 && R.results.some((r) => r.probes.some((x) => !x.ok))), expired = R.results.filter((r) => r.expires_at && r.expires_at * 1000 < Date.now() + 3 * 86400000).length, unreadable = R.results.filter((r) => !r.readable).length;
    return html`<div class="perm"><h4>Permission check — ${n} Page${n === 1 ? "" : "s"}</h4>
      <ul class="perm-l">${labels.map((p) => { const cls = unk(p.key) === n ? "unk" : has(p.key) === n ? "ok" : "bad"; return html`<li class="${cls}"><i data-lucide="${cls === "ok" ? "check-circle-2" : cls === "unk" ? "help-circle" : "x-circle"}"></i><span><b>${p.key}</b> <small class="muted">${p.label}</small></span><em>${cls === "unk" ? "can't tell" : has(p.key) + " of " + n}</em></li>`; })}</ul>
      ${labels.length && labels.every((p) => unk(p.key) === n) ? html`<p class="sub">Meta only lets an app developer's login inspect a token's permission list, so it cannot be shown here. What follows is what actually works.</p>` : raw("")}
      ${unreadable ? html`<p class="sub">Meta would not describe ${unreadable} token${unreadable === 1 ? "" : "s"} (they may have expired). Add the Pages again with a fresh token.</p>` : raw("")}
      ${expired ? html`<p class="sub">${expired} token${expired === 1 ? "" : "s"} expire${expired === 1 ? "s" : ""} within 3 days. Use an extended user token when adding Pages.</p>` : raw("")}
      ${probeErr.size ? html`<p class="sub" style="margin-bottom:4px">What Meta answered when we tried:</p><ul class="perm-e">${[...probeErr].map(([k, c]) => html`<li>${k} <small class="muted">(${c} Page${c === 1 ? "" : "s"})</small></li>`)}</ul>` : html`<p class="sub">Reading forms works for all checked Pages.</p>`}
      ${missingAds ? html`<div class="ban pend"><i data-lucide="key-round"></i><div><b>How to fix</b>In the Graph API Explorer add <code>pages_manage_ads</code> (and <code>ads_read</code> for campaign and ad names), generate a user token with all your Pages ticked, press Extend Access Token in the Access Token Debugger, then paste it into “Add Pages” here.</div></div>` : raw("")}</div>`;
  }
  function formsTab(p, i) {
    const meta = p.key === "meta", evAll = evOf(i).filter((e) => e.status !== "test").sort((a, b) => new Date(b.received_at) - new Date(a.received_at));
    const ev = evAll.filter((e) => has([e.form_name, e.message, e.form_platform]) && pgOk(i, e.form_name));
    const allF = meta ? metaFormsOf(i) : [], FM = allF.filter((f) => fbMatch(f, i)), conn = FM.filter((f) => srcOf(f)), non = FM.filter((f) => !srcOf(f));
    const fbNames = new Set(allF.map((f) => norm(f.name))), other = (f) => !meta || !fbNames.has(norm(f.name));
    const seenAll = forms(i).filter(other), seen = seenAll.filter((f) => has([f.name, f.platform]) && pgOk(i, f.name));
    const nAll = (l) => allF.filter((f) => (l === "c" ? srcOf(f) : !srcOf(f))).length;
    const T = (meta ? [["connected", "Connected", conn.length, nAll("c")], ["notconn", "Not connected", non.length, nAll("n")]] : [])
      .concat([["deliveries", "Recent deliveries", ev.length, evAll.length], ["other", meta ? "Other forms" : "Lead forms", seen.length, seenAll.length]]);
    const ids = T.map((t) => t[0]); if (!ids.includes(state.ft)) state.ft = meta ? (nAll("c") || !nAll("n") ? "connected" : "notconn") : "other";
    const cnt = (t) => searching() && t[2] !== t[3] ? t[2] + " of " + t[3] : String(t[3]);
    const cur = T.find((t) => t[0] === state.ft), elsewhere = searching() && !cur[2] ? T.filter((t) => t[0] !== cur[0] && t[2]) : [];
    const chip = { ok: "c-ok", duplicate: "c-pause", skipped: "c-none", error: "c-err" };
    const panel = state.ft === "connected" ? fbTable(i, conn, nAll("c"), "connected forms", "No Facebook forms are connected to a project yet. Open Not connected and press Connect on a form.")
      : state.ft === "notconn" ? html`${non.length ? html`<p class="sub" style="margin-bottom:8px">Leads from these forms get no project until you connect them.</p>` : raw("")}${fbTable(i, non, nAll("n"), "forms that are not connected", allF.length ? "Every Facebook form is connected to a project." : "No forms read yet. Press Sync Pages & forms. If Meta refuses, use Check permissions in Sync Settings to see why.")}`
      : state.ft === "deliveries" ? deliveries(i, evAll)
      : html`${meta ? html`<p class="sub" style="margin-bottom:8px">Forms that sent leads but are not in your Facebook list (for example deleted or from another account).</p>` : raw("")}${formsTable(i, 0, other)}`;
    return html`${meta ? syncBar(i) : raw("")}<div class="ft-tabs" role="tablist" aria-label="Lead form views">${T.map((t) => html`<button type="button" role="tab" class="ft-tab ${state.ft === t[0] ? "active" : ""}" aria-selected="${state.ft === t[0]}" data-ft="${t[0]}">${t[1]} <span class="ft-n">${cnt(t)}</span></button>`)}</div>
      ${elsewhere.length ? html`<p class="sub ft-hint">Matches elsewhere: ${elsewhere.map((t) => html`<a href="#" data-ft="${t[0]}">${t[1]} (${t[2]})</a> `)}</p>` : raw("")}
      <div role="tabpanel">${panel}</div>`;
  }
  function mappingTab(p, i) {
    const m = (i.config || {}).mapping || {};
    return html`<p class="sub" style="margin-bottom:10px">Tell us which field names this platform sends. Your names are tried first, then the built-in ones. Leave blank to use the defaults.</p>
      <div class="table-wrap"><table class="mini-t map-t cards"><thead><tr><th>CRM field</th><th>Field name(s) from ${p.name}</th><th>Built-in names</th></tr></thead><tbody>${FIELDS.map(([f, l]) => html`<tr><td data-label="CRM field" data-wide><b>${l}</b></td><td data-label="Field name(s) from ${p.name}" data-wide><input class="map-in" data-map="${f}" value="${m[f] || ""}" placeholder="e.g. mobile_no, contact" aria-label="${l} source field"></td><td class="muted" data-label="Built-in names" data-wide><small>${BUILTIN[f]}</small></td></tr>`)}</tbody></table></div>
      <button class="btn gold" id="saveMap" style="margin-top:10px"><i data-lucide="check"></i>Save mapping</button>
      <h3 class="sec">Try a sample lead</h3><p class="sub" style="margin-bottom:8px">Paste what ${p.name} sends (JSON). Nothing is saved: we only show how it would be mapped.</p>
      <textarea id="sample" rows="8" spellcheck="false" class="code-ta">${JSON.stringify(p.sample, null, 2)}</textarea><button class="btn" id="runSample" style="margin-top:8px"><i data-lucide="play"></i>Test mapping</button><div id="sampleOut" aria-live="polite"></div>`;
  }
  function settingsTab(p, i) {
    const c = i.config || {}, url = Data.captureUrl(i.id);
    return html`<div class="set-grid">
      <label class="rem">${p.account}<input id="cfgAccount" value="${c.account || ""}" placeholder="Shown on the Overview tab"></label><label class="rem">${p.page}<input id="cfgPage" value="${c.page || ""}" placeholder="Optional"></label>
      <label class="rem full">Default project (used when a lead doesn't name one)<input id="cfgProject" value="${c.default_project || ""}" placeholder="e.g. Shriram Nayra"></label></div>
      <button class="btn gold" id="saveCfg" style="margin-top:10px"><i data-lucide="check"></i>Save settings</button>
      <h3 class="sec">Webhook</h3><div class="copyrow"><input id="whUrl" readonly value="${url}" aria-label="Webhook URL"><button class="btn sm" data-copy-id="whUrl"><i data-lucide="copy"></i>Copy URL</button></div>
      <p class="sub" style="margin:8px 0">The secret was shown once when you connected, and only a hash is stored. Lost it? <button class="auth-link" id="rotate">Generate a new secret</button> (the old one stops working).</p>
      ${p.key === "meta" ? html`<h3 class="sec">Facebook Pages</h3><p class="sub" style="margin-bottom:8px">Needed only for Meta's direct webhook (Meta sends just a lead id; a Page token lets us read the lead). Paste a <b>user</b> access token to add <b>all</b> the Pages you granted at once, or a <b>Page</b> token to add one Page. Tokens are stored privately and never shown again. After a <b>user</b> token is saved once, <b>Sync Pages &amp; forms</b> (Lead Forms tab) finds any new Pages and forms for you, with no need to open Facebook.</p>
        <div class="copyrow" style="margin-bottom:12px"><input id="pageTok" type="password" autocomplete="off" placeholder="Paste a user or Page access token" aria-label="Access token"><button class="btn sm" id="saveTok"><i data-lucide="plus"></i>Add Pages</button></div>
        ${(c.pages || []).length ? html`<div class="row-actions" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"><button class="btn sm gold" id="subAll"><i data-lucide="radio-tower"></i>Subscribe all Pages</button><button class="btn sm" id="chkSubs"><i data-lucide="refresh-cw"></i>Check status</button><button class="btn sm" id="chkPerm"><i data-lucide="shield-check"></i>Check permissions</button></div>
          <small class="muted" id="subMsg" style="display:block;margin-bottom:8px">Meta only sends leads from Pages that are subscribed to your app.</small>
          ${permPanel()}
          <div class="pages">${(c.pages || []).map((g) => { const st = state.subs && state.subs[g.id]; return html`<div class="pg"><i data-lucide="check-circle-2"></i><span><b>${g.name}</b><small class="muted"> ID ${g.id}</small></span>${st ? html`<span class="chip ${st.ok ? "c-ok" : "c-err"}" title="${st.error || ""}">${st.ok ? "Subscribed" : st.error ? "Failed" : "Not subscribed"}</span>` : raw("")}<button class="btn sm red" data-rmpage="${g.id}">Remove</button></div>`; })}</div>` : raw("")}
        ${state.saved.page_access_token ? html`<div class="pg"><i data-lucide="key-round"></i><span><b>Older single token</b><small class="muted"> used for any Page without its own token</small></span><button class="btn sm red" id="clearTok">Remove</button></div>` : raw("")}
        <small class="muted">${(c.pages || []).length ? (c.pages || []).length + " Page" + ((c.pages || []).length === 1 ? "" : "s") + " connected." : "No Pages connected yet."}</small>` : raw("")}
      ${p.key === "meta" ? html`<h3 class="sec">Testing</h3><label class="aa-t" style="align-items:center;gap:12px"><span><b>Accept Meta's test leads</b><small class="muted" style="display:block">Meta's Lead Ads Testing Tool sends dummy data. When this is on, such a lead is saved as "Test Lead (Meta)" with phone 0000000000 so you can see it arrive. Leave it off for real use.</small></span><span class="switch"><input type="checkbox" id="acceptTest" ${c.accept_test_leads ? raw("checked") : raw("")} aria-label="Accept Meta test leads"><span></span></span></label>` : raw("")}
      <h3 class="sec">Danger zone</h3><button class="btn red" id="del"><i data-lucide="trash-2"></i>Delete this integration</button>`;
  }

  // ---------- connect flow ----------
  function steps(p, id, secret) {
    const url = Data.captureUrl(id), field = (label, val, idn) => html`<label class="rem">${label}<span class="copyrow"><input id="${idn}" readonly value="${val}"><button type="button" class="btn sm" data-copy="#${idn}"><i data-lucide="copy"></i>Copy</button></span></label>`;
    const warn = html`<div class="ban pend" style="margin:0 0 12px"><i data-lucide="shield-alert"></i><div><b>Copy the secret now</b><small>It is shown only once. We store only a hash, so it can't be shown again.</small></div></div>`;
    const curl = `curl -X POST '${url}' \\\n  -H 'x-webhook-secret: ${secret}' -H 'content-type: application/json' \\\n  -d '{"name":"Test Lead","mobile":"9876543210","message":"2 BHK"}'`;
    const body = {
      meta: html`<ol class="how"><li><b>Easiest: Zapier / Make / Pabbly.</b> Trigger “New Lead (Facebook Lead Ads)”, action “Webhook → POST”. Use the webhook URL below and add the header <code>x-webhook-secret</code> with the secret. Send the lead's fields as JSON.</li>
        <li><b>Direct from Meta (developer app):</b> in your Meta app → Webhooks → Page → <i>leadgen</i>, set the Callback URL to the <b>Callback URL with secret</b> below and the Verify token to the secret. Then add your Page access token in <b>Sync Settings</b>.</li></ol>${field("Webhook URL", url, "dlgUrl")}${field("Callback URL with secret (for Meta's webhook box)", url + "&s=" + secret, "dlgCb")}${field("Secret / verify token", secret, "dlgSec")}`,
      google: html`<ol class="how"><li>In Google Ads open your lead form asset → <b>Lead delivery option</b> → <b>Webhook integration</b>.</li><li>Paste the <b>Webhook URL</b> and the <b>Key</b> below, then press <b>Send test data</b>.</li></ol>${field("Webhook URL", url, "dlgUrl")}${field("Key", secret, "dlgSec")}`,
      linkedin: html`<ol class="how"><li>LinkedIn can't call a webhook directly. In Zapier or Make use the trigger “New Lead Gen Form Response”.</li><li>Add a “Webhook → POST (JSON)” action with the URL below and the header <code>x-webhook-secret</code> set to the secret.</li></ol>${field("Webhook URL", url, "dlgUrl")}${field("Secret", secret, "dlgSec")}`,
      whatsapp: html`<ol class="how"><li>Meta app → <b>WhatsApp → Configuration → Webhook</b>.</li><li>Callback URL = the <b>Callback URL with secret</b> below (Meta's message deliveries cannot send a header, so the secret travels in the address). Verify token = the secret. Subscribe to <b>messages</b>.</li><li>The first message from a new number becomes a lead (the same number is not added again for 7 days).</li></ol>${field("Callback URL (with secret)", url + "&s=" + secret, "dlgUrl")}${field("Verify token", secret, "dlgSec")}`,
      youtube: html`<ol class="how"><li>YouTube has no lead API. Send leads from your landing page or form tool to the webhook below; they are tagged <b>YouTube</b>.</li><li>Use the header <code>x-webhook-secret</code> with the secret.</li></ol>${field("Webhook URL", url, "dlgUrl")}${field("Secret", secret, "dlgSec")}`,
      website: html`<ol class="how"><li>Send an HTTPS POST (JSON or form data) from your server or form handler with the header <code>x-webhook-secret</code>.</li><li>Don't put the secret in public browser code: anyone could read it and send fake leads. Use a server, a form service, or Zapier/Make.</li></ol>${field("Webhook URL", url, "dlgUrl")}${field("Secret", secret, "dlgSec")}<label class="rem">Example<textarea class="code-ta" rows="4" readonly>${curl}</textarea></label>`,
    }[p.key];
    return html`${warn}${body}`;
  }
  function revealSecret(p, id, secret, title) { showDialog(title, steps(p, id, secret), [["I've copied it", null, "gold"]], true); }

  function guide() {
    showDialog("Integration Guide", html`<p class="sub" style="margin-bottom:10px">Every platform sends leads to a private webhook address. We check its secret, understand each platform's format, skip duplicates, and add the lead to your CRM with its source and form.</p>
      ${PLATS.map((p) => html`<details class="gd"><summary>${icon(p.key, 22)}<b>${p.name}</b></summary><p>${p.long}</p><b>You'll need</b><ul>${p.needs.map((n) => html`<li>${n}</li>`)}</ul></details>`)}
      <details class="gd"><summary><i data-lucide="shield-check"></i><b>Security & duplicates</b></summary><ul><li>Each integration has its own secret. Only a hash is stored, and it is shown once.</li><li>Leads with the same platform lead id, or the same phone number from the same source within 10 minutes (7 days for WhatsApp), are ignored.</li><li>Invalid phone numbers are rejected and listed under Recent deliveries.</li></ul></details>`, [["Close", null]], true);
  }

  // ---------- page ----------
  function draw() {
    render(page, html`<div class="page-head"><div><div class="crumb">Settings <i data-lucide="chevron-right" style="width:14px;height:14px"></i><b>Integrations</b></div><h1>Social Media Integrations</h1>
      <p class="sub">Connect your marketing channels to automatically capture leads into Keys99 CRM.</p></div><button class="btn" id="guide"><i data-lucide="book-open"></i>Integration Guide</button></div>
      ${kpis()}<div class="int-grid">${list()}${detail()}</div>`);
    bind();
  }
  const refresh = async () => { if (await load()) { await loadSecretStatus(); draw(); } };
  async function loadSecretStatus() {
    state.saved = {}; const i = integ(state.sel);
    if (i && state.sel === "meta") { const r = await Data.captureCall(i.id, { action: "secret_status" }); if (r.ok) (r.saved || []).forEach((n) => (state.saved[n] = true)); }
  }
  // wraps a click handler: shows a spinner on the clicked button while it runs, and reports errors
  const guard = (fn) => async (...a) => { const b = a[0] && a[0].currentTarget instanceof HTMLElement && a[0].currentTarget.matches("button") ? a[0].currentTarget : null; if (b) { b.classList.add("busy"); b.setAttribute("aria-busy", "true"); } try { await fn(...a); } catch (e) { alert(e.message); } finally { if (b) { b.classList.remove("busy"); b.removeAttribute("aria-busy"); } } };

  function testResult(p, r) {
    if (!r.ok && !(r.results || []).length) return showDialog("Test failed", html`<div class="ban pend"><i data-lucide="circle-alert"></i><div><b>${r.error || "Something went wrong"}</b></div></div>`);
    const res = (r.results || [])[0] || {}, pv = res.preview;
    showDialog(res.status === "error" ? "Test: needs attention" : "Test connection", html`<div class="ban ${res.status === "error" ? "pend" : "ok"}"><i data-lucide="${res.status === "error" ? "circle-alert" : "circle-check"}"></i><div><b>${res.message || (r.ok ? "OK" : "Failed")}</b><small>No lead was created. This only checks the connection and field mapping.</small></div></div>
      ${pv ? html`<dl class="kv2" style="margin-top:12px">${Object.entries(pv).filter(([, v]) => v).map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>` : raw("")}`);
  }

  function bind() {
    const tl = page.querySelector(".tabs-line"), at = tl && tl.querySelector(".active"); if (tl && at) tl.scrollLeft = at.offsetLeft - (tl.clientWidth - at.offsetWidth) / 2;   // keep the chosen tab visible on a phone
    const $ = (s) => page.querySelector(s), $$ = (s) => page.querySelectorAll(s), p = P(state.sel), i = integ(state.sel);
    $("#guide").onclick = guide;
    $$("[data-sel]").forEach((b) => (b.onclick = async () => { state.sel = b.dataset.sel; state.tab = "overview"; state.q = ""; state.pg = ""; state.ft = ""; state.ds = ""; state.dn = 25; await loadSecretStatus(); draw(); if (matchMedia("(max-width:1000px)").matches) page.querySelector(".int-detail").scrollIntoView({ behavior: "smooth", block: "start" }); }));
    const cn = $("#connect");
    if (cn) cn.onclick = () => showDialog("Connect " + p.name, html`<p>We'll create a private webhook address and secret for ${p.name}. You'll copy them into ${p.name} (or your automation tool) in the next step.</p>`,
      [["Cancel", null], ["Create webhook", async (close) => { const { row, secret } = await Data.createIntegration(p.key); close(); await refresh(); revealSecret(p, row.id, secret, "Connect " + p.name); }, "gold"]]);
    if (!i) return;
    $$("[data-alert]").forEach((b) => (b.onclick = () => { const a = b.dataset.alert; if (a === "errors") { state.tab = "forms"; state.ft = "deliveries"; state.ds = "error"; state.q = ""; state.pg = ""; } else if (a === "unconnected") { state.tab = "forms"; state.ft = "notconn"; } else if (a === "forms") { state.tab = "forms"; state.ft = ""; } else if (a === "settings") state.tab = "settings"; else if (a === "auto") { const t = $("#auto"); if (t) { t.scrollIntoView({ block: "center" }); t.focus(); } return; } else if (a === "test") { const t = $("#testConn"); if (t) t.click(); else { state.tab = "mapping"; } if (t) return; } draw(); }));
    $$("[data-ds]").forEach((b) => (b.onclick = () => { state.ds = b.dataset.ds; state.dn = 25; draw(); }));
    $$("[data-evp]").forEach((b) => (b.onclick = () => { const e = state.events.find((x) => String(x.id) === b.dataset.evp); if (e) showDialog("Delivery details", html`<p class="sub" style="margin-bottom:8px">${fmtDate(e.received_at)} · ${e.status}${e.message ? " · " + e.message : ""}</p><pre class="code-ta ev-pre">${JSON.stringify(e.payload, null, 2)}</pre>`, [["Close", null]]); }));
    const dm = $("#dlMore"); if (dm) dm.onclick = () => { state.dn += 25; draw(); };
    const dr = $("#dlRefresh"); if (dr) dr.onclick = guard(async () => { await load(); draw(); toast("Deliveries refreshed"); });
    const dx = $("#dlExport"); if (dx) dx.onclick = () => { const rows = dRows(i).filter((e) => !state.ds || e.status === state.ds); downloadCsv(p.key + "-deliveries.csv", ["Time", "Result", "Form", "Platform", "Details"], rows.map((e) => [new Date(e.received_at).toLocaleString(), e.status, e.form_name || "", e.form_platform || "", e.message || ""])); toast(rows.length + " deliveries exported"); };
    $$("[data-ft]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); state.ft = b.dataset.ft; draw(); }));
    const ftl = $(".ft-tabs"); if (ftl) ftl.onkeydown = (e) => { if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return; const bs = [...ftl.querySelectorAll("[data-ft]")], k = bs.findIndex((x) => x.dataset.ft === state.ft); const n = bs[(k + (e.key === "ArrowRight" ? 1 : bs.length - 1)) % bs.length]; state.ft = n.dataset.ft; draw(); const nb = $(`[data-ft="${state.ft}"]`); if (nb) nb.focus(); };
    $$("[data-tab]").forEach((b) => (b.onclick = async () => { state.tab = b.dataset.tab; draw(); }));
    // search: Search button / Enter open the Lead Forms tab with the result; on that tab it also filters as you type
    const iq = $("#intQ"), ipg = $("#intPg");
    const run = (keepFocus) => { state.q = iq.value; state.tab = "forms"; draw(); if (keepFocus) { const n = $("#intQ"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } } };
    if (iq) { $("#intSearch").onclick = () => run(false); iq.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); run(true); } }; iq.oninput = () => { if (state.tab === "forms") run(true); }; }
    if (ipg) ipg.onchange = () => { state.pg = ipg.value; state.q = iq.value; state.tab = "forms"; draw(); };
    $$("[data-clearsearch]").forEach((b) => (b.onclick = () => { state.q = ""; state.pg = ""; draw(); const n = $("#intQ"); if (n) n.focus(); }));
    $$("[data-go]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); state.tab = a.dataset.go; draw(); }));
    const tc = $("#testConn"); if (tc) tc.onclick = guard(async () => { tc.disabled = true; testResult(p, await Data.captureCall(i.id, { test: true, body: p.sample })); tc.disabled = false; await refresh(); });
    const au = $("#auto"); if (au) au.onchange = guard(async () => { await Data.updateIntegration(i.id, { auto_capture: au.checked }); toast(au.checked ? "Auto Lead Capture on" : "Auto Lead Capture off"); await refresh(); });
    $("#more").onclick = (e) => popMenu(e.currentTarget, [
      [i.auto_capture ? "Pause lead capture" : "Resume lead capture", i.auto_capture ? "pause" : "play", guard(async () => { await Data.updateIntegration(i.id, { auto_capture: !i.auto_capture }); await refresh(); })],
      ["Generate new secret", "key-round", () => rotate(p, i)], ["Delete integration", "trash-2", () => remove(p, i), true]]);
    const sm = $("#saveMap"); if (sm) sm.onclick = guard(async () => {
      const mapping = {}; $$("[data-map]").forEach((x) => { if (x.value.trim()) mapping[x.dataset.map] = x.value.trim().slice(0, 200); });
      await Data.updateIntegration(i.id, { config: { ...(i.config || {}), mapping } }); toast("Mapping saved"); await refresh();
    });
    const rs = $("#runSample"); if (rs) rs.onclick = guard(async () => {
      const out = $("#sampleOut"); let body; try { body = JSON.parse($("#sample").value); } catch { out.innerHTML = '<div class="ban pend"><b>That is not valid JSON.</b></div>'; return; }
      const mapping = {}; $$("[data-map]").forEach((x) => { if (x.value.trim()) mapping[x.dataset.map] = x.value.trim(); });
      await Data.updateIntegration(i.id, { config: { ...(i.config || {}), mapping } }); Object.assign(i, { config: { ...(i.config || {}), mapping } });
      const r = await Data.captureCall(i.id, { test: true, body }), res = (r.results || [])[0] || {};
      render(out, html`<div class="ban ${res.status === "test" || res.status === "skipped" ? "ok" : "pend"}" style="margin-top:10px"><i data-lucide="${res.status === "test" ? "circle-check" : "circle-alert"}"></i><div><b>${res.message || r.error || "No result"}</b></div></div>${res.preview ? html`<dl class="kv2" style="margin-top:10px">${Object.entries(res.preview).filter(([, v]) => v).map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>` : raw("")}`);
    });
    const accEl = $("#acceptTest"); if (accEl) accEl.onchange = guard(async () => { try { await Data.updateIntegration(i.id, { config: { ...(integ(state.sel).config || {}), accept_test_leads: accEl.checked } }); toast(accEl.checked ? "Meta test leads will be accepted" : "Meta test leads are off"); await refresh(); } catch (e) { accEl.checked = !accEl.checked; throw e; } });
    const sc = $("#saveCfg"); if (sc) sc.onclick = guard(async () => { await Data.updateIntegration(i.id, { config: { ...(i.config || {}), account: $("#cfgAccount").value.trim(), page: $("#cfgPage").value.trim(), default_project: $("#cfgProject").value.trim() } }); toast("Settings saved"); await refresh(); });
    $$("[data-copy-id]").forEach((b) => (b.onclick = () => copyText($("#" + b.dataset.copyId).value, "Webhook URL copied")));
    const ro = $("#rotate"); if (ro) ro.onclick = () => rotate(p, i);
    const st = $("#saveTok"); if (st) st.onclick = guard(async () => { const v = $("#pageTok").value.trim(); st.disabled = true; try { const r = await Data.captureCall(i.id, { action: "set_secret", body: { value: v } }); if (!r.ok) throw new Error(r.error || "Could not save the token"); $("#pageTok").value = ""; toast((r.pages || []).length === 1 ? "Connected: " + r.pages[0].name : (r.pages || []).length + " Pages connected"); await refresh(); } finally { st.disabled = false; } });
    const runSubs = (action) => guard(async () => {
      const b = $(action === "subscribe_pages" ? "#subAll" : "#chkSubs"), msg = $("#subMsg"); b.disabled = true; msg.textContent = action === "subscribe_pages" ? "Subscribing your Pages…" : "Checking your Pages…";
      try {
        const r = await Data.captureCall(i.id, { action, body: {} }); if (!r.ok) throw new Error(r.error || "Could not reach Meta");
        state.subs = state.subs || {}; (r.results || []).forEach((x) => (state.subs[x.id] = { ok: action === "subscribe_pages" ? x.ok : x.subscribed, error: x.error || "" }));
        const res = r.results || [], good = res.filter((x) => (action === "subscribe_pages" ? x.ok : x.subscribed)).length, bad = res.filter((x) => x.error).length;
        draw(); const m2 = $("#subMsg"); if (m2) m2.textContent = (action === "subscribe_pages" ? good + " of " + res.length + " Pages subscribed." : good + " of " + res.length + " Pages are subscribed.") + (bad ? " " + bad + " could not be reached (hover a Failed tag for the reason)." : "");
      } finally { const bb = $("#subAll"); if (bb) bb.disabled = false; }
    });
    const cp = $("#chkPerm"); if (cp) cp.onclick = guard(async () => { cp.disabled = true; const m = $("#subMsg"); if (m) m.textContent = "Checking each Page's token with Meta…"; try { const r = await Data.captureCall(i.id, { action: "token_check", body: {} }); state.perm = r.ok ? { results: r.results || [] } : { error: r.error || "Could not reach Meta" }; } finally { draw(); } });
    const sf = $("#syncForms"); if (sf) sf.onclick = guard(async () => {
      sf.disabled = true; const m = $("#syncMsg"), say = (t) => { if (m) m.textContent = t; }; let note = "", added = [];
      try {
        say("Looking for new Pages on Facebook…");
        const pr = await Data.captureCall(i.id, { action: "sync_pages", body: {} });
        if (pr.ok) { added = pr.added || []; if ((pr.failed || []).length) note = " " + pr.failed.length + " new Page" + (pr.failed.length === 1 ? "" : "s") + " could not be subscribed (" + pr.failed[0].name + ": " + pr.failed[0].error + "). Use Subscribe all Pages in Sync Settings; leads from them will not arrive until then."; } else if (pr.code === "no_user_token" || pr.code === "token_rejected") note = " " + pr.error; else if (!(i.config && (i.config.pages || []).length)) throw new Error(pr.error || "Could not reach Meta");
        if (added.length) await load();
        say("Reading forms from Facebook… this can take a minute.");
        const before = new Set(state.metaForms.map((f) => f.form_id)), r = await Data.captureCall(i.id, { action: "sync_forms", body: {} });
        if (!r.ok) throw new Error(r.error || (note ? note.trim() : "Could not reach Meta"));
        state.metaForms = await Data.getMetaForms();
        const newForms = state.metaForms.filter((f) => !before.has(f.form_id)).length, pn = (n, w) => n + " " + w + (n === 1 ? "" : "s");
        state.syncMsg = (added.length ? pn(added.length, "new Page") + " added (" + added.slice(0, 3).map((x) => x.name).join(", ") + (added.length > 3 ? "…" : "") + "), " : "") + pn(newForms, "new form") + " found; " + pn(r.forms, "form") + " on " + pn(r.pages, "Page") + " in total." + ((r.errors || []).length ? " Meta refused: " + r.errors[0].error + (r.errors.length > 1 ? " (+" + (r.errors.length - 1) + " more)" : "") : "") + note;
        toast(added.length || newForms ? "Synced: " + pn(added.length, "new Page") + ", " + pn(newForms, "new form") : "Already up to date");
      } catch (e) { state.syncMsg = (e && e.message) || "Sync failed"; } finally { draw(); }
    });
    document.querySelectorAll("[data-fconnect]").forEach((b) => (b.onclick = () => {
      const f = state.metaForms.find((x) => x.form_id === b.dataset.fconnect); if (!f) return;
      if (!state.projects.length) return showDialog("Register a project first", html`<p>Forms are connected to projects you have added. Add one on the <a href="projects.html">Projects page</a>, then come back here.</p>`);
      const s = state.sources.find((x) => x.kind === "meta_form" && String(x.ref_id) === String(f.form_id)), cur = s && state.projects.find((x) => x.id === s.project_id);
      openModal("Connect “" + (f.name || f.form_id) + "”", html`<div class="form"><p class="sub full" style="margin:0">Every new lead from this form gets the chosen project, so it goes to that project's team.</p>${selectField("Project *", "project", ["", ...state.projects.map((p) => p.name).sort()], cur ? cur.name : "", "full")}</div>`,
        async (v) => { const p = state.projects.find((x) => x.name === v.project); if (!p) throw new Error("Choose a project"); await Data.connectSources(p.id, [{ kind: "meta_form", ref_id: f.form_id, label: f.name }]); toast("Connected to " + p.name); await refresh(); }, "Connect");
    }));
    document.querySelectorAll("[data-fq]").forEach((b) => (b.onclick = () => { const f = state.metaForms.find((x) => x.form_id === b.dataset.fq); if (f) showDialog(f.name || "Form " + f.form_id, html`<p class="sub">${f.status ? "Status: " + f.status.toLowerCase() + " · " : ""}${f.locale ? f.locale + " · " : ""}${f.leads_count != null ? f.leads_count + " leads" : ""}</p><ol class="fq">${(f.questions || []).map((q) => html`<li><b>${q.label || q.key}</b><small class="muted"> ${q.type || ""}</small></li>`)}</ol>`); }));
    const sa = $("#subAll"); if (sa) sa.onclick = runSubs("subscribe_pages"); const cs = $("#chkSubs"); if (cs) cs.onclick = runSubs("page_status");
    document.querySelectorAll("[data-rmpage]").forEach((b) => (b.onclick = guard(async () => { if (!confirm("Remove this Page? Its leads will stop being captured.")) return; await Data.captureCall(i.id, { action: "clear_secret", body: { page_id: b.dataset.rmpage } }); toast("Page removed"); await refresh(); })));
    const ct = $("#clearTok"); if (ct) ct.onclick = guard(async () => { if (!confirm("Remove the saved page access token?")) return; await Data.captureCall(i.id, { action: "clear_secret" }); toast("Token removed"); await refresh(); });
    const dl = $("#del"); if (dl) dl.onclick = () => remove(p, i);
  }
  function rotate(p, i) { showDialog("Generate a new secret?", html`<p>The current secret stops working immediately. You'll need to paste the new one into ${p.name} (or your automation tool).</p>`, [["Cancel", null], ["Generate new secret", async (close) => { const s = await Data.rotateSecret(i.id); close(); revealSecret(p, i.id, s, "New secret for " + p.name); }, "gold"]]); }
  function remove(p, i) { showDialog("Delete " + p.name + "?", html`<p>The webhook stops accepting leads and its delivery history is deleted. Leads already captured stay in the CRM.</p>`, [["Cancel", null], ["Delete integration", async (close) => { await Data.deleteIntegration(i.id); close(); toast("Integration deleted"); state.tab = "overview"; await refresh(); }, "red"]]); }

  document.getElementById("globalSearch").onkeydown = (e) => { if (e.key === "Enter" && e.target.value.trim()) location.href = "leads.html?q=" + encodeURIComponent(e.target.value.trim()); };
  if (!(await load())) return;
  await loadSecretStatus(); draw();
})();
