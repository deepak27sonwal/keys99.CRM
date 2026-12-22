// Post Sales core: which column a booking is in, and the numbers shown on the cards and KPIs.
// The stage is never stored: it is worked out from the agreement status, the payment demands, the payments and the brokerage receipts, so it can never disagree with them.
const PS_STAGES = ["Post Sale", "Agreement scheduled", "Agreement done", "Closed"];
const PS_STAGE_COLOR = { "Post Sale": "#3b82f6", "Agreement scheduled": "#e8a91f", "Agreement done": "#7c3aed", "Closed": "#0f7a6b" };
const PS_AGREEMENT = ["Stamp Duty Received", "Registration Amount Received", "GST Received", "Draft pending", "Draft shared", "Agreement schedule", "Agreement done"];
// "agreement completed": Agreement done, or any of the three Received statuses (they can only follow the agreement)
const psSigned = (status) => ["Agreement done", "Stamp Duty Received", "Registration Amount Received", "GST Received"].includes(status);
// Exact rupee amount, Indian grouping, paise only when there are any: 12345678 -> "₹ 1,23,45,678", 5000000.5 -> "₹ 50,00,000.50" (never rounded to L / Cr)
function psMoney(n) { n = Number(n) || 0; const neg = n < 0, a = Math.abs(n), frac = Math.round(a * 100) % 100; return (neg ? "-" : "") + "₹ " + Math.floor(Math.round(a * 100) / 100).toLocaleString("en-IN") + (frac ? "." + String(frac).padStart(2, "0") : ""); }
const psNum = (x) => Number(x) || 0;
const psDay = (d) => { const t = new Date(d); t.setHours(0, 0, 0, 0); return t; };
// the day-string ("YYYY-MM-DD") of a date column as a local Date at midnight (null when empty)
const psDate = (s) => (s ? new Date(String(s).slice(0, 10) + "T00:00:00") : null);

// Which column? From the booking's status and its money, never stored. First match wins:
// Closed = agreement done, every demand paid and the brokerage fully received; Agreement done = the agreement is done (or a Received status follows it); Agreement scheduled follows the status; Draft pending and Draft shared stay in Post Sale.
function psStage(m) {
  const st = m.agreement.status, done = psSigned(st), settled = m.demands.length > 0 && m.demands.every((d) => d.balance <= 0) && m.received >= m.expected;     // every single demand paid, not just the totals
  if (done && settled) return "Closed";
  if (done) return "Agreement done";     // Agreement done and the Stamp Duty / Registration / GST Received statuses (they only follow the agreement)
  if (st === "Agreement schedule" || (m.chg && m.chg.all)) return "Agreement scheduled";     // the agreement is scheduled by hand, or automatically once stamp duty, registration and GST are all received
  return "Post Sale";
}

// Total value of a flat = agreement value + stamp duty + registration + GST.
// Stamp duty is a percentage of the agreement value (7% unless changed), registration is a flat amount (₹30,000 unless changed),
// GST is 5% when the agreement value is above ₹45 lakh and 1% when it is ₹45 lakh or below.
const PS_STAMP_PCT = 7, PS_REG_VALUE = 30000, PS_GST_LIMIT = 4500000;
function psCost(agreement, stampPct = PS_STAMP_PCT, reg = PS_REG_VALUE) {
  const v = psNum(agreement), pct = Number.isFinite(Number(stampPct)) ? Number(stampPct) : PS_STAMP_PCT, r = Number.isFinite(Number(reg)) ? Number(reg) : PS_REG_VALUE, gstPct = v > PS_GST_LIMIT ? 5 : 1;
  const stamp = Math.round(v * pct) / 100, gst = Math.round(v * gstPct) / 100, registration = v > 0 ? r : 0;
  return { agreement: v, stampPct: pct, regSetting: r, stamp, registration, gstPct, gst, total: v + stamp + registration + gst };
}
// Stamp duty, registration and GST each read Received or Pending; when all three are received the booking moves to Agreement scheduled.
const PS_CHARGES = [["stamp", "stamp_duty_received", "Stamp duty"], ["reg", "registration_received", "Registration"], ["gst", "gst_received", "GST"]];
// GST is either One time (the full calculated GST is one charge, Received / Pending) or Partial (collected with the demands: each demand carries a GST % on its amount).
const psGstPartial = (a) => !!(a && a.gst_type === "partial");
function psCharges(a) { const c = {}; PS_CHARGES.forEach(([k, col]) => { c[k] = !!(a && a[col]); }); const part = psGstPartial(a); c.partial = part; c.all = c.stamp && c.reg && (part || c.gst); c.count = [c.stamp, c.reg, part || c.gst].filter(Boolean).length; return c; }
// The money a booking still has to bring in. A = agreement value, B = booking (token) amount, D = demands raised, P = payments recorded, and the stamp duty / registration / GST each count once, when received.
//   toDemand = A - B - D (what can still be demanded, never below 0)      pendingPay = D - P (demanded but not yet paid)
//   outstanding = Total - B - charges received - P (everything still to collect, pending charges included)
const psR2 = (n) => Math.round(n * 100) / 100;
function psDues(m, b) {
  const c = m.cost, ch = m.chg || psCharges(null), g = ch.partial ? 0 : c.gst, all = c.stamp + c.registration + g, got = (ch.stamp ? c.stamp : 0) + (ch.reg ? c.registration : 0) + (ch.gst && !ch.partial ? c.gst : 0);     // partial GST is paid through the demands, not as a charge
  m.booking = psNum(b && b.booking_amount); m.chargesPaid = psR2(got); m.chargesPending = psR2(Math.max(0, all - got));
  m.toDemand = psR2(Math.max(0, m.value - m.booking - m.demandedBase)); m.pendingPay = psR2(Math.max(0, m.demanded - m.paid)); m.outstanding = psR2(Math.max(0, ch.partial ? m.toDemand + m.chargesPending + m.pendingPay : c.total - m.booking - got - m.paid));     // partial GST: only the GST already demanded is owed, so nothing is left over once the demands are paid
  return m;
}
// One model per booking from the raw rows. `leads` are the CRM leads (Data.getLeads), `raw` = { ps, d, p, r } from Data.getPostSales().
function psModel(bookings, leads, raw, today = psDay(new Date())) {
  const byLead = new Map(leads.map((l) => [l.dbId, l])), by = (rows) => { const m = new Map(); (rows || []).forEach((x) => { (m.get(x.booking_id) || m.set(x.booking_id, []).get(x.booking_id)).push(x); }); return m; };
  const ps = new Map((raw.ps || []).map((x) => [x.booking_id, x])), dm = by(raw.d), pm = by(raw.p), rm = by(raw.r);
  const real = bookings.map((b) => {
    const lead = byLead.get(b.enquiry_id); if (!lead || lead.status !== "Post Sale") return null;     // only leads whose status is Post Sale right now (Booking Done leads join once they are moved to Post Sale)
    const a = ps.get(b.id) || {}, pays = pm.get(b.id) || [], recs = rm.get(b.id) || [];
    const part = psGstPartial(a), demands = (dm.get(b.id) || []).map((d) => { const paid = pays.filter((p) => p.demand_id === d.id).reduce((t, p) => t + psNum(p.amount), 0), amt = psNum(d.amount), gstPct = part ? psNum(d.gst_pct) : 0, gst = Math.round(amt * gstPct) / 100, total = psR2(amt + gst); return { ...d, amount: amt, gstPct, gst, total, due: psDate(d.due_date), paid, balance: Math.max(0, psR2(total - paid)) }; })
      .sort((x, y) => (x.due ? +x.due : 9e15) - (y.due ? +y.due : 9e15) || x.id - y.id);
    const agreement = { status: a.agreement_status || "Draft pending", due: psDate(a.agreement_due) };
    const cfg = String(b.configuration || "").split(" · "), m = {
      b, id: b.id, bk: "BK-" + b.id, lead, name: lead.name, mobile: lead.mobile, agent: lead.agent || "", project: b.project || lead.project || "—", developer: b.developer || lead.developer || "",
      flat: (b.wing_no ? b.wing_no + "-" : "") + (b.flat_no || ""), config: cfg.length > 1 ? cfg.slice(1).join(" · ") : "", value: psNum(b.booking_value), bookedTs: b.booked_at || b.created_at || (b.booking_date ? b.booking_date + "T00:00:00" : null),
      agreement, demands, payments: pays, receipts: recs, demanded: psR2(demands.reduce((t, d) => t + d.total, 0)), demandedBase: demands.reduce((t, d) => t + d.amount, 0), demandedGst: psR2(demands.reduce((t, d) => t + d.gst, 0)), gstPartial: part, paidBase: psR2(demands.reduce((t, d) => t + (d.total > 0 ? Math.min(d.paid, d.total) * d.amount / d.total : 0), 0)), paid: pays.reduce((t, p) => t + psNum(p.amount), 0),
      expected: psNum(b.commission_amount), received: recs.reduce((t, r) => t + psNum(r.amount), 0), lastPaid: pays.map((p) => p.paid_on).sort().pop() || "" };
    m.lastPay = [...pays].sort((x, y) => String(y.paid_on).localeCompare(String(x.paid_on)) || y.id - x.id)[0] || null;     // the latest payment (amount and date)
    m.chg = psCharges(a);
    m.cost = psCost(m.value, a.stamp_duty_pct == null ? PS_STAMP_PCT : a.stamp_duty_pct, a.registration_value == null ? PS_REG_VALUE : a.registration_value);
    psDues(m, b);
    m.stage = psStage(m, today);
    const open = m.demands.filter((d) => d.balance > 0 && d.due).sort((x, y) => x.due - y.due)[0];
    m.nextDemand = open || null;
    m.nextDue = signedFirst(m, open);
    m.dates = [...m.demands.filter((d) => d.balance > 0 && d.due).map((d) => d.due), ...(!psSigned(m.agreement.status) && m.agreement.due ? [m.agreement.due] : [])];     // every date the booking is waiting on (the Pipeline's due filter looks at all of them, like the follow-ups widget)
    const settled = psSigned(m.agreement.status) && m.demands.length > 0 && m.demands.every((d) => d.balance <= 0) && m.received >= m.expected;     // fully paid and brokerage in: a stale follow-up date is not overdue
    m.overdue = !settled && !!m.nextDue && m.nextDue < today;
    m.chip = psChip(m);
    return m;
  }).filter(Boolean);
  // booked leads with no booking record (moved to Booking Done before the details form existed): still listed, so the two counts agree, with a prompt to add the details
  const have = new Set(bookings.map((b) => b.enquiry_id)), bkDates = typeof bookDatesOf === "function" ? bookDatesOf(bookings) : null;
  const pending = leads.filter((l) => l.status === "Post Sale" && !have.has(l.dbId)).map((lead) => {
    const m = { b: {}, id: -lead.dbId, bk: "Details pending", pending: true, lead, name: lead.name, mobile: lead.mobile, agent: lead.agent || "", project: lead.project || "—", developer: lead.developer || "", flat: "", config: "", value: 0,
      bookedTs: (typeof bookedAt === "function" ? bookedAt(lead, bkDates) : new Date(lead.createdAt)) || lead.createdAt, agreement: { status: "Draft pending", due: null },
      demands: [], payments: [], receipts: [], demanded: 0, demandedBase: 0, demandedGst: 0, gstPartial: false, paidBase: 0, paid: 0, expected: 0, received: 0, lastPaid: "", lastPay: null, nextDemand: null, nextDue: null, dates: [], overdue: false };
    m.cost = psCost(0); m.stage = "Post Sale"; m.chip = "Add booking details"; return m;
  });
  return real.concat(pending);
}
// the date the booking is waiting on: the earliest unpaid demand once the agreement is signed, else the agreement due date, else the manual next due date
function signedFirst(m, open) { if (psSigned(m.agreement.status) && open) return open.due; if (!psSigned(m.agreement.status) && m.agreement.due) return m.agreement.due; return open ? open.due : null; }
function psChip(m) {
  return m.agreement.status;
}
// the seven KPI numbers
function psKpis(models) {
  const n = models.length, signed = models.filter((m) => psSigned(m.agreement.status)).length, demands = models.flatMap((m) => m.demands), pays = models.flatMap((m) => m.payments);
  const demanded = demands.reduce((t, d) => t + (d.total != null ? d.total : d.amount), 0), paid = pays.reduce((t, p) => t + psNum(p.amount), 0), exp = models.reduce((t, m) => t + m.expected, 0), rec = models.reduce((t, m) => t + m.received, 0);
  return { total: n, signed, signedPct: n ? Math.round((signed / n) * 100) : 0, pending: n - signed, demandCount: demands.length, demanded, payCount: pays.length, paid, paidPct: demanded ? Math.round((paid / demanded) * 100) : 0, expected: exp, received: rec, recPct: exp ? Math.round((rec / exp) * 100) : 0 };
}

// ---- Booked Customers page helpers ----
// Status chip: Completed, Payment Ongoing (in the payment stages with at least one payment recorded), else Active.
const psStatus = (m) => (m.paid > 0 && (m.demanded <= 0 || m.paid < m.demanded) ? "Payment Ongoing" : "Active");
// Progress = payments received / sale value (a completed booking is 100%).
const psProgress = (m) => (m.value > 0 ? Math.min(100, Math.round(((m.booking || 0) + (m.gstPartial ? m.paidBase : m.paid)) / m.value * 100)) : 0);     // booking amount + payments, of the agreement value
const psPhone10 = (p) => String(p || "").replace(/\D/g, "").slice(-10);
// One record per person: bookings whose leads share a phone number (last 10 digits) or an e-mail address belong to the same customer.
function psCustomers(models) {
  const groups = [], byKey = new Map();
  models.forEach((m) => {
    const keys = [psPhone10(m.mobile) && "p" + psPhone10(m.mobile), m.lead.email && "e" + String(m.lead.email).trim().toLowerCase(), "l" + m.lead.dbId].filter(Boolean);
    let g = keys.map((k) => byKey.get(k)).find(Boolean);
    if (!g) { g = { models: [] }; groups.push(g); }
    keys.forEach((k) => { const other = byKey.get(k); if (other && other !== g) { g.models.push(...other.models); other.models = []; byKey.forEach((v, kk) => { if (v === other) byKey.set(kk, g); }); } byKey.set(k, g); });
    g.models.push(m);
  });
  return groups.filter((g) => g.models.length).map((g) => {
    const ms = g.models, latest = [...ms].sort((a, b) => new Date(b.bookedTs) - new Date(a.bookedTs))[0], value = ms.reduce((t, m) => t + m.value, 0), paid = ms.reduce((t, m) => t + m.paid, 0), leads = ms.map((m) => m.lead);
    return { key: psPhone10(latest.mobile) || (latest.lead.email || "") || String(latest.lead.dbId), name: latest.name, mobile: latest.mobile, email: latest.lead.email || "", leadId: latest.lead.id, models: ms, bookings: ms.length,
      signed: ms.filter((m) => psSigned(m.agreement.status)).length, demanded: ms.reduce((t, m) => t + m.demanded, 0), paid, value, progress: value > 0 ? Math.min(100, Math.round((ms.reduce((t, m) => t + (m.booking || 0) + (m.gstPartial ? m.paidBase : m.paid), 0) / value) * 100)) : 0,
      active: true, created: new Date(Math.min(...leads.map((l) => +new Date(l.createdAt)))) };
  }).sort((a, b) => b.models.length - a.models.length || a.name.localeCompare(b.name));
}
// the money panel: total sale value, paid, outstanding, brokerage expected / received / outstanding
function psSummary(models) {
  const t = (f) => models.reduce((s, m) => s + f(m), 0);
  return { value: t((m) => m.value), paid: t((m) => m.paid), outstanding: t((m) => (m.pending ? 0 : m.outstanding)), expected: t((m) => m.expected), received: t((m) => m.received), brokerageOut: t((m) => Math.max(0, m.expected - m.received)) };
}
// dated things coming up in the next `days` days (from today): unpaid demands, the agreement due date, the manual next-action date
function psUpcoming(models, days = 7, today = psDay(new Date())) {
  const end = new Date(+today + (days + 1) * 864e5), items = [], inWin = (d) => d && d >= today && d < end;
  models.forEach((m) => {
    m.demands.forEach((d) => { if (d.balance > 0 && inWin(d.due)) items.push({ date: d.due, label: "Track " + d.title, name: m.name, bk: m.id, kind: "demand" }); });
    if (!psSigned(m.agreement.status) && inWin(m.agreement.due)) items.push({ date: m.agreement.due, label: "Agreement: " + m.agreement.status, name: m.name, bk: m.id, kind: "agreement" });
  });
  return items.sort((a, b) => a.date - b.date || a.bk - b.bk);
}
// text cells that start with = + - @ (or a tab / carriage return) are prefixed with ' so a spreadsheet shows them as text instead of running them as a formula; numbers are left as they are
const psCsvCell = (v) => { let s = String(v == null ? "" : v); if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
function psDownload(name, rows) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + rows.map((r) => r.map(psCsvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
// Add Booking (Post Sale): pick a lead that has no booking yet, then the Booking Done details form opens
function psAddBooking(leads, bookings, refresh) {
  const have = new Set(bookings.map((b) => b.enquiry_id)), pickable = leads.filter((l) => l.status !== "Booking Cancelled" && !have.has(l.dbId));
  openModal("Add Booking (Post Sale)", html`<div class="form"><label class="full">Lead *<select name="lead" data-search data-placeholder="Search by name, phone or ID…" required><option value=""></option>${pickable.map((l) => html`<option value="${l.dbId}">${l.name} · ${l.mobile} · ${l.id}</option>`)}</select></label>
    <p class="full muted" style="font-size:12px">Pick the customer who booked; the booking details form opens next. The booking shows in Post Sales once the lead is moved to the Post Sale status.</p></div>`,
    async (f) => { const lead = leads.find((l) => String(l.dbId) === f.lead); if (!lead) throw new Error("Choose a lead."); setTimeout(() => openBooking(lead, refresh), 0); }, "Continue");
}

// short line about the latest payment: "₹ 10 L on 02 Dec 2026"
const psLastPaid = (m) => (m.lastPay ? psMoney(m.lastPay.amount) + " on " + psDate(m.lastPay.paid_on).toLocaleDateString("en-US", { day: "2-digit", month: "short", year: "numeric" }) : "");

// the search + filter bar sticks just below the top bar on phones: tell the stylesheet how tall the top bar is
function psStickyOffset() { const tb = document.querySelector(".topbar"); document.documentElement.style.setProperty("--tb-h", (tb ? Math.round(tb.getBoundingClientRect().height) : 56) + "px"); }
// sale value text: a booked lead with no booking record has no value yet
const psVal = (m) => (m.pending ? "—" : psMoney(m.value));
