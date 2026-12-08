// Post Sales section: from a confirmed booking to agreement, payment and brokerage closure.
// Seven pages share this script (body data-ps tells which one). They are built one by one; for now each page shows its place in the section and what it will track.
(async function () {
  const key = document.body.dataset.ps, PAGES = {
    pipeline: { title: "Post Sales Pipeline", sub: "Track customer journey from booking to agreement, payment and brokerage closure.", icon: "filter",
      will: ["Every lead moved to Post Sale, with its status: Draft pending, Draft shared, Agreement schedule, Agreement done and the Stamp Duty / Registration / GST received steps", "KPIs: total bookings, agreements, demands raised, payments received, brokerage expected and received", "Search and filters by project, developer, executive and due date"] },
    overview: { title: "Post Sales Overview", sub: "Bookings, agreements, payments and brokerage at a glance.", icon: "layout-dashboard",
      will: ["Totals for bookings, agreements, payments and brokerage", "What needs action today: drafts waiting, demands due, brokerage approvals", "Month-wise trend of payments and brokerage"] },
    agreements: { title: "Agreement Tracking", sub: "Track agreement drafts, signing and registration for each booking.", icon: "file-text",
      will: ["Draft pending, draft shared, agreement schedule, agreement done, stamp duty / registration amount / GST received", "Due dates and pending documents", "Who is following up and the last update"] },
    demands: { title: "Payment Demands", sub: "Demands raised against each booking and their due dates.", icon: "receipt",
      will: ["Demand number, amount and due date per booking", "Overdue and upcoming demands", "Mark a demand as raised or paid"] },
    payments: { title: "Payment Tracking", sub: "Payments received against demands.", icon: "indian-rupee",
      will: ["Amount, date and mode of each payment", "Balance against the agreement value", "Follow-ups for pending payments"] },
    documents: { title: "Documents & Records", sub: "Agreements, receipts and other papers kept against each booking.", icon: "folder-open",
      will: ["Upload and view the agreement, payment receipts and KYC papers of each booking", "Filter by project, customer and document type", "Who uploaded what, and when"] },
    timeline: { title: "Activity Timeline", sub: "Everything that happened on a booking, in order.", icon: "history",
      will: ["Agreement changes, demands raised, payments and brokerage receipts on one timeline", "Filter by booking, customer and person", "Who did what, and when"] },
    brokerage: { title: "Brokerage Tracking", sub: "Brokerage expected from developers and received.", icon: "shield-check",
      will: ["Expected brokerage per booking and its approval status", "Received amounts and dates", "Pending follow-ups with the developer"] } };
  const cfg = PAGES[key] || PAGES.pipeline, page = await mountShell("ps-" + (PAGES[key] ? key : "pipeline"));
  if (!page) return;
  render(page, html`
    <div class="page-head"><div class="ps-title"><span class="ps-ic"><i data-lucide="${cfg.icon}"></i></span><div><h1>${cfg.title}</h1><p class="sub">${cfg.sub}</p></div></div></div>
    <section class="card p ps-soon"><div class="ch"><i data-lucide="hammer"></i><h3>Being built</h3></div>
      <p class="muted">This page is part of the new Post Sales section and is not filled in yet. It will show:</p>
      <ul class="ps-will">${cfg.will.map((w) => html`<li><i data-lucide="check"></i><span>${w}</span></li>`)}</ul></section>`);
  if (window.lucide) lucide.createIcons();
})();
