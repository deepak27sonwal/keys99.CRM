// Post Sales core: which column a booking is in, and the numbers shown on the cards and KPIs.
// The stage is never stored: it is worked out from the agreement status, the payment demands, the payments and the brokerage receipts, so it can never disagree with them.
const PS_STAGES = ["Booking Confirmed", "Agreement In Progress", "Payment Demands", "Payment Follow-up", "Brokerage Pending", "Completed"];
const PS_STAGE_COLOR = { "Booking Confirmed": "#3b82f6", "Agreement In Progress": "#e8a91f", "Payment Demands": "#7c3aed", "Payment Follow-up": "#16a34a", "Brokerage Pending": "#ea8a1f", "Completed": "#0f7a6b" };
const PS_AGREEMENT = ["Draft pending", "Draft received", "Customer signing", "Signed", "Registered"];
const psSigned = (status) => status === "Signed" || status === "Registered";
const psNum = (x) => Number(x) || 0;
const psDay = (d) => { const t = new Date(d); t.setHours(0, 0, 0, 0); return t; };
// the day-string ("YYYY-MM-DD") of a date column as a local Date at midnight (null when empty)
const psDate = (s) => (s ? new Date(String(s).slice(0, 10) + "T00:00:00") : null);

// Which column? First match wins.
function psStage(m, today = psDay(new Date())) {
  const signed = psSigned(m.agreement.status), settled = m.demanded > 0 && m.paid >= m.demanded;
  if (signed && settled && m.received >= m.expected) return "Completed";     // a booking with no commission due (0% rate) closes once the payments are done
  if (signed && settled) return "Brokerage Pending";
  if (signed && m.demands.some((d) => d.balance > 0 && d.due && d.due < today)) return "Payment Follow-up";
  if (signed) return "Payment Demands";
  if (m.agreement.status === "Draft received" || m.agreement.status === "Customer signing") return "Agreement In Progress";
  return "Booking Confirmed";
}

// One model per booking from the raw rows. `leads` are the CRM leads (Data.getLeads), `raw` = { ps, d, p, r } from Data.getPostSales().
function psModel(bookings, leads, raw, today = psDay(new Date())) {
  const byLead = new Map(leads.map((l) => [l.dbId, l])), by = (rows) => { const m = new Map(); (rows || []).forEach((x) => { (m.get(x.booking_id) || m.set(x.booking_id, []).get(x.booking_id)).push(x); }); return m; };
  const ps = new Map((raw.ps || []).map((x) => [x.booking_id, x])), dm = by(raw.d), pm = by(raw.p), rm = by(raw.r);
  return bookings.map((b) => {
    const lead = byLead.get(b.enquiry_id); if (!lead || lead.status === "Booking Cancelled") return null;
    const a = ps.get(b.id) || {}, pays = pm.get(b.id) || [], recs = rm.get(b.id) || [];
    const demands = (dm.get(b.id) || []).map((d) => { const paid = pays.filter((p) => p.demand_id === d.id).reduce((t, p) => t + psNum(p.amount), 0); return { ...d, amount: psNum(d.amount), due: psDate(d.due_date), paid, balance: Math.max(0, psNum(d.amount) - paid) }; })
      .sort((x, y) => (x.due ? +x.due : 9e15) - (y.due ? +y.due : 9e15) || x.id - y.id);
    const agreement = { status: a.agreement_status || "Draft pending", due: psDate(a.agreement_due), signedOn: psDate(a.agreement_signed_on), nextAction: a.next_action || "", nextDue: psDate(a.next_due) };
    const cfg = String(b.configuration || "").split(" · "), m = {
      b, id: b.id, bk: "BK-" + b.id, lead, name: lead.name, mobile: lead.mobile, agent: lead.agent || "", project: b.project || lead.project || "—", developer: b.developer || lead.developer || "",
      flat: (b.wing_no ? b.wing_no + "-" : "") + (b.flat_no || ""), config: cfg.length > 1 ? cfg.slice(1).join(" · ") : "", value: psNum(b.booking_value), bookedTs: b.booked_at || b.created_at || (b.booking_date ? b.booking_date + "T00:00:00" : null),
      agreement, demands, payments: pays, receipts: recs, demanded: demands.reduce((t, d) => t + d.amount, 0), paid: pays.reduce((t, p) => t + psNum(p.amount), 0),
      expected: psNum(b.commission_amount), received: recs.reduce((t, r) => t + psNum(r.amount), 0), lastPaid: pays.map((p) => p.paid_on).sort().pop() || "" };
    m.stage = psStage(m, today);
    const open = m.demands.filter((d) => d.balance > 0 && d.due).sort((x, y) => x.due - y.due)[0];
    m.nextDemand = open || null;
    m.nextDue = signedFirst(m, open);
    m.overdue = !!m.nextDue && m.nextDue < today && m.stage !== "Completed";
    m.chip = psChip(m);
    return m;
  }).filter(Boolean);
}
// the date the booking is waiting on: the earliest unpaid demand once the agreement is signed, else the agreement due date, else the manual next due date
function signedFirst(m, open) { if (psSigned(m.agreement.status) && open) return open.due; if (!psSigned(m.agreement.status) && m.agreement.due) return m.agreement.due; return m.agreement.nextDue || (open ? open.due : null); }
function psChip(m) {
  if (m.stage === "Completed") return "Post Sales Closed";
  if (m.agreement.nextAction) return m.agreement.nextAction;
  return { "Booking Confirmed": "Agreement draft pending", "Agreement In Progress": m.agreement.status === "Customer signing" ? "Agreement signing" : "Agreement draft received",
    "Payment Demands": m.nextDemand ? "Next Due " + fmtMoney(m.nextDemand.balance) : "Raise the first demand", "Payment Follow-up": "Follow up for payment", "Brokerage Pending": "Brokerage approval pending" }[m.stage];
}
// the seven KPI numbers
function psKpis(models) {
  const n = models.length, signed = models.filter((m) => psSigned(m.agreement.status)).length, demands = models.flatMap((m) => m.demands), pays = models.flatMap((m) => m.payments);
  const demanded = demands.reduce((t, d) => t + d.amount, 0), paid = pays.reduce((t, p) => t + psNum(p.amount), 0), exp = models.reduce((t, m) => t + m.expected, 0), rec = models.reduce((t, m) => t + m.received, 0);
  return { total: n, signed, signedPct: n ? Math.round((signed / n) * 100) : 0, pending: n - signed, demandCount: demands.length, demanded, payCount: pays.length, paid, paidPct: demanded ? Math.round((paid / demanded) * 100) : 0, expected: exp, received: rec, recPct: exp ? Math.round((rec / exp) * 100) : 0 };
}
