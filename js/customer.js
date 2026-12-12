(async function () {
  const page = await mountShell("customer");
  if (!page) return;
  const id = new URLSearchParams(location.search).get("id");
  const ORDER = PIPELINE;
  const kv = (rows) => html`<dl class="kv2">${rows.map(([k, v]) => html`<dt>${k}</dt><dd>${v || "—"}</dd>`)}</dl>`;
  const title = (icon, text, extra) => html`<div class="ch"><i data-lucide="${icon}"></i><h3>${text}</h3>${extra ? html`<div style="margin-left:auto">${extra}</div>` : raw("")}</div>`;
  const state = { tab: "Overview", ph: { status: "idle", files: new Map(), urls: {}, err: "" } };     // ph: the photos of this customer's visits, loaded when the Site Visits tab opens
  let lead, cust, partners = [];
  const partnerLabel = (id) => { const p = partners.find((x) => x.id === id); return p ? p.name + (p.firm ? " · " + p.firm : "") : "Partner #" + id; };

  async function load() {
    try {
      lead = await Data.getLead(id);
      if (!lead) { page.innerHTML = '<div class="card empty">Customer not found. <a href="leads.html" class="brand-t">Back to leads</a></div>'; return false; }
      cust = await Data.getCustomer(lead); partners = await Data.partnersCached();
      return true;
    } catch (e) { page.innerHTML = '<div class="card empty">Could not load customer: ' + esc(e.message) + "</div>"; return false; }
  }
  if (!(await load())) return;

  // ---- site-visit photos shown under each visit (loaded when the Site Visits tab opens) ----
  async function loadPhotos() {
    const ph = state.ph = { status: "loading", files: new Map(), urls: {}, err: "" };
    draw();     // shows "Loading photos…"
    try {
      const rows = await Promise.all(cust.visits.map(async (v) => [v.id, (await Data.listVisitFiles(v.id)).filter((f) => /^image\//.test(f.type))]));
      const paths = rows.flatMap(([, fs]) => fs.map((f) => f.path));
      ph.urls = await Data.signedUrls(paths); rows.forEach(([vid, fs]) => ph.files.set(vid, fs)); ph.status = "ready";
    } catch (e) { ph.status = "error"; ph.err = e.message || "Photos could not be loaded."; }
    if (state.ph === ph && state.tab === "Site Visits") draw();
  }
  // the visit's photos grouped by project (untagged uploads under "Other photos"), as [[heading, [file]]]
  function photoGroups(v) {
    const tags = v.project_photos || {}, g = new Map();
    (state.ph.files.get(v.id) || []).forEach((f) => { const k = tags[f.path] || ""; if (!g.has(k)) g.set(k, []); g.get(k).push(f); });
    return [...g].sort((a, b) => (a[0] ? 0 : 1) - (b[0] ? 0 : 1));
  }
  function visitPhotos(v) {
    const groups = photoGroups(v); if (!groups.length) return raw("");
    return html`<div class="svp">${groups.map(([k, fs]) => html`<div class="ph-h"><i data-lucide="image"></i><b>${k || "Other photos"} (${fs.length})</b></div><div class="photos">${fs.map((f) => html`<a href="${state.ph.urls[f.path] || "#"}" class="ph" data-lb="${f.path}" data-v="${v.id}" title="${f.name}" target="_blank" rel="noopener"><img src="${state.ph.urls[f.path] || ""}" alt="${(k || v.project || "Site visit") + " photo"}" loading="lazy"></a>`)}</div>`)}</div>`;
  }
  // a simple full-screen viewer: previous / next / Esc, focus kept inside, focus returned on close
  function openLightbox(items, at, opener) {
    let i = at;
    const ov = document.createElement("div"); ov.className = "lb"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Site visit photos");
    ov.innerHTML = '<button type="button" class="lb-x" aria-label="Close">×</button><button type="button" class="lb-p" aria-label="Previous photo">‹</button><figure><img alt=""><figcaption></figcaption></figure><button type="button" class="lb-n" aria-label="Next photo">›</button>';
    const img = ov.querySelector("img"), cap = ov.querySelector("figcaption"), btns = [...ov.querySelectorAll("button")];
    const show = () => { img.src = items[i].url; img.alt = items[i].caption; cap.textContent = items[i].caption + " · " + (i + 1) + " of " + items.length; ov.querySelector(".lb-p").hidden = ov.querySelector(".lb-n").hidden = items.length < 2; };
    const close = () => { document.removeEventListener("keydown", key, true); ov.remove(); if (opener && opener.focus) opener.focus(); };
    const step = (d) => { i = (i + d + items.length) % items.length; show(); };
    const key = (e) => {
      if (e.key === "Escape") { e.preventDefault(); close(); } else if (e.key === "ArrowLeft") step(-1); else if (e.key === "ArrowRight") step(1);
      else if (e.key === "Tab") { const vis = btns.filter((b) => !b.hidden), k = vis.indexOf(document.activeElement); e.preventDefault(); vis[(k + (e.shiftKey ? -1 : 1) + vis.length) % vis.length].focus(); }
    };
    ov.querySelector(".lb-x").onclick = close; ov.querySelector(".lb-p").onclick = () => step(-1); ov.querySelector(".lb-n").onclick = () => step(1);
    ov.addEventListener("mousedown", (e) => { if (e.target === ov) close(); });
    document.body.appendChild(ov); document.addEventListener("keydown", key, true); show(); ov.querySelector(".lb-x").focus();
  }

  function projects() {
    const m = new Map();
    cust.related.forEach((r) => { if (r.project && !m.has(r.project)) m.set(r.project, r.developer); });
    return [...m].map(([name, dev]) => {
      const booked = cust.bookings.some((b) => b.project === name), visited = cust.visits.some((v) => v.project === name && v.status === "Completed");
      return [name, dev, booked ? "Booked" : visited ? "Site Visited" : "Enquired"];
    });
  }

  function draw() {
    const tl = buildTimeline(cust), projs = projects(), deal = cust.bookings[0], expected = cust.bookings.reduce((t, b) => t + Number(b.commission_amount), 0);
    const cur = ORDER.indexOf(lead.status), done = () => load().then((ok) => ok && draw());
    const stats = [[tl.length, "Total Interactions", "users"], [cust.visits.length, "Site Visits", "calendar-check"], [cust.bookings.length, "Deal / Booking", "handshake"], [fmtMoney(expected), "Expected Commission", "coins"]];
    const tabs = [["Overview", "Overview"], ["Interactions", "Interactions (" + tl.length + ")"], ["Site Visits", "Site Visits (" + cust.visits.length + ")"], ["Deals", "Deals & Bookings (" + cust.bookings.length + ")"], ["Documents", "Documents"], ["Notes", "Notes"]];

    const dealCard = html`${title("handshake", "Deal / Booking Summary")}${deal ? kv([["Project", deal.project], ...(deal.configuration ? [["Configuration", deal.configuration]] : []), ...(deal.flat_no ? [["Wing / Flat", (deal.wing_no ? "Wing " + deal.wing_no + " · " : "") + "Flat " + deal.flat_no]] : []), ...(deal.closing_manager_name || deal.closing_manager_mobile ? [["Closing manager", raw(esc(deal.closing_manager_name || "") + (deal.closing_manager_mobile ? ` <a href="tel:${esc(deal.closing_manager_mobile)}">${esc(deal.closing_manager_mobile)}</a>` : ""))]] : []), ["Booking Date", fmtDayTime(bookingTs(deal))], ["Agreement Value", fmtMoney(deal.booking_value)], ...(Number(deal.booking_amount) ? [["Booking Amount", fmtMoney(deal.booking_amount)]] : []),
      ["Agreement Rate", deal.agreement_rate + "%"], ["Commission", fmtMoney(deal.commission_amount)], ["Commission Status", raw(`<span class="badge b-${esc(deal.commission_status)}">${esc(deal.commission_status)}</span>`)]]) : html`<div class="empty-sm">No booking yet. Use “Convert to Deal” when this lead books.</div>`}`;

    const overview = html`<div class="cols">
      <div class="col">
        <section class="card p">${title("user", "Customer Details")}${kv([["Customer ID", lead.id], ["Name", lead.name], ["Mobile", lead.mobile], ["Email", lead.email], ["Location", lead.location],
          ["Assigned Agent", lead.agent || html`<span class="un-chip"><i data-lucide="user-x"></i>Unassigned</span>`], ["Created On", fmtDay(lead.createdAt) + " · " + fmtTime(lead.createdAt)], ["Lead Source", sourceChip(lead)], ...(lead.partnerId ? [["Channel Partner", partnerLabel(lead.partnerId)]] : []), ["Enquiries", cust.related.length]])}</section>
        ${(sourceRows(lead).length || (lead.src && lead.src.answers.length)) ? html`<section class="card p">${title("clipboard-list", "Enquiry Details")}${enquiryDetails(lead, "ed-flat")}</section>` : raw("")}
        <section class="card p">${title("building-2", "Interested Projects (" + projs.length + ")")}
          ${projs.length ? projs.map(([n, dev, st]) => html`<div class="proj"><div class="thumb">${buildingSvg()}</div><div class="t"><b>${n}</b>${dev ? "By " + dev : ""}</div><span class="chip c-${slug(st)}">${st}</span></div>`) : html`<div class="empty-sm">No project recorded.</div>`}</section>
      </div>
      <div class="col">
        <section class="card p">${title("target", "Requirement & Preferences", html`<button class="icon-btn" id="editBtn2" aria-label="Edit"><i data-lucide="pencil" class="muted" style="width:15px"></i></button>`)}
          ${kv([["Requirement", lead.requirement], ["Property Type", lead.propertyType], ["Preferred Location", lead.location], ["Budget Range", lead.budget], ["Preferred BHK", lead.bhk], ["Project", lead.project], ["Developer", lead.developer]])}</section>
        <section class="card p">${title("zap", "Current Status & Next Action")}<dl class="kv2" style="grid-template-columns:110px 1fr;align-items:center">
          <dt>Lead Status</dt><dd><select class="select" id="statusSel" style="width:100%" ${isStageLocked(lead) ? raw('title="Booked leads can only be cancelled or moved to Post Sale"') : raw("")}>${stageChoices(lead).map((s) => html`<option ${s === lead.status ? raw("selected") : raw("")}>${s}</option>`)}</select></dd>
          <dt>Next Follow-up</dt><dd class="row"><i data-lucide="calendar" style="width:14px"></i>${lead.followUpTs ? lead.followUp : "Not scheduled"}<button class="icon-btn" id="followBtn" aria-label="Schedule follow-up" style="margin-left:auto"><i data-lucide="pencil" class="muted" style="width:13px"></i></button></dd>
          ${lead.status === "Spam" ? html`<dt>Spam reason</dt><dd>${lead.lostReason || "—"}</dd>` : raw("")}</dl></section>
        <section class="card p">${dealCard}</section>
      </div>
      <section class="card p">${title("bell", "Activity Timeline")}${timelineList(tl.slice(0, 8))}</section></div>`;

    const other = {
      Interactions: html`<section class="card p">${title("bell", "All Interactions")}${timelineList(tl)}</section>`,
      "Site Visits": html`<section class="card p">${title("calendar-check", "Site Visits", html`<button class="btn sm" id="visitBtn2"><i data-lucide="plus" style="width:13px"></i>Schedule</button>`)}${cust.visits.length ? html`<ul class="list">${cust.visits.map((v) => html`<li><div class="grow sv-info"><b>${v.project || "—"}</b><small>${fmtDate(v.visit_at)}</small>${(v.other_projects || []).length ? html`<small>Also visited: ${v.other_projects.join(", ")}</small>` : raw("")}${photoSummary(v) ? html`<small>Photos: ${photoSummary(v)}</small>` : raw("")}</div><span class="badge b-${v.status}">${v.status}</span>${visitPhotos(v)}</li>`)}</ul>${state.ph.status === "loading" ? html`<div class="empty-sm">Loading photos…</div>` : state.ph.status === "error" ? html`<div class="empty-sm">Photos are unavailable right now: ${state.ph.err}</div>` : raw("")}` : html`<div class="empty-sm">No site visits yet.</div>`}</section>`,
      Deals: html`<section class="card p">${title("handshake", "Deals & Bookings")}${cust.bookings.length ? html`<table class="mini-t"><thead><tr><th>Project</th><th>Flat</th><th>Date</th><th>Agreement value</th><th>Booking amount</th><th>Rate</th><th>Commission</th><th>Status</th></tr></thead><tbody>${cust.bookings.map((b) => html`<tr><td>${b.project}</td><td>${(b.wing_no ? b.wing_no + "-" : "") + (b.flat_no || "—")}</td><td>${fmtDayTime(bookingTs(b))}</td><td>${fmtMoney(b.booking_value)}</td><td>${Number(b.booking_amount) ? fmtMoney(b.booking_amount) : "—"}</td><td>${b.agreement_rate}%</td><td>${fmtMoney(b.commission_amount)}</td><td>${b.commission_status}</td></tr>`)}</tbody></table>` : html`<div class="empty-sm">No bookings yet.</div>`}</section>`,
      Documents: html`<section class="card p">${title("file-text", "Documents")}<div class="empty-sm">Document uploads are not set up yet.</div></section>`,
      Notes: html`<section class="card p">${title("sticky-note", "Notes", html`<button class="btn sm" id="noteBtn2"><i data-lucide="plus" style="width:13px"></i>Add Note</button>`)}${lead.notes ? html`<p style="margin-bottom:12px">${lead.notes}</p>` : raw("")}${lead.acts.filter((a) => a.title === "Note").length ? html`<ul class="list">${[...lead.acts].filter((a) => a.title === "Note").reverse().map((a) => html`<li><div class="grow"><b style="font-weight:500">${a.description}</b><small>${fmtDate(a.at)}${a.by ? " • " + a.by : ""}</small></div></li>`)}</ul>` : html`<div class="empty-sm">No notes yet.</div>`}</section>`,
    };

    render(page, html`
      <div class="page-head"><div><div class="crumb">Customers <i data-lucide="chevron-right" style="width:14px;height:14px"></i><b>${lead.name}</b></div><h1>Customer Profile</h1>
        <p class="sub">Complete customer view with requirements, interactions, site visits and deal history.</p></div>
        <div class="btns"><a class="btn brand" href="leads.html"><i data-lucide="arrow-left"></i>Back</a><button class="btn" id="editBtn"><i data-lucide="pencil"></i>Edit Profile</button><button class="btn" id="transferBtn"><i data-lucide="send"></i>Transfer</button>
          <button class="btn gold" id="dealBtn"><i data-lucide="handshake"></i>Convert to Deal</button><button class="btn" id="visitBtn"><i data-lucide="calendar"></i>Schedule Visit</button></div></div>
      <div class="top-row">
        <section class="card p id-card">${avatar(lead.name, 110)}<div class="info"><div class="row" style="flex-wrap:wrap"><h2>${lead.name}</h2><span class="st-prio">${badge(lead.status)}${priorityChip(lead)}</span></div>
          <div class="row"><i data-lucide="phone" class="brand-t" style="width:15px"></i><a href="${telHref(lead.mobile)}" data-lead="${lead.dbId}">${lead.mobile}</a><a href="${waHref(lead.mobile)}" data-lead="${lead.dbId}" target="_blank" rel="noopener" aria-label="WhatsApp"><i data-lucide="message-circle" class="wa-t"></i></a><button type="button" class="icon-btn" id="waTpl" aria-label="WhatsApp message templates" title="WhatsApp templates"><i data-lucide="message-square-text" style="width:15px"></i></button></div>
          ${lead.email ? html`<div class="row"><i data-lucide="mail" class="brand-t" style="width:15px"></i>${lead.email}</div>` : raw("")}
          ${lead.location ? html`<div class="row"><i data-lucide="map-pin" class="brand-t" style="width:15px"></i>${lead.location}</div>` : raw("")}</div></section>
        <section class="card p"><div class="stats">${stats.map(([v, l, ic]) => html`<div class="stat"><i data-lucide="${ic}"></i><div><b>${v}</b><span>${l}</span></div></div>`)}</div>
          <div class="stepper">${ORDER.map((s, i) => html`<div class="s ${i < cur ? "done" : i === cur ? "cur" : ""}"><div class="c">${i <= cur ? raw('<i data-lucide="check"></i>') : ""}</div><span>${s}</span></div>`)}</div></section>
      </div>
      <div class="card tabs-box">${tabs.map(([k, label]) => html`<button data-tab="${k}" class="${k === state.tab ? "active" : ""}">${label}</button>`)}</div>
      ${state.tab === "Overview" ? overview : other[state.tab]}
      <section class="card outcome"><i data-lucide="flag"></i><div><h3>Lead Outcome</h3><small class="muted">Update final status for this lead.</small></div>
        <button class="btn green" id="keep"><i data-lucide="check"></i>Keep Active</button><button class="btn amber" id="reopen"><i data-lucide="refresh-cw"></i>Reopen Lead</button>
        <button class="btn red" id="spam"><i data-lucide="ban"></i>Mark as Spam</button>
        ${lead.status === "Spam" ? html`<div class="lr"><label>Spam reason</label><b>${lead.lostReason || "—"}</b></div>` : raw("")}</section>`);

    const on = (sel, fn) => { const el = page.querySelector(sel); if (el) el.onclick = fn; };
    page.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { state.tab = b.dataset.tab; if (b.dataset.tab === "Site Visits") state.ph.status = "idle"; draw(); }));     // opening the tab reloads the photos
    page.querySelectorAll("a[data-lb]").forEach((a) => (a.onclick = (e) => {
      const all = [...page.querySelectorAll("a[data-lb]")], items = all.map((x) => { const vv = cust.visits.find((q) => String(q.id) === x.dataset.v) || {}; return { url: x.getAttribute("href"), caption: (x.querySelector("img").alt || "Site visit photo") + (vv.visit_at ? " · " + fmtDate(vv.visit_at) : "") }; });
      if (!items[all.indexOf(a)].url || items[all.indexOf(a)].url === "#") return;     // no link: let the browser do its default
      e.preventDefault(); openLightbox(items, all.indexOf(a), a);
    }));
    if (state.tab === "Site Visits" && state.ph.status === "idle") loadPhotos();
    on("#transferBtn", () => openTransfer(lead, async (n) => { if (window.ME && window.ME.role === "employee" && n) location.href = "leads.html"; else await done(); }));
    on("#editBtn", () => openEditLead(lead, done)); on("#editBtn2", () => openEditLead(lead, done)); on("#followBtn", () => openFollowUp(lead, done)); on("#waTpl", () => openWhatsApp(lead));
    on("#dealBtn", () => openBooking(lead, done)); on("#visitBtn", () => openSiteVisit(lead, done)); on("#visitBtn2", () => openSiteVisit(lead, done)); on("#noteBtn2", () => openNote(lead, done));
    on("#keep", () => toast("Lead stays active")); on("#spam", () => (canMoveStage(lead, "Spam") ? openSpam(lead, done) : toast(LOCK_MSG)));
    on("#reopen", async () => { if (lead.status !== "Spam") return toast("Lead is already active"); await Data.updateLead(lead.dbId, { status: "New Leads", lostReason: "" }); toast("Lead reopened"); done(); });
    const ss = page.querySelector("#statusSel");
    if (ss) ss.onchange = async () => {
      const to = ss.value, from = lead.status;
      if (to === from) return;
      if (needsReason(to)) { ss.value = from; if (ss._dd) ss._dd.refresh(); return (to === "Spam" ? openSpam : openCancelBooking)(lead, done); }    // asks the reason first; the select stays on the old value until it is saved
      if (needsVisitDetails(lead, to)) { ss.value = from; if (ss._dd) ss._dd.refresh(); return openVisitStage(lead, to, done); }     // visit date/time (and projects, photos) first
      if (needsBookingDetails(from, to)) { ss.value = from; if (ss._dd) ss._dd.refresh(); return openBooking(lead, done); }     // booking details first; the select stays on the old stage until they are saved
      try { await Data.updateLead(lead.dbId, { status: to, ...(needsReason(from) ? { lostReason: "" } : {}) }); toast("Status updated"); done(); } catch (e) { ss.value = from; if (ss._dd) ss._dd.refresh(); alert("Could not update: " + e.message); }
    };
  }
  draw();
  Data.onRemote(() => load().then((ok) => { if (ok) { state.ph.status = "idle"; draw(); } }));
})();
