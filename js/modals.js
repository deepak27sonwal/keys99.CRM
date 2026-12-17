// Small modal helpers shared by the leads and customer pages.
// Lead stages, in display order. "Spam" sits second-to-contacted by design; it is not part of the sales funnel.
const STATUSES = ["New Leads", "Contacted", "Spam", "Interested", "Visit Scheduled", "Visit Done", "VC Done", "On Negotiations", "Token Done", "Booking Done", "Booking Cancelled", "Post Sale"];
const FUNNEL_OUT = ["Spam", "Booking Cancelled"];                    // shown as stages, but not part of the sales funnel
const PIPELINE = STATUSES.filter((s) => !FUNNEL_OUT.includes(s));   // funnel / progress order
const CLOSED = ["Spam", "Booking Done", "Booking Cancelled", "Post Sale"];               // no follow-up needed any more
const STAGE_REASONS = {   // stages that need a reason wherever the status is changed (pipeline drag, Edit lead, lead profile, bulk)
  "Spam": ["Spam / fake enquiry", "Wrong number", "Duplicate", "Not interested", "Budget mismatch", "Not responding", "Other"],
  "Booking Cancelled": ["Customer changed mind", "Loan not approved", "Budget issue", "Bought elsewhere", "Documentation issue", "Other"] };
const needsReason = (status) => Object.prototype.hasOwnProperty.call(STAGE_REASONS, status);
const BOOKED = ["Booking Done", "Post Sale"];                       // counted as bookings / conversions
// A booked lead is locked for employees and managers (the database enforces it too): from Booking Done only Booking Cancelled or Post Sale, from Post Sale only Booking Cancelled. Admins can still correct mistakes.
const BOOKED_MOVES = { "Booking Done": ["Booking Cancelled", "Post Sale"], "Post Sale": ["Booking Cancelled"] };
const LOCK_MSG = "A booked lead can only be cancelled or moved to Post Sale. Ask an admin to change it.";
const isStageLocked = (lead) => !!(window.ME && window.ME.role === "employee") && BOOKED.includes(lead.status);
const canMoveStage = (lead, to) => !isStageLocked(lead) || to === lead.status || (BOOKED_MOVES[lead.status] || []).includes(to);
// Post Sale is reached only from Booking Done (the "Move to Post Sale" button in the Sales pipeline, or here for a Booking Done lead): never offered for any other stage.
const stageChoices = (lead, list = STATUSES) => (isStageLocked(lead) ? list.filter((s) => s === lead.status || canMoveStage(lead, s)) : list).filter((s) => s !== "Post Sale" || BOOKED.includes(lead.status));

// Suggestions while typing: a list under a text box that narrows as you type (matches anywhere in the name, starts-with first),
// moves with the arrow keys, picks with Enter / Tab-free click, and closes with Escape. `getItems()` is read on every keystroke.
// onPick(value) decides what a pick does (default: put it in the box). Typing something new and pressing Enter is never blocked.
function attachSuggest(input, getItems, onPick, opts = {}) {
  const host = input.closest(".overlay") || document.body, pop = document.createElement("ul"), id = "sg" + Math.random().toString(36).slice(2, 8);
  pop.className = "sg-pop"; pop.id = id; pop.setAttribute("role", "listbox"); pop.hidden = true; host.appendChild(pop);
  input.setAttribute("role", "combobox"); input.setAttribute("aria-autocomplete", "list"); input.setAttribute("aria-expanded", "false"); input.setAttribute("aria-controls", id); input.autocomplete = "off";
  const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
  let shown = [], active = -1, typed = false, silent = false;     // silent = the field is being filled by a pick, so the input event it fires must not reopen the list; typed = the user has typed since the list was opened (until then, `all` mode shows every value, not only the ones matching the current text)
  const hide = () => { pop.hidden = true; active = -1; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
  const mark = () => { [...pop.children].forEach((li, i) => { li.classList.toggle("on", i === active); li.setAttribute("aria-selected", i === active ? "true" : "false"); if (i === active) { input.setAttribute("aria-activedescendant", li.id); li.scrollIntoView({ block: "nearest" }); } }); };
  const place = () => { const r = input.getBoundingClientRect(), below = innerHeight - r.bottom, h = Math.min(pop.scrollHeight, 240), up = below < h + 12 && r.top > below; pop.style.left = r.left + "px"; pop.style.width = r.width + "px"; pop.style.maxHeight = Math.max(100, Math.min(240, (up ? r.top : below) - 12)) + "px"; pop.style.top = up ? Math.max(8, r.top - Math.min(h, r.top - 12) - 4) + "px" : r.bottom + 4 + "px"; };
  const esc2 = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const render = () => {
    if (!input.isConnected) return pop.remove();
    const q = opts.all && !typed ? "" : norm(input.value), all = [...new Set((getItems() || []).filter(Boolean))];
    shown = all.filter((x) => !q || norm(x).includes(q)).sort((a, b) => (norm(b).startsWith(q) - norm(a).startsWith(q)) || String(a).localeCompare(String(b))).slice(0, opts.max || 8);
    if (!shown.length) { if (!opts.all || !q) return hide(); pop.innerHTML = `<li class="sg-none" aria-disabled="true">No match. Keep typing to add "${esc2(input.value.trim())}" as a new one.</li>`; pop.hidden = false; input.setAttribute("aria-expanded", "true"); active = -1; return place(); }
    const hi = (t) => { const i = q ? norm(t).indexOf(q) : -1; return i < 0 ? esc2(t) : esc2(t.slice(0, i)) + "<b>" + esc2(t.slice(i, i + q.length)) + "</b>" + esc2(t.slice(i + q.length)); };
    const cur = norm(input.value);
    pop.innerHTML = shown.map((t, i) => `<li role="option" id="${id}-${i}" data-i="${i}" ${opts.all && cur && norm(t) === cur ? 'class="cur"' : ""}>${hi(String(t))}</li>`).join("");
    pop.hidden = false; input.setAttribute("aria-expanded", "true"); active = -1; place();
  };
  const pick = (i) => { const v = shown[i]; hide(); if (onPick) onPick(v); else { silent = true; input.value = v; input.dispatchEvent(new Event("input", { bubbles: true })); input.dispatchEvent(new Event("change", { bubbles: true })); silent = false; } };
  input.addEventListener("input", () => { if (silent) return; typed = true; render(); }); let blurT = 0;     // a late "hide" from an earlier blur must not close the list after the field was focused again
  input.addEventListener("focus", () => { clearTimeout(blurT); typed = false; render(); });
  input.addEventListener("blur", () => { blurT = setTimeout(hide, 120); });
  input.addEventListener("keydown", (e) => {
    if (pop.hidden) { if (e.key === "ArrowDown") render(); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); active = (active + 1) % shown.length; mark(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); active = (active - 1 + shown.length) % shown.length; mark(); }
    else if (e.key === "Enter" && active >= 0) { e.preventDefault(); e.stopImmediatePropagation(); pick(active); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); hide(); }
    else if (e.key === "Tab") hide();
  }, true);
  pop.addEventListener("mousedown", (e) => { const li = e.target.closest("li[data-i]"); if (li) { e.preventDefault(); pick(Number(li.dataset.i)); } });
  window.addEventListener("resize", () => { if (!pop.hidden) place(); });
  const toggle = () => { if (!pop.hidden) return hide(); typed = false; input.focus(); render(); };
  return { refresh: render, hide, toggle };
}
// ---------- form validation (every entry form goes through openModal) ----------
const V = {
  phone: (s) => { const d = String(s).replace(/[\s\-().]/g, ""); return /^(\+?91|0)?[6-9]\d{9}$/.test(d) || /^\+\d{8,15}$/.test(d); },
  email: (s) => /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(s),
  url: (s) => /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?(\/\S*)?$/i.test(s),
  pan: (s) => /^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/.test(s),
  gst: (s) => /^[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][0-9A-Za-z][Zz][0-9A-Za-z]$/.test(s),
  rera: (s) => /^[A-Za-z0-9][A-Za-z0-9/\-. ]{4,29}$/.test(s),
  percent: (s) => Number(s) >= 0 && Number(s) <= 100,
  hasLetter: (s) => /\p{L}/u.test(s),                       // any script: Latin, Devanagari, Tamil, Bengali, Telugu, Arabic...
};
const nowLocal = () => { const d = new Date(Date.now() - 5 * 60000); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") + "T" + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
const todayStr = () => nowLocal().slice(0, 10);
const labelOf = (el) => { const l = el.closest("label"); const t = l ? [...l.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ") : ""; return t.replace(/\*|\(.*?\)/g, "").replace(/\s+/g, " ").trim() || el.name; };
// Reusable value rules: each takes (value, label) and returns an error message, or "" when the value is fine.
// An input opts in with data-rule="pan"; the field names below keep using their rule automatically (RULE_ALIAS), so older forms behave as before.
const FIELD_RULES = {
  name: (v, l) => (v.length < 2 ? l + " needs at least 2 characters" : !V.hasLetter(v) ? l + " must contain letters" : ""),
  phone: (v) => (V.phone(v) ? "" : "Enter a valid mobile number, e.g. 98765 43210"),
  email: (v) => (V.email(v) ? "" : "Enter a valid email address, e.g. name@example.com"),
  url: (v) => (V.url(v) ? "" : "Enter a valid website, e.g. example.com"),
  amount: (v) => (/\d/.test(v) ? "" : "Include an amount, e.g. ₹ 70L – 1.2Cr"),
  rera: (v) => (V.rera(v) ? "" : "Enter a valid RERA number (5–30 letters, digits, - or /)"),
  pan: (v) => (V.pan(v) ? "" : "Enter a valid PAN, e.g. ABCDE1234F"),
  gst: (v) => (V.gst(v) ? "" : "Enter a valid 15-character GSTIN, e.g. 27ABCDE1234F1Z5"),
  percent: (v, l) => (V.percent(v) ? "" : l.replace(/\s*\(.*\)\s*$/, "") + " must be between 0 and 100"),
  text: (v) => (v.length < 3 ? "Write at least 3 characters" : ""),
};
const RULE_ALIAS = { name: "name", firm: "name", contact_person: "name", closing_manager_name: "name", designation: "name", team: "name", developer: "name", project: "name", location: "name", city: "name", agent: "name",
  mobile: "phone", phone: "phone", closing_manager_mobile: "phone", email: "email", website: "url", budget: "amount", price_range: "amount", rera_no: "rera", pan: "pan", gst: "gst", commission_pct: "percent", text: "text" };
// Returns an error message for one control, or "" when it is fine. A date that has not been changed is never complained about (an overdue follow-up must not block saving other edits).
function fieldError(el, form) {
  let val = String(el.value || "").trim(); const name = el.name, label = labelOf(el), changed = el.dataset.init !== el.value;
  if (el.dataset.money !== undefined) {     // an amount typed with commas: check the plain number
    val = val.replace(/,/g, ""); if (!val) return el.dataset.req === "1" ? "Enter " + label.toLowerCase() : "";
    const min = el.dataset.min === undefined ? 0 : Number(el.dataset.min), st = Number(el.dataset.step || 0);
    if (/^-/.test(val)) return "Amount can't be negative";
    if (!/^\d+(\.\d*)?$/.test(val) || val.endsWith(".")) return "Enter a valid amount, e.g. 25,50,000";
    if (/\.\d{3,}$/.test(val)) return "Use at most 2 decimal places";
    if (st === 1 && val.includes(".") && changed) return "Enter a whole number";     // an older saved amount with paise must not block other edits
    if (st > 1 && changed && Math.abs(Number(val) / st - Math.round(Number(val) / st)) > 1e-6) return "Use a multiple of " + st;
    if (inWords(val) === "Amount is too large") return "Amount is too large";
    if (Number(val) < min) return name === "booking_value" ? "Booking value must be more than 0" : "Amount must be at least " + min;
    return "";
  }
  if (!val) return el.dataset.req === "1" ? (el.tagName === "SELECT" ? "Choose " : "Enter ") + label.toLowerCase() : "";
  { const rule = FIELD_RULES[el.dataset.rule || RULE_ALIAS[name]]; if (rule) { const m = rule(val, label, el); if (m) return m; } }     // the shared value rules
  let stepMsg = "";
  if (changed && el.type === "number" && el.step && el.step !== "any" && Number(el.step) > 0 && Number.isFinite(Number(val))) {   // only when edited: an older saved value that is off-step must not block other changes   // native validation is off, so honour the field's own step
    const st = Number(el.step), base = el.min !== "" && Number.isFinite(Number(el.min)) ? Number(el.min) : 0, k = (Number(val) - base) / st;
    if (Math.abs(k - Math.round(k)) > 1e-6) stepMsg = st === 1 ? "Enter a whole number" : st < 1 ? "Use at most " + (String(st).split(".")[1] || "").length + " decimal places" : "Use a multiple of " + st;   // reported only when no clearer rule below fires first
  }
  if (name === "booking_value" && !(Number(val) > 0)) return "Booking value must be more than 0";
  if (name === "agreement_rate" && !(Number(val) >= 0 && Number(val) <= 100)) return "Commission rate must be between 0 and 100";
  if (name === "monthly_target" && Number(val) < 0) return "Target can't be negative";
  if ((name === "follow_up" || name === "visit_at") && changed && val < nowLocal()) return "Pick a date and time in the future";
  if (name === "date" && changed && val < todayStr()) return "Pick today or a later date";
  if (name === "booked_at" && changed && val > toLocalInput(new Date(Date.now() + 60000))) return "Booking time can't be in the future";
  if ((name === "booking_date" || name === "joined_on") && changed && val > todayStr()) return label + " can't be in the future";
  const q = (n) => form.querySelector(`[name="${n}"]`);
  if (name === "end" && q("start") && q("start").value && val <= q("start").value) return "End time must be after the start time";
  if (name === "pickup" && q("start") && q("start").value && val > q("start").value) return "Pickup time must be before the visit starts";
  return stepMsg;
}
function setupValidation(form) {
  form.noValidate = true;
  const controls = [...form.querySelectorAll("input:not([type=hidden]):not([type=checkbox]),textarea,select")].filter((c) => c.name);
  controls.forEach((c) => {
    const lab = c.closest("label"); c.dataset.init = c.value;
    const own = lab ? [...lab.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ") : "";
    if (c.required || /\*/.test(own)) c.dataset.req = "1";
    if (c.dataset.format === "upper") c.addEventListener("input", () => { const a = c.selectionStart, b = c.selectionEnd, u = c.value.toUpperCase(); if (u !== c.value) { c.value = u; try { c.setSelectionRange(a, b); } catch { /* not supported */ } } });     // PAN / GSTIN: capitals as you type
    if (c.tagName === "INPUT" && ["text", "tel", "email", "search"].includes(c.type) && c.maxLength < 0) c.maxLength = 120;
    if (c.tagName === "TEXTAREA" && c.maxLength < 0) c.maxLength = 2000;
    if (lab && !lab.querySelector(".f-err")) { const m = document.createElement("small"); m.className = "f-err"; m.setAttribute("role", "alert"); lab.appendChild(m); }
  });
  const show = (c, msg) => { const lab = c.closest("label"); if (!lab) return; lab.classList.toggle("has-err", !!msg); c.setAttribute("aria-invalid", msg ? "true" : "false"); const m = lab.querySelector(".f-err"); if (m) m.textContent = msg; };
  const check = (c) => { const msg = fieldError(c, form); show(c, msg); return msg; };
  controls.forEach((c) => { c.addEventListener("blur", () => { c.dataset.touched = "1"; check(c); }); const again = () => { if (c.getAttribute("aria-invalid") === "true") check(c); }; c.addEventListener("input", again); c.addEventListener("change", () => { check(c); controls.filter((x) => x !== c && x.getAttribute("aria-invalid") === "true").forEach(check); }); });
  return { validate() { const bad = controls.filter((c) => check(c)); if (bad.length) { const f = bad[0]; (f.closest("label").querySelector(".dd-btn") && f.tagName === "SELECT" ? f.closest("label").querySelector(".dd-btn") : f).focus(); } return bad.length; }, controls };
}
function openModal(title, body, onSubmit, submitLabel = "Save") {
  const ov = document.createElement("div");
  ov.className = "overlay open";
  ov.innerHTML = `<form class="modal"><h2>${esc(title)}</h2>${body.__raw}<div class="form-err" role="alert" aria-live="assertive" hidden></div><div class="actions"><button type="button" class="btn" data-x>Cancel</button><button class="btn gold" type="submit">${esc(submitLabel)}</button></div></form>`;
  document.body.appendChild(ov);
  if (window.Dropdown) Dropdown.upgrade(ov);
  if (window.lucide) lucide.createIcons();
  const close = () => ov.remove();
  ov.querySelector("[data-x]").onclick = close;
  ov.addEventListener("mousedown", (e) => { if (e.target === ov) close(); });
  const form = ov.querySelector("form"), banner = form.querySelector(".form-err"), vd = setupValidation(form);
  const say = (m) => { banner.textContent = m || ""; banner.hidden = !m; };
  form.onsubmit = async (e) => {
    e.preventDefault(); say("");
    const n = vd.validate(); if (n) return say(n === 1 ? "Please fix the highlighted field." : "Please fix the " + n + " highlighted fields.");
    const btn = form.querySelector("[type=submit]"); btn.disabled = true;
    const money = new Set([...form.querySelectorAll("input[data-money]")].map((i) => i.name));
    try { await onSubmit(Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, typeof v === "string" ? (money.has(k) ? v.replace(/,/g, "") : v).trim() : v]))); close(); }
    catch (err) { btn.disabled = false; say("Could not save: " + (err.message || err)); }
  };
  wireMoney(form);
  const first = form.querySelector("input:not([type=hidden]),textarea,.dd-btn,select:not([data-dd-ready])"); if (first) first.focus();
}
const field = (label, name, value = "", type = "text", attrs = "", cls = "") =>
  html`<label class="${cls}">${label}<input name="${name}" type="${type}" value="${value}" ${raw(attrs)}></label>`;
// An amount typed in digits: Indian commas as you type, and the amount in words underneath. attrs may carry min / step (as data-min / data-step); the saved value is the plain number.
const moneyField = (label, name, value = "", { min = 0, step = 0, required = false, placeholder = "", cls = "" } = {}) =>
  html`<label class="${cls}">${label}<input name="${name}" type="text" inputmode="decimal" maxlength="24" autocomplete="off" data-money data-min="${min}" ${raw(step ? `data-step="${step}"` : "")} ${raw(required ? "required" : "")} ${raw(placeholder ? `placeholder="${esc(placeholder)}"` : "")} value="${fmtIN(value)}"><small class="money-words" aria-live="polite"></small></label>`;
function wireMoney(root) {
  root.querySelectorAll("input[data-money]").forEach((inp) => {
    const out = inp.closest("label").querySelector(".money-words"), show = () => { if (out) out.textContent = inWords(inp.value); };
    inp.addEventListener("input", () => {
      const before = inp.value, pos = inp.selectionStart == null ? before.length : inp.selectionStart, sig = before.slice(0, pos).replace(/[^\d.]/g, "").length, next = fmtIN(before);
      if (next !== before) { inp.value = next; let n = 0, i = 0; for (; i < next.length && n < sig; i++) if (/[\d.]/.test(next[i])) n++; try { inp.setSelectionRange(i, i); } catch { /* not supported */ } }
      show();
    });
    show();
  });
}
// A pick-or-type field: a text input with a chevron that opens the full list of values already used; anything typed that is not in the list is kept as a new value.
const comboField = (label, name, value = "", { cls = "", placeholder = "" } = {}) =>
  html`<label class="${cls}">${label}<span class="combo-in"><input name="${name}" type="text" value="${value}" ${raw(placeholder ? `placeholder="${esc(placeholder)}"` : "")} autocomplete="off"><button type="button" class="combo-btn" tabindex="-1" aria-label="Show ${label} list"><i data-lucide="chevron-down"></i></button></span></label>`;
function wireCombo(root, name, getItems) {
  const input = root.querySelector(`input[name="${name}"]`); if (!input) return null;
  const sg = attachSuggest(input, getItems, null, { all: true, max: 60 }), btn = input.parentElement.querySelector(".combo-btn");
  if (btn) btn.addEventListener("mousedown", (e) => { e.preventDefault(); sg.toggle(); });
  return sg;
}
const selectField = (label, name, options, value = "", cls = "") =>
  html`<label class="${cls}">${label}<select name="${name}">${options.map((o) => html`<option ${o === value ? raw("selected") : raw("")}>${o}</option>`)}</select></label>`;

// ---------- property type + configuration (BHK) dropdown, shared by the lead forms and the project form ----------
// What can be built / sold under each type. The configuration dropdown follows the chosen type.
const CONFIGS = {
  Residential: ["1 BHK", "1.5 BHK", "2 BHK", "2.5 BHK", "3 BHK", "3.5 BHK", "4 BHK", "4.5 BHK", "5 BHK", "5.5 BHK", "6 BHK"],
  Commercial: ["Office Space", "Shop / Retail", "Showroom", "Co-working Space", "Warehouse / Godown", "Industrial Unit", "Commercial Plot", "Food Court / Mall Unit"],
  Villa: ["3 BHK Villa", "4 BHK Villa", "5 BHK Villa", "Row House", "Bungalow"],
  "Plot / Land": ["Residential Plot", "Commercial Plot", "NA Plot", "Farm Land", "Agricultural Land"],
  Other: ["Studio", "Serviced Apartment", "Penthouse", "Co-living", "Other"],
};
// Markup: the Type select + the Configuration dropdown. A type that is not in the list (older data) is kept as an option. `name` is the saved field.
const configPicker = ({ type = "", value = "", name = "bhk", typeLabel = "Property type", label = "Configuration (BHK)", search = false } = {}) => html`${selectField(typeLabel, "property_type", ["", ...Object.keys(CONFIGS), ...(type && !CONFIGS[type] ? [type] : [])], type || "")}
  <div class="full ms-wrap"><span class="ms-l">${label}</span><details class="ms" id="msBox"><summary id="msSum">Choose a type first</summary>${search ? raw('<div class="ms-search"><input type="search" id="msQ" placeholder="Search configurations…" aria-label="Search configurations" autocomplete="off"></div>') : raw("")}<div class="ms-list" id="msList"></div></details><input type="hidden" name="${name}" id="msVal" value="${value || ""}"></div>`;
// Wires the Type select to the checklist inside an open form (several can be chosen; saved as "2 BHK, 3 BHK").
function wireConfigs(root) {
  const type = root.querySelector('[name="property_type"]'), list = root.querySelector("#msList"), sum = root.querySelector("#msSum"), val = root.querySelector("#msVal"), box = root.querySelector("#msBox");
  if (!type || !list) return;
  let chosen = String(val.value || "").split(",").map((x) => x.trim()).filter(Boolean);
  const sync = () => { val.value = chosen.join(", "); sum.textContent = chosen.length ? chosen.join(", ") : type.value ? "Select configurations" : "Choose a type first"; sum.classList.toggle("empty", !chosen.length); };
  const q = root.querySelector("#msQ");
  const applyQ = () => {           // the search box only hides rows, so ticked options stay ticked and counted
    if (!q) return; const t = q.value.trim().toLowerCase(); let shown = 0;
    list.querySelectorAll(".ms-o").forEach((l) => { const hit = !t || l.textContent.toLowerCase().includes(t); l.hidden = !hit; if (hit) shown++; });
    let none = list.querySelector(".ms-nomatch"); if (!shown && list.querySelector(".ms-o")) { if (!none) { none = document.createElement("p"); none.className = "ms-none ms-nomatch"; none.textContent = "No match."; list.appendChild(none); } } else if (none) none.remove();
  };
  if (q) { q.addEventListener("input", applyQ); q.addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); }); }     // Enter in the search must not submit the whole form
  const build = () => {
    const opts = CONFIGS[type.value] || [];
    const known = Object.values(CONFIGS).flat();   // a pick that belongs to some type is dropped when it does not fit the current one (or no type is chosen); custom text from older entries is kept
    chosen = chosen.filter((c) => (type.value && opts.includes(c)) || !known.includes(c));
    const extra = chosen.filter((c) => !opts.includes(c));
    list.innerHTML = !type.value ? '<p class="ms-none">Pick a type first.</p>' : [...opts, ...extra].map((o) => `<label class="ms-o"><input type="checkbox" value="${esc(o)}" ${chosen.includes(o) ? "checked" : ""}><span>${esc(o)}</span></label>`).join("") || '<p class="ms-none">No presets for this type.</p>';
    list.querySelectorAll("input").forEach((c) => (c.onchange = () => { chosen = [...list.querySelectorAll("input:checked")].map((x) => x.value); sync(); }));
    applyQ();
    box.classList.toggle("off", !type.value); if (!type.value) box.open = false; sync();
  };
  type.addEventListener("change", build); build();
}
// ---- master lists from Settings (teams, departments, cities, localities) ----
const kn = (x) => String(x || "").trim().toLowerCase();
// A pick from a master list. A stored value that is not in the list is kept (shown as "not in list"); with an empty list the field stays free text.
const masterSelect = (label, name, list, value = "", cls = "") => list.length
  ? html`<label class="${cls}">${label}<select name="${name}" data-placeholder="— None —"><option value="">— None —</option>${list.map((o) => html`<option value="${o}" ${kn(o) === kn(value) ? raw("selected") : raw("")}>${o}</option>`)}
      ${value && !list.some((o) => kn(o) === kn(value)) ? html`<option value="${value}" selected>${value} (not in list)</option>` : raw("")}</select></label>`
  : field(label, name, value, "text", "", cls);
// City + dependent Locality. With no cities set up yet, `fallback` (the old free-text field) is shown instead.
function locPicker(m, { city = "", locality = "", cityName = "city", locName = "locality", cityLabel = "City", locLabel = "Locality", fallback, addLoc = false }) {
  if (!m.cities.length) return fallback;
  const c = m.cities.find((x) => kn(x.name) === kn(city)), locs = c ? m.localities.filter((l) => l.city_id === c.id).map((l) => l.name) : [];
  return html`${masterSelect(cityLabel, cityName, m.cities.map((x) => x.name), city)}
    <label>${locLabel}<select name="${locName}" data-placeholder="${c ? "— None —" : "Choose a city first"}" ${c || locality ? raw("") : raw("disabled")}><option value="">— None —</option>
      ${locs.map((o) => html`<option value="${o}" ${kn(o) === kn(locality) ? raw("selected") : raw("")}>${o}</option>`)}${locality && !locs.some((o) => kn(o) === kn(locality)) ? html`<option value="${locality}" selected>${locality} (not in list)</option>` : raw("")}</select>
      ${addLoc ? html`<button type="button" class="loc-add-btn" data-locadd ${c ? raw("") : raw("hidden")}><i data-lucide="plus"></i>Locality not listed? Add it</button>` : raw("")}</label>`;
}
// Keeps the Locality list in step with the chosen City inside an open form.
function wireLocations(root, m, cityName = "city", locName = "locality") {
  const city = root.querySelector(`select[name="${cityName}"]`), loc = root.querySelector(`select[name="${locName}"]`);
  if (!city || !loc) return;
  const addBtn = root.querySelector("[data-locadd]"), extras = [];          // localities typed for this form only (an employee cannot change the master list)
  const cityObj = () => m.cities.find((x) => kn(x.name) === kn(city.value));
  const namesFor = (c) => c ? [...m.localities.filter((l) => l.city_id === c.id).map((l) => l.name), ...extras.filter((x) => x.city_id === c.id).map((x) => x.name)].filter((n, i, a) => a.findIndex((y) => kn(y) === kn(n)) === i).sort((x, y) => x.localeCompare(y)) : [];
  const fill = () => {
    const c = cityObj(), keep = loc.value, locs = namesFor(c);
    loc.innerHTML = '<option value="">— None —</option>' + locs.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join("");
    if (keep && locs.some((o) => kn(o) === kn(keep))) loc.value = locs.find((o) => kn(o) === kn(keep));
    loc.disabled = !c; loc.dataset.placeholder = c ? "— None —" : "Choose a city first";
    if (loc._dd) loc._dd.refresh();
    if (addBtn) { addBtn.hidden = !c; const r = root.querySelector(".loc-add-row"); if (r) r.remove(); }
  };
  city.addEventListener("change", fill);
  if (addBtn) addBtn.addEventListener("click", () => {
    if (root.querySelector(".loc-add-row")) return root.querySelector(".loc-add-row input").focus();
    const row = document.createElement("div"); row.className = "loc-add-row";
    row.innerHTML = '<input type="text" maxlength="80" placeholder="New locality name" aria-label="New locality name" autocomplete="off"><button type="button" class="btn sm gold" data-ok>Add</button><button type="button" class="btn sm" data-no>Cancel</button>';
    addBtn.after(row); const inp = row.querySelector("input"); inp.focus();
    const save = async () => {
      const c = cityObj(), name = inp.value.replace(/\s+/g, " ").trim(); if (!c || !name) { inp.focus(); return; }
      const have = namesFor(c).find((o) => kn(o) === kn(name));
      if (!have) {
        const admin = !!(window.ME && window.ME.role === "admin");
        if (admin) { const ok = row.querySelector("[data-ok]"); ok.disabled = true; try { await Data.addMasters("localities", [{ name, city_id: c.id }]); m.localities.push({ id: "new-" + Date.now(), city_id: c.id, name }); toast("Locality added to Settings"); } catch (e) { ok.disabled = false; toast("Could not add: " + (e.message || e)); return; } }
        else { extras.push({ city_id: c.id, name }); toast("Added for this lead. Ask an admin to add it in Settings → Localities for everyone."); }
      }
      fill(); const pick = namesFor(c).find((o) => kn(o) === kn(name)); loc.value = pick; loc.dispatchEvent(new Event("change", { bubbles: true })); loc.dataset.req = "1"; if (loc._dd) loc._dd.refresh();
    };
    row.querySelector("[data-ok]").onclick = save; row.querySelector("[data-no]").onclick = () => row.remove();
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); save(); } else if (e.key === "Escape") { e.stopPropagation(); row.remove(); addBtn.focus(); } });
  });
}
// Designation depends on the Department: the dropdown lists that department's designations. With no designations set up yet it stays free text.
function designationPicker(m, { department = "", value = "", placeholder = "" }) {
  const dep = m.departments.find((d) => kn(d.name) === kn(department)), list = dep ? m.designations.filter((x) => x.department_id === dep.id).map((x) => x.name) : [];
  if (!m.departments.length || !m.designations.length) return field("Designation", "designation", value, "text", 'placeholder="' + esc(placeholder) + '"');
  return html`<label>Designation<select name="designation" data-placeholder="${dep ? "— None —" : "Choose a department first"}"><option value="">— None —</option>${list.map((o) => html`<option value="${o}" ${kn(o) === kn(value) ? raw("selected") : raw("")}>${o}</option>`)}${value && !list.some((o) => kn(o) === kn(value)) ? html`<option value="${value}" selected>${value} (not in list)</option>` : raw("")}</select></label>`;
}
function wireDesignations(root, m) {
  const dep = root.querySelector('[name="department"]'), des = root.querySelector('select[name="designation"]'); if (!dep || !des) return;
  dep.addEventListener("change", () => {
    const d = m.departments.find((x) => kn(x.name) === kn(dep.value)), keep = des.value, list = d ? m.designations.filter((x) => x.department_id === d.id).map((x) => x.name) : [];
    des.innerHTML = '<option value="">— None —</option>' + list.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join("");
    if (keep && list.some((o) => kn(o) === kn(keep))) des.value = list.find((o) => kn(o) === kn(keep));
    des.dataset.placeholder = d ? "— None —" : "Choose a department first"; if (des._dd) des._dd.refresh();
  });
}
// "Wakad, Pune" -> { city: "Pune", locality: "Wakad" } when the last part is a known city; anything else stays as it is, in the City box
function splitLocation(loc, m) {
  const parts = String(loc || "").split(",").map((x) => x.trim()).filter(Boolean), c = parts.length && m.cities.find((x) => kn(x.name) === kn(parts[parts.length - 1]));
  return c ? { city: c.name, locality: parts.slice(0, -1).join(", ") } : { city: String(loc || "").trim(), locality: "" };
}
const joinLocation = (f) => [f.locality, f.city].filter(Boolean).join(", ");

// Budget as a range slider: two handles over fixed steps (₹10 L … ₹5 Cr+); saved as text such as "₹ 70L – 1.2Cr" like before.
const BUDGET_STEPS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 120, 150, 175, 200, 250, 300, 350, 400, 450, 500, 501];     // lakh; the last step is "5 Cr+"
const budgetText = (v, top) => (top ? "5Cr+" : v >= 100 ? String(Math.round(v) / 100).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "") + "Cr" : v + "L");
const budgetRange = (lo, hi) => { const n = BUDGET_STEPS.length - 1, a = budgetText(BUDGET_STEPS[lo], lo === n), b = budgetText(BUDGET_STEPS[hi], hi === n); return "₹ " + (lo === hi ? a : a + " – " + b); };
const budgetField = () => html`<label class="full bud-f">Budget range *<span class="bud-show" id="budShow">Drag the handles to set a range</span>
  <span class="bud-wrap"><span class="bud-track"></span><span class="bud-fill" id="budFill"></span>
    <input type="range" id="budLo" min="0" max="${BUDGET_STEPS.length - 1}" step="1" value="4" aria-label="Minimum budget"><input type="range" id="budHi" min="0" max="${BUDGET_STEPS.length - 1}" step="1" value="9" aria-label="Maximum budget"></span>
  <span class="bud-scale"><i>₹10 L</i><i>₹1 Cr</i><i>₹5 Cr+</i></span><input class="bud-val" name="budget" type="text" readonly tabindex="-1" autocomplete="off"></label>`;
function wireBudget(root) {
  const lo = root.querySelector("#budLo"), hi = root.querySelector("#budHi"), out = root.querySelector('input[name="budget"]'), show = root.querySelector("#budShow"), fill = root.querySelector("#budFill"); if (!lo || !hi || !out) return;
  const max = BUDGET_STEPS.length - 1, paint = () => { fill.style.left = (Number(lo.value) / max) * 100 + "%"; fill.style.right = 100 - (Number(hi.value) / max) * 100 + "%"; };
  const set = (e) => {
    let a = Number(lo.value), z = Number(hi.value); if (a > z) { if (e && e.target === lo) a = z; else z = a; lo.value = a; hi.value = z; }
    out.value = budgetRange(a, z); show.textContent = out.value; show.classList.add("on"); paint(); out.dispatchEvent(new Event("input", { bubbles: true }));     // the first touch fills the field; until then it is empty and required
  };
  lo.addEventListener("input", set); hi.addEventListener("input", set); paint();
}
// Who can be assigned for a project: its team (Projects page), plus members whose own project list names it; with no team set, everyone active.
function projectAssignees(projectName, props, team, pms) {
  const active = (team || []).filter((m) => m.status === "Active"), proj = resolveProject(props.projects, projectName);
  if (!proj) return { list: active, note: String(projectName || "").trim() ? "This project is not registered, so everyone is listed." : "" };
  const ids = new Set((pms || []).filter((x) => x.project_id === proj.id && !x.paused).map((x) => x.member_id));
  const mine = active.filter((m) => ids.has(m.id) || (m.projects || []).some((p) => resolveProject(props.projects, p) && resolveProject(props.projects, p).id === proj.id));
  return mine.length ? { list: mine, note: "" } : { list: active, note: "No team is set for this project yet, so everyone is listed." };
}
const LEAD_SOURCES = ["Website", "Meta Ads", "Google Ads", "Referral", "WhatsApp", "Walk-in", "Channel Partner", "Raw Data", "Others"];
// The Developer follows the chosen Project: filled from the registered project and locked (not editable). `strict` = the project can only be picked from the
// registered list, so the box stays locked and empty until one is chosen; otherwise (a project that is not registered, or one with no developer on record) it stays editable.
function bindDeveloper(pj, dv, projects, { strict = false } = {}) {
  if (!pj || !dv) return;
  const kk = (x) => String(x || "").trim().toLowerCase(), lock = (on, ph) => { dv.readOnly = on; dv.classList.toggle("locked", on); if (ph !== undefined) dv.placeholder = ph; };
  const sync = () => {
    const hit = projects.find((p) => kk(p.name) === kk(pj.value));
    if (hit && hit.developer) { dv.value = hit.developer; lock(true, ""); }
    else if (strict && !pj.value.trim()) { dv.value = ""; lock(true, "Fills in when you choose a project"); }
    else { if (dv.readOnly) dv.value = ""; lock(false, hit ? "No developer on record: type one" : "Type the developer"); }
    dv.dispatchEvent(new Event("change", { bubbles: true }));
  };
  ["input", "change"].forEach((ev) => pj.addEventListener(ev, sync)); sync();
}
// "Channel partner" pick for a lead: active partners (plus the one already on the lead, even if inactive); blank = none.
const partnerPick = (partners, value, { cls = "full", hidden = false } = {}) => html`<label class="${cls}" data-partner ${hidden ? raw('style="display:none"') : raw("")}>Channel partner<select name="channel_partner_id" data-search data-placeholder="Search and choose a partner"><option value="">— None —</option>${partners.filter((p) => p.status !== "Inactive" || String(p.id) === String(value)).map((p) => html`<option value="${p.id}" ${String(p.id) === String(value) ? raw("selected") : raw("")}>${p.firm || p.name}${p.status === "Inactive" ? " (inactive)" : ""}</option>`)}</select>${partners.length ? raw("") : html`<small class="asg-note">No channel partners yet. An admin can add them in Settings.</small>`}</label>`;
async function openAddLead(done, preset = {}) {
  const m = await Data.mastersCached().catch(() => ({ teams: [], departments: [], cities: [], localities: [], designations: [] }));
  const props = await Data.getPropertyNames().catch(() => ({ projects: [], developers: [] })), partners = await Data.partnersCached();
  const isAdm = !!(window.ME && window.ME.role === "admin");     // only admins choose the owner; an employee's new lead is always theirs
  let team = [], pms = []; if (isAdm) { [team, pms] = await Promise.all([Data.getTeamCached().catch(() => []), Data.getProjectMembers().catch(() => [])]); }
  const req = (label, name, value, type, extra = "") => field(label + " *", name, value, type, "required " + extra), kk0 = (x) => String(x || "").trim().toLowerCase();
  openModal("Add Lead", html`<div class="form">
    ${req("Name", "name", "", "text")}${req("Mobile (10 digits)", "mobile", "", "tel", 'pattern="[0-9+ \\-]{10,15}"')}
    ${field("Email", "email", "", "email")}
    ${configPicker({ typeLabel: "Property type *", label: "Configuration (BHK) *" })}<small class="f-err full" id="bhkErr" role="alert"></small>
    ${budgetField()}
    ${props.projects.length ? html`<label>Project *<select name="project" data-search data-placeholder="Search and choose a project"><option value="">Select project…</option>${props.projects.map((p) => html`<option value="${p.name}" ${kk0(p.name) === kk0(preset.project) ? raw("selected") : raw("")}>${p.name}</option>`)}${preset.project && !props.projects.some((p) => kk0(p.name) === kk0(preset.project)) ? html`<option value="${preset.project}" selected>${preset.project}</option>` : raw("")}</select></label>`
      : comboField("Project *", "project", preset.project || "", { placeholder: "No projects registered yet: type a name" })}
    ${props.projects.length ? field("Developer *", "developer", preset.developer || "", "text", 'readonly aria-readonly="true"') : comboField("Developer *", "developer", preset.developer || "", { placeholder: "Pick a developer or type a new one" })}
    ${locPicker(m, { cityLabel: "City *", locLabel: "Locality *", addLoc: true, fallback: field("Location *", "location", "", "text", "required") })}
    ${isAdm ? html`<label class="full" id="asgLab">Assign RM / agent *<select name="assign" data-placeholder="Choose a project first" disabled><option value="">Choose a project first</option></select><small class="asg-note" id="asgNote"></small></label>` : raw("")}
    <label>Source *<select name="source" data-placeholder="Select source…"><option value="">Select source…</option>${LEAD_SOURCES.map((o) => html`<option>${o}</option>`)}</select></label>
    ${partnerPick(partners, "", { cls: "", hidden: true })}
    <label>Status<input value="New Leads" disabled readonly aria-readonly="true"><small class="asg-note">New leads always start here.</small></label></div>`,
    async (f) => {
      f.status = "New Leads";     // a lead added by hand always starts here; the form shows it read-only
      if (f.source !== "Channel Partner") f.channel_partner_id = "";     // a partner is only kept for leads that came through one
      if ("city" in f) f.location = joinLocation(f);
      if (!f.bhk) throw new Error("Choose at least one configuration");
      if (!String(f.developer || "").trim()) throw new Error("This project has no developer on record. Type the developer.");
      f.requirement = [f.property_type, f.bhk].filter(Boolean).join(" · ");     // the old "Requirement" box is gone: it is built from the type and configuration
      if (isAdm) { const who = team.find((t) => String(t.id) === String(f.assign)); if (!who) throw new Error("Choose who the lead is assigned to"); f.agent = who.name; f.agentEmail = who.email || null; }
      await Data.addLead(f); toast("Lead added"); done && done();
    });
  const mod = document.querySelector(".overlay.open .modal") || document; wireConfigs(mod); wireLocations(mod, m); wireDuplicateCheck(mod); wireBudget(mod);
  { const src = mod.querySelector('select[name="source"]'), pl = mod.querySelector("[data-partner]"), ps = pl && pl.querySelector("select");     // the partner pick appears only for the Channel Partner source (and is required when there are partners to pick)
    if (src && ps) { const sync = () => { const on = src.value === "Channel Partner"; pl.style.display = on ? "" : "none"; ps.dataset.req = on && partners.some((p) => p.status !== "Inactive") ? "1" : ""; if (!on) { ps.value = ""; if (ps._dd) ps._dd.refresh(); } }; src.addEventListener("change", sync); sync(); } }
  // the project is picked from the registered list; its developer follows and cannot be edited
  const pj = mod.querySelector('[name="project"]'), dv = mod.querySelector('input[name="developer"]');
  if (pj && pj.tagName === "INPUT") wireCombo(mod, "project", () => props.projects.map((p) => p.name));
  if (dv && !dv.parentElement.querySelector(".combo-btn")) bindDeveloper(pj, dv, props.projects, { strict: pj && pj.tagName === "SELECT" });
  else if (dv) wireCombo(mod, "developer", () => props.developers);
  // a city with no localities set up cannot demand one
  const city = mod.querySelector('select[name="city"]'), loc = mod.querySelector('select[name="locality"]');
  if (city && loc) city.addEventListener("change", () => { loc.dataset.req = loc.options.length > 1 ? "1" : ""; });
  // the assignee list follows the project
  const asg = mod.querySelector('select[name="assign"]'), note = mod.querySelector("#asgNote");
  if (asg && pj) {
    const fill = () => {
      const { list, note: why } = projectAssignees(pj.value, props, team, pms), keep = asg.value, has = !!pj.value.trim();
      asg.innerHTML = `<option value="">${has ? "Select RM / agent…" : "Choose a project first"}</option>` + (has ? list.map((t) => `<option value="${t.id}">${esc(t.name)} · ${esc(t.designation || (t.kind === "rm" ? "Relationship Manager" : "Agent"))}</option>`).join("") : "");
      if (keep && list.some((t) => String(t.id) === keep)) asg.value = keep;
      asg.disabled = !has; asg.dataset.placeholder = has ? "Select RM / agent…" : "Choose a project first"; note.textContent = why; if (asg._dd) asg._dd.refresh();
    };
    ["input", "change"].forEach((ev) => pj.addEventListener(ev, fill)); fill();
  }
  // Configuration has no label/input of its own, so its "required" check runs here before the form's own submit handling
  const form = mod.closest ? mod.closest("form") || mod : mod, bErr = mod.querySelector("#bhkErr"), bVal = mod.querySelector("#msVal");
  if (form && bVal) { form.addEventListener("submit", (e) => { if (!bVal.value) { bErr.textContent = "Choose at least one configuration"; mod.querySelector("#msBox").classList.add("bad"); } }, true); mod.querySelector("#msList").addEventListener("change", () => { if (bVal.value) { bErr.textContent = ""; mod.querySelector("#msBox").classList.remove("bad"); } }); }
}
// Transfer one or many leads to another team member. Admins can pick anyone; employees can pick other employees that have a login (the database decides).
async function openTransfer(leads, done) {
  leads = (Array.isArray(leads) ? leads : [leads]).filter(Boolean);
  if (!leads.length) return toast("Tick the leads you want to transfer first");
  const emp = !!(window.ME && window.ME.role === "employee"); let targets;
  try { targets = await Data.getTransferTargets(); } catch (e) { return toast("Could not load the team: " + e.message); }
  const owners = new Set(leads.map((l) => String(l.agent || "").trim().toLowerCase())), list = leads.length === 1 && owners.size === 1 ? targets.filter((t) => t.name.trim().toLowerCase() !== [...owners][0]) : targets;
  if (!list.length) return toast(emp ? "There is no other team member with a login to transfer to yet. Ask an admin to create one." : "Add team members first in Agents & Teams.");
  const n = leads.length, who = n === 1 ? leads[0].name + " (" + leads[0].id + ")" : n + " leads" + (n <= 3 ? ": " + leads.map((l) => l.name).join(", ") : "");
  openModal("Transfer " + (n === 1 ? "lead" : n + " leads"), html`<div class="form"><p class="sub full">${who}</p>
    <label class="full">Transfer to *<select name="to" required data-placeholder="— Choose —"><option value="">— Choose —</option>${list.map((t) => html`<option value="${t.id}">${t.name}${[t.designation, t.department].filter(Boolean).length ? " · " + [t.designation, t.department].filter(Boolean).join(", ") : ""}</option>`)}</select></label>
    <label class="full">Note (optional)<textarea name="note" rows="2" maxlength="300" placeholder="e.g. Client prefers Hindi, site visit is fixed for Saturday"></textarea></label>
    <p class="sub full">${emp ? "After the transfer you will no longer see " + (n === 1 ? "this lead" : "these leads") + ". The new owner is told on the lead's timeline." : "The new owner also becomes the contact for the lead's email alerts, and the move is written on its timeline."}</p></div>`,
    async (f) => {
      const to = Number(f.to); if (!to) throw new Error("Choose who to transfer to");
      const moved = await Data.transferLeads(leads.map((l) => l.dbId), to, f.note), name = (list.find((t) => t.id === to) || {}).name || "them";
      toast(moved ? moved + " lead" + (moved === 1 ? "" : "s") + " transferred to " + name + (moved < n ? " (" + (n - moved) + " skipped)" : "") : "Nothing was transferred (already with " + name + ")");
      if (done) await done(moved);
    }, "Transfer");
}
// Warns under a date field when the chosen day is a holiday or the weekly off (Sunday). It never blocks saving.
function wireHolidayNote(root, name) {
  const inp = root && root.querySelector(`[name="${name}"]`), lab = inp && inp.closest("label"); if (!lab) return;
  const note = document.createElement("div"); note.className = "hol-note full"; note.setAttribute("role", "status"); note.hidden = true; lab.after(note);
  const check = async () => {
    const d = inp.value ? new Date(inp.value) : null; if (!d || isNaN(d)) { note.hidden = true; return; }
    const h = holidayOn(await Data.holidaysCached().catch(() => []), d), msg = h ? "That day is a holiday: " + h.name + "." : d.getDay() === 0 ? "That day is a Sunday (weekly off)." : "";
    note.textContent = msg ? "⚠ " + msg + " You can still save it." : ""; note.hidden = !msg;
  };
  inp.addEventListener("change", check); inp.addEventListener("input", check); check();
}
// Warns while typing a mobile number or an email that has enquired before (counts every enquiry, including other people's; no contact details are shown).
// A repeat only counts for the same project, by the same phone OR the same email: someone who enquired about other projects only is treated as a new enquiry.
function wireDuplicateCheck(root) {
  const mob = root.querySelector('[name="mobile"]'); if (!mob || !mob.closest("label")) return;
  const proj = root.querySelector('[name="project"]'), mail = root.querySelector('[name="email"]');
  const note = document.createElement("div"); note.className = "dup-note full"; note.setAttribute("role", "status"); note.hidden = true; mob.closest("label").after(note);
  let timer, last = "";
  const check = async () => {
    const d = digits(mob.value).slice(-10), pj = proj ? proj.value.trim() : "", em = mail ? mail.value.trim() : "", okMail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em);
    if (d.length < 10 && !okMail) { note.hidden = true; last = ""; return; } const key = d + "|" + pj + "|" + (okMail ? em.toLowerCase() : ""); if (key === last) return; last = key;
    try { const r = await Data.phoneMatches(d.length === 10 ? mob.value : "", pj, okMail ? em : ""); if (!r) { note.hidden = true; return; }
      const who = d.length === 10 && okMail ? "number or email" : okMail && d.length < 10 ? "email" : "number", same = pj ? Number(r.same_cnt) : Number(r.cnt), times = `${esc(r.cnt)} time${r.cnt === 1 ? "" : "s"}`,
        tail = `, last on ${esc(fmtDay(r.last_at))}${r.owner ? ", with " + esc(r.owner) : ""}${r.project ? " for " + esc(r.project) : ""}`;
      note.innerHTML = pj && same === 0
        ? `<b>Known ${who}:</b> it has enquired ${times}${tail}, but never about ${esc(pj)}, so it counts as a <b>new enquiry</b> for this project. You can still add it.`
        : pj && same < r.cnt ? `<b>Already in the CRM:</b> this ${who} has enquired ${times} (${same} about ${esc(pj)})${tail}. You can still add it.`
        : `<b>Already in the CRM:</b> this ${who} has enquired ${times}${tail}. You can still add it.`;
      note.hidden = false;
    } catch { note.hidden = true; }
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(check, 350); };
  [mob, proj, mail].filter(Boolean).forEach((el) => { el.addEventListener("input", later); el.addEventListener("blur", check); el.addEventListener("change", check); });
}
// A required "Reason" pick that appears under Status only when the lead is moved to Spam or Booking Cancelled.
const reasonField = () => html`<label class="full" data-reason style="display:none">Reason *<select name="reason" disabled data-placeholder="Select a reason…"><option value="">Select a reason…</option></select></label>`;
function wireReason(root, current) {
  const st = root.querySelector('select[name="status"]'), r = root.querySelector('select[name="reason"]'); if (!st || !r) return;
  const lab = r.closest("label");
  const sync = () => {
    const on = st.value !== current && needsReason(st.value);
    lab.style.display = on ? "" : "none"; r.disabled = !on; r.dataset.req = on ? "1" : "";
    r.innerHTML = '<option value="">Select a reason…</option>' + (on ? STAGE_REASONS[st.value].map((o) => `<option>${esc(o)}</option>`).join("") : "");
    r.value = ""; if (r._dd) r._dd.refresh();
  };
  st.addEventListener("change", sync); sync();
}
const NOTE_OUTCOMES = ["Interested", "Call back later", "Not reachable", "Site visit planned", "Negotiating price", "Not interested"];
// Read-only "last note" card for the edit form: newest timeline note, else the note written when the lead was created.
function lastNoteBox(lead) {
  const notes = [...(lead.acts || [])].filter((a) => ["Note", "Follow-up scheduled"].includes(a.title) && a.description).sort((a, b) => new Date(a.at) - new Date(b.at)), last = notes[notes.length - 1];
  const body = last ? last.description : lead.notes;
  return html`<div class="full ln-card"><div class="ln-h">Last note${notes.length > 1 ? html` <span class="muted">· ${notes.length} notes in history</span>` : raw("")}</div>
    <div class="ln-b">${body || "No notes yet."}</div>${last ? html`<div class="muted ln-m">${fmtDate(last.at)}${last.by ? " • " + last.by : ""}</div>` : lead.notes && lead.createdAt ? html`<div class="muted ln-m">Added with the enquiry · ${fmtDate(lead.createdAt)}${lead.addedBy ? " • " + lead.addedBy : ""}</div>` : raw("")}</div>`;
}
async function openEditLead(lead, done) {
  // "Assigned agent" is a pick from the team (Agents & Teams) so the name always matches and the lead's email address follows the person.
  let team = []; try { team = await Data.getTeamCached(); } catch { team = []; }
  const partners = await Data.partnersCached(), showPartner = lead.source === "Channel Partner" || !!lead.partnerId;     // shown for leads that came through a partner
  const emp = !!(window.ME && window.ME.role === "employee");     // employees work their own leads: no reassigning
  const m = await Data.mastersCached().catch(() => ({ teams: [], departments: [], cities: [], localities: [], designations: [] })), at = splitLocation(lead.location, m);
  const k = (n) => String(n || "").trim().toLowerCase(), cur = lead.agent || "", match = team.find((m) => k(m.name) === k(cur));
  const KINDS = { agent: "Agent", rm: "Relationship Manager" };
  const agentField = emp ? raw("") : team.length
    ? html`<label>Assigned agent<select name="agent" data-placeholder="— Unassigned —"><option value="">— Unassigned —</option>
        ${team.filter((m) => m.status === "Active").map((m) => html`<option value="${m.name}" ${match && match.id === m.id ? raw("selected") : raw("")}>${m.name} · ${KINDS[m.kind] || "Agent"}</option>`)}
        ${cur && (!match || match.status !== "Active") ? html`<option value="${cur}" selected>${cur} (${match ? "inactive" : "not on team"})</option>` : raw("")}</select></label>`
    : field("Assigned agent", "agent", cur);
  openModal("Edit " + lead.name, html`<div class="form">
    ${selectField("Status", "status", stageChoices(lead), lead.status)}${isStageLocked(lead) ? html`<p class="full muted" style="font-size:12px;margin:-4px 0 0">Booked leads can only be cancelled or moved to Post Sale.</p>` : raw("")}${reasonField()}${field("Next follow-up", "follow_up", toLocalInput(lead.followUpTs), "datetime-local")}
    ${agentField}${showPartner ? partnerPick(partners, lead.partnerId || "", { cls: "" }) : raw("")}${selectField("Priority", "priority", ["", "A (High Priority)", "B (Medium)", "C (Low)"], lead.priority)}
    ${field("Budget", "budget", lead.budget)}${locPicker(m, { city: at.city, locality: at.locality, addLoc: true, fallback: field("Location", "location", lead.location) })}
    ${configPicker({ type: lead.propertyType, value: lead.bhk })}
    ${lastNoteBox(lead)}
    <label class="full">New note <span class="muted" style="font-weight:400">(optional — what was the outcome of the discussion?)</span><textarea name="new_note" rows="3" placeholder="What did the customer say? Next step?"></textarea></label>
    <div class="full snooze" role="group" aria-label="Quick outcomes">${NOTE_OUTCOMES.map((o) => html`<button type="button" class="snz" data-outcome="${o}">${o}</button>`)}</div></div>`,
    async (f) => {
      const changed = !emp && k(f.agent) !== k(cur), who = team.find((m) => k(m.name) === k(f.agent));
      const toBooking = needsBookingDetails(lead.status, f.status);     // Booking Done asks for the deal details after the other changes are saved
      if (toBooking) f.status = lead.status;
      const toVisit = needsVisitDetails(lead, f.status) ? f.status : null;     // Visit Scheduled / Visit Done ask for the visit details after the other changes are saved
      if (toVisit) f.status = lead.status;
      const patch = { status: f.status, ...(f.status === lead.status ? {} : needsReason(f.status) ? { lostReason: f.reason } : needsReason(lead.status) ? { lostReason: "" } : {}), followUp: fromLocalInput(f.follow_up), ...(emp ? {} : { agent: f.agent }), ...(showPartner ? { partnerId: f.channel_partner_id || "" } : {}), priority: f.priority, budget: f.budget, location: "city" in f ? joinLocation(f) : f.location, propertyType: f.property_type, bhk: f.bhk };
      if (changed && team.length) patch.agentEmail = who ? who.email : null;     // a team member brings their own email; unassigning clears it
      await Data.updateLead(lead.dbId, patch);
      if (changed) { try { await Data.addActivity(lead, "Assigned", f.agent ? "Assigned to " + f.agent + (cur ? " (was " + cur + ")" : "") : "Unassigned (was " + cur + ")"); } catch { /* the assignment itself is saved */ } }
      const note = String(f.new_note || "").trim(); let noteFailed = false;
      if (note) { try { await Data.addNote(lead, note); } catch { noteFailed = true; } }
      toast(noteFailed ? "Saved, but the note could not be added — add it again from the lead" : note ? "Saved · note added" : "Saved"); done && done();
      if (toBooking) setTimeout(() => openBooking(lead, done), 0);
      if (toVisit) setTimeout(() => openVisitStage(lead, toVisit, done), 0);
    });
  const mod = document.querySelector(".overlay.open .modal") || document;
  mod.querySelectorAll("[data-outcome]").forEach((b) => b.addEventListener("click", () => {
    const t = mod.querySelector('[name="new_note"]'), v = b.dataset.outcome; if (!t) return;
    t.value = t.value.trim() ? t.value.replace(/\s+$/, "") + ". " + v : v; t.focus();
  }));
  wireConfigs(mod); wireLocations(mod, m); wireReason(mod, lead.status);
}
function openNote(lead, done) {
  openModal("Add Note", html`<div class="form"><label class="full">Note *<textarea name="text" rows="4" required></textarea></label></div>`,
    async (f) => { await Data.addNote(lead, f.text.trim()); toast("Note added"); done && done(); });
}
// One-tap times for a follow-up / snooze: set the date box and let the holiday note and any listeners react.
function snoozePresets() {
  const at = (days, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d; };
  const nextMon = () => { const d = at(0, 10), add = ((8 - d.getDay()) % 7) || 7; d.setDate(d.getDate() + add); return d; };
  const inHr = (n) => { const d = new Date(Date.now() + n * 3600e3); d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0); return d; };
  return [["In 1 hour", inHr(1)], ["Today 6 PM", at(0, 18)], ["Tomorrow 10 AM", at(1, 10)], ["In 2 days", at(2, 10)], ["Next Monday", nextMon()], ["In 1 week", at(7, 10)]].filter(([, d]) => d.getTime() > Date.now() + 60e3);
}
function openFollowUp(lead, done) {
  openModal("Add Follow-up", html`<div class="form"><div class="full snooze" role="group" aria-label="Quick times">${snoozePresets().map(([l, d]) => html`<button type="button" class="snz" data-snz="${toLocalInput(d.toISOString())}">${l}</button>`)}</div>
    ${field("Date & time *", "follow_up", toLocalInput(lead.followUpTs), "datetime-local", "required", "full")}
    <label class="full">Follow-up note (optional)<textarea name="note" rows="3" placeholder="e.g. Share pricing and book a site visit"></textarea></label></div>`,
    async (f) => { await Data.scheduleFollowUp(lead, fromLocalInput(f.follow_up), (f.note || "").trim()); toast("Follow-up scheduled"); done && done(); });
  const fm = document.querySelector(".overlay.open .modal"), fi = fm && fm.querySelector('[name="follow_up"]');
  if (fm && fi) fm.querySelectorAll("[data-snz]").forEach((b) => b.addEventListener("click", () => { fi.value = b.dataset.snz; fi.dispatchEvent(new Event("input", { bubbles: true })); fi.dispatchEvent(new Event("change", { bubbles: true })); fm.querySelectorAll("[data-snz]").forEach((x) => x.classList.toggle("on", x === b)); }));
  wireHolidayNote(document.querySelector(".overlay.open .modal"), "follow_up");
}
// Ready-made WhatsApp messages: pick one, adjust the text, and it opens in WhatsApp for this lead.
const WA_TEMPLATES = [
  ["Introduction", "Hi {name}, this is {agent} from Keys99. Thank you for your interest in {project}. When would be a good time to talk?"],
  ["Share details", "Hi {name}, sharing the details of {project} as discussed. Happy to answer any questions or arrange a site visit."],
  ["Site visit invite", "Hi {name}, would you like to visit {project} this weekend? I can arrange a convenient slot for you."],
  ["Visit reminder", "Hi {name}, a friendly reminder about your site visit to {project}. Please let me know if you need directions."],
  ["Follow-up", "Hi {name}, just following up on {project}. Do you have any questions I can help with?"],
  ["Thank you", "Hi {name}, thank you for visiting {project}. Please share your thoughts, and I am happy to help with the next steps."],
];
function openWhatsApp(lead) {
  const first = String(lead.name || "").trim().split(/\s+/)[0] || "there", agent = lead.agent || (window.ME && (window.ME.name || "")) || "your advisor", proj = lead.project || "our project";
  const fill = (t) => t.replace(/\{name\}/g, first).replace(/\{agent\}/g, agent).replace(/\{project\}/g, proj);
  openModal("WhatsApp " + (lead.name || ""), html`<div class="form"><div class="full snooze" role="group" aria-label="Message templates">${WA_TEMPLATES.map(([l], n) => html`<button type="button" class="snz ${n === 0 ? "on" : ""}" data-tpl="${n}">${l}</button>`)}</div>
    <label class="full">Message<textarea name="text" rows="5" maxlength="1000">${fill(WA_TEMPLATES[0][1])}</textarea></label>
    <small class="full muted">Opens WhatsApp with this text for ${lead.mobile || "this lead"}. You can edit it before sending.</small></div>`,
    async (f) => { const txt = String(f.text || "").trim(); if (!txt) throw new Error("Write a message first"); if (!lead.mobile || waHref(lead.mobile) === "#") throw new Error("This lead has no mobile number"); window.open(waHref(lead.mobile) + "?text=" + encodeURIComponent(txt), "_blank", "noopener"); }, "Open WhatsApp");
  const m = document.querySelector(".overlay.open .modal"), ta = m && m.querySelector('[name="text"]');
  if (m && ta) m.querySelectorAll("[data-tpl]").forEach((b) => b.addEventListener("click", () => { ta.value = fill(WA_TEMPLATES[Number(b.dataset.tpl)][1]); m.querySelectorAll("[data-tpl]").forEach((x) => x.classList.toggle("on", x === b)); ta.focus(); }));
}
async function openSiteVisit(lead, done) {
  const names = await projectNames();
  openModal("Schedule Site Visit", html`<div class="form">
    ${names.length ? projectPick(names, lead.project || "", { cls: "" }) : field("Project", "project", lead.project)}${field("Date & time *", "visit_at", "", "datetime-local", "required")}
    ${selectField("Status", "status", ["Scheduled", "Confirmed", "Completed", "Cancelled"])}</div>`,
    async (f) => {
      await Data.addSiteVisit({ enquiry_id: lead.dbId, project: f.project || null, visit_at: fromLocalInput(f.visit_at), status: f.status });
      if (["New Leads", "Contacted", "Interested"].includes(lead.status)) await Data.updateLead(lead.dbId, { status: "Visit Scheduled" });
      toast("Site visit scheduled"); done && done();
    });
  wireHolidayNote(document.querySelector(".overlay.open .modal"), "visit_at");
}
// Moving a lead INTO Booking Done always asks for the booking details first (from any stage that is not already Booking Done / Post Sale).
const needsBookingDetails = (from, to) => to === "Booking Done" && !BOOKED.includes(from);
// Same project? Mirrors the database: each name is first resolved to a REGISTERED project (exact name wins, else the longest registered name it matches loosely);
// two names that resolve to different registered projects are different even when one starts with the other ("Oak" vs "Oak Residency").
// Names that do not resolve fall back to the loose rule (equal, or one is a prefix of the other).
const projKey = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
// The registered project a typed name belongs to (exact first, then the longer name, then the lower id: the same order as project_for_name), or undefined.
const resolveProject = (projects, name) => { const k = projKey(name); return (projects || []).map((p) => ({ n: p.name, k: projKey(p.name), id: p.id })).filter((p) => p.k.length >= 3 && k.length >= 3 && (p.k === k || k.startsWith(p.k) || p.k.startsWith(k)))
    .sort((m, n) => (n.k === k) - (m.k === k) || n.n.length - m.n.length || (m.id ?? 0) - (n.id ?? 0))[0]; };
function sameRegisteredProject(projects, a, b) {
  const x = projKey(a), y = projKey(b);
  const ra = resolveProject(projects, a), rb = resolveProject(projects, b);
  if (ra && rb) return ra.k === rb.k;
  return x === y || (x.length >= 3 && y.length >= 3 && (x.startsWith(y) || y.startsWith(x)));
}
async function openBooking(lead, done, bookingId) {          // bookingId: edit that exact booking (a lead can have more than one); otherwise the lead's latest
  const props = await Data.getPropertyNames().catch(() => ({ projects: [], developers: [] }));
  let old = null;     // a lead that was booked before is edited, not duplicated; if we cannot tell, stop instead of risking a second booking row
  try { old = bookingId ? await Data.getBookingById(bookingId) : await Data.getLeadBooking(lead.dbId); } catch (e) { toast("Could not check this lead's existing booking, please try again"); return; }
  const cfgOf = (txt) => { const m = String(txt || "").split(" · "); return m.length > 1 ? { type: m[0], value: m.slice(1).join(" · ") } : { type: lead.propertyType || "", value: lead.bhk || "" }; };
  const cfg = old && old.configuration ? cfgOf(old.configuration) : { type: lead.propertyType || "", value: lead.bhk || "" };
  const initAt = toLocalInput(old ? bookingTs(old) : new Date());     // what the date & time box starts with, to tell whether it was changed
  const proj0 = (old && old.project) || lead.project || "";     // the project the lead came in for stays the default; changing it is explicit
  const rate0 = old && Number(old.agreement_rate) ? String(Number(old.agreement_rate)) : "", val0 = old && Number(old.booking_value) ? String(Number(old.booking_value)) : "", amt0 = old && Number(old.booking_amount) ? String(Number(old.booking_amount)) : "";
  openModal(old ? "Booking details" : "Booking Done · details", html`<div class="form">
    ${proj0 ? html`<div class="full bk-proj" id="bkProjFixed"><span class="bk-lab">Project name</span><div class="bk-row"><b id="bkProjName">${proj0}</b><button type="button" class="btn sm" id="bkChange"><i data-lucide="repeat"></i>Change project</button></div><small class="muted">Booked in a different project? Change it here.</small></div>` : raw("")}
    <div class="full" id="bkProjEdit" ${proj0 ? raw("hidden") : raw("")}>${proj0 ? html`<button type="button" class="link-btn" id="bkKeep">← Keep “${proj0}”</button>` : raw("")}${comboField("Project name *", "project", proj0, { placeholder: "Search a project or type a new one" })}<p class="full bk-note" id="bkNote" hidden></p></div>
    ${field("Developer", "developer", (old && old.developer) || lead.developer || "")}${field("Booking date & time *", "booked_at", initAt, "datetime-local", "required")}
    ${configPicker({ type: cfg.type, value: cfg.value, label: "Configuration *" })}
    ${field("Wing No", "wing_no", (old && old.wing_no) || "")}${field("Flat No *", "flat_no", (old && old.flat_no) || "", "text", "required")}
    ${field("Floor No", "floor_no", (old && old.floor_no) || "")}<label>Total carpet area<span class="unit-in"><input name="carpet_area" inputmode="decimal" pattern="[0-9]*\.?[0-9]*" maxlength="12" placeholder="e.g. 853" value="${(old && old.carpet_area && (String(old.carpet_area).match(/\d+(\.\d+)?/) || [""])[0]) || ""}"><b>Sq. ft</b></span></label>${field("Parking type", "parking_type", (old && old.parking_type) || "", "text", 'placeholder="e.g. Covered-B-319"', "full")}
    ${moneyField("Agreement / Consideration value (₹) *", "booking_value", val0, { min: 1, step: 1, required: true, cls: "full" })}
    ${moneyField("Booking amount (₹)", "booking_amount", amt0, { min: 0, step: 1, cls: "full" })}
    ${field("Commission rate (%) *", "agreement_rate", rate0, "number", 'required min="0" max="100" step="0.01"')}${selectField("Commission status", "commission_status", ["Pending", "Received"], (old && old.commission_status) || "Pending")}
    ${field("Project closing manager name", "closing_manager_name", (old && old.closing_manager_name) || "")}${field("Closing manager mobile no", "closing_manager_mobile", (old && old.closing_manager_mobile) || "", "tel", 'pattern="[0-9+ \\-]{10,15}" placeholder="10 digits"')}
    <p class="full muted" style="font-size:12px">Commission = agreement value × commission rate.</p></div>`,
    async (f) => {
      const value = Number(f.booking_value), rate = Number(f.agreement_rate), config = [f.property_type, f.bhk].filter(Boolean).join(" · ");
      if (!f.property_type || !f.bhk) throw new Error("choose the configuration (property type and BHK)");
      if (!(value > 0)) throw new Error("enter the agreement value");
      const amount = String(f.booking_amount || "").trim() === "" ? null : Number(f.booking_amount);
      if (amount != null && (!Number.isFinite(amount) || amount < 0)) throw new Error("enter a valid booking amount");
      if (amount != null && amount > value) throw new Error("the booking amount cannot be more than the agreement value");
      const taken = await Data.flatBookedElsewhere(f.project, f.wing_no, f.flat_no, lead.dbId);
      if (taken && !confirm("Flat " + f.flat_no + (f.wing_no ? ", wing " + f.wing_no : "") + " is already booked on " + f.project + " by another lead. Save anyway?")) throw new Error("not saved");
      const legacyKept = !!old && !old.booked_at && f.booked_at === initAt;     // an older date-only booking whose time was not touched keeps its own booking date
      const dateDay = legacyKept ? old.booking_date : dayKey(new Date(f.booked_at));
      const row = { project: f.project, developer: f.developer || null, ...(legacyKept ? {} : { booking_date: dateDay, booked_at: fromLocalInput(f.booked_at) }), booking_value: value, booking_amount: amount, agreement_rate: rate, commission_amount: Math.round(value * rate) / 100,
        commission_status: f.commission_status, received_on: f.commission_status === "Received" ? dateDay : null, configuration: config, wing_no: f.wing_no || null, flat_no: f.flat_no, floor_no: f.floor_no || null, carpet_area: String(f.carpet_area || "").trim() || null, parking_type: f.parking_type || null,
        closing_manager_name: f.closing_manager_name || null, closing_manager_mobile: f.closing_manager_mobile || null };
      if (old) await Data.updateBooking(old.id, row); else await Data.addBooking({ enquiry_id: lead.dbId, ...row });
      const changedProject = !!String(f.project || "").trim() && !sameRegisteredProject(props.projects, lead.project, f.project);
      const stay = BOOKED.includes(lead.status);     // a lead already in Booking Done / Post Sale keeps its stage when its booking details are edited
      const lp = { ...(stay ? {} : { status: "Booking Done" }), ...(!stay && needsReason(lead.status) ? { lostReason: "" } : {}), ...(changedProject ? { project: f.project, ...(f.developer ? { developer: f.developer } : {}) } : {}) };
      if (Object.keys(lp).length) await Data.updateLead(lead.dbId, lp);
      if (changedProject) { try { await Data.addActivity(lead, "Project", "Project changed from " + (lead.project || "(none)") + " to " + f.project + " at booking"); } catch { /* the booking itself is saved */ } }
      try { await Data.addActivity(lead, "Booking", "Booking details: " + f.project + " · " + config + " · " + (f.wing_no ? "Wing " + f.wing_no + ", " : "") + "Flat " + f.flat_no + " · ₹" + value.toLocaleString("en-IN")); } catch { /* the booking itself is saved */ }
      toast(stay ? "Booking updated" : "🎉 Booking recorded"); if (!stay && window.celebrate) celebrate(); done && done();
    });
  const mod = document.querySelector(".overlay.open .modal") || document; wireConfigs(mod);
  wireCombo(mod, "project", () => props.projects.map((p) => p.name));
  const pj = mod.querySelector('input[name="project"]'), dv = mod.querySelector('input[name="developer"]');
  const fixed = mod.querySelector("#bkProjFixed"), edit = mod.querySelector("#bkProjEdit"), note = mod.querySelector("#bkNote"), same = () => !pj.value.trim() || sameRegisteredProject(props.projects, lead.project || proj0, pj.value);
  const showNote = () => { if (!note) return; const diff = !same(); note.hidden = !diff; note.textContent = diff ? "The lead's project will change from " + (lead.project || "(none)") + " to " + pj.value.trim() + "." : ""; };
  if (fixed && pj) {
    mod.querySelector("#bkChange").onclick = () => { fixed.hidden = true; edit.hidden = false; pj.focus(); pj.select(); };
    mod.querySelector("#bkKeep").onclick = () => { pj.value = proj0; pj.dispatchEvent(new Event("change", { bubbles: true })); showNote(); edit.hidden = true; fixed.hidden = false; };
    ["input", "change"].forEach((ev) => pj.addEventListener(ev, showNote));
  }
  if (pj && dv) { const d0 = dv.value; bindDeveloper(pj, dv, props.projects); if (!dv.readOnly && !dv.value) dv.value = d0; }   // the booking's own developer is kept until a registered project says otherwise
}
function openCancelBooking(lead, done) {
  openModal("Cancel booking", html`<div class="form">${selectField("Reason", "reason", STAGE_REASONS["Booking Cancelled"], "", "full")}</div>`,
    async (f) => { await Data.updateLead(lead.dbId, { status: "Booking Cancelled", lostReason: f.reason }); toast("Booking cancelled"); done && done(); }, "Confirm");
}
function openSpam(lead, done) {
  openModal("Mark as Spam", html`<div class="form">${selectField("Reason", "reason", STAGE_REASONS.Spam, "", "full")}</div>`,
    async (f) => { await Data.updateLead(lead.dbId, { status: "Spam", lostReason: f.reason }); toast("Marked as spam"); done && done(); }, "Confirm");
}

// ---- site visits (used by the Site Visits page) ----
const VISIT_STATUSES = ["Scheduled", "Confirmed", "Completed", "Cancelled"];
const visitTimes = (f) => {
  if (f.end && f.end <= f.start) throw new Error("End time must be after the start time.");
  if (f.pickup && f.pickup > f.start) throw new Error("Pickup time must be before the visit starts.");
  return { visit_at: localISO(f.date, f.start), end_at: f.end ? localISO(f.date, f.end) : null, pickup_at: f.pickup ? localISO(f.date, f.pickup) : null };
};
const timeFields = (v, withPickup = true) => html`${field("Date *", "date", v.date, "date", "required")}${field("Start time *", "start", v.start, "time", "required")}
  ${field("End time", "end", v.end, "time")}${withPickup ? field("Pickup time (optional)", "pickup", v.pickup, "time") : raw("")}`;

// The three kinds of appointment on the Site Visits page
const VISIT_KINDS = { site_visit: { label: "Site Visit", tag: "Site Visit", title: "Schedule Site Visit", toast: "Site visit scheduled", icon: "map-pin" },
  video_call: { label: "Video Call", tag: "VC", title: "Schedule VC", toast: "Video call scheduled", icon: "video" },
  revisit: { label: "Revisit", tag: "Revisit", title: "Schedule Revisit", toast: "Revisit scheduled", icon: "repeat" } };
// Where a lead goes when an appointment is completed: a VC -> VC Done, a visit or revisit -> Visit Done; never backwards
const stageAfterVisit = (kind, leadStatus) => {
  const EARLY = ["New Leads", "Contacted", "Interested", "Visit Scheduled"];
  if (kind === "video_call") return [...EARLY, "Visit Done"].includes(leadStatus) ? "VC Done" : null;
  return EARLY.includes(leadStatus) ? "Visit Done" : null;
};
// Registered project names, and a pick-only searchable Project dropdown for the visit forms (a project that is not registered cannot be typed in; one already on the record is kept).
const projectNames = async () => { try { return ((await Data.getPropertyNames()).projects || []).map((x) => x.name); } catch { return []; } };
const projectPick = (names, value, { cls = "full", blank = "— None —", name = "project" } = {}) => {
  const kk = (x) => String(x || "").trim().toLowerCase(), cur = names.find((n) => kk(n) === kk(value));
  return html`<label class="${cls}">Project<select name="${name}" data-search data-placeholder="Search and choose a project"><option value="">${blank}</option>${names.map((n) => html`<option value="${n}" ${cur === n ? raw("selected") : raw("")}>${n}</option>`)}${value && !cur ? html`<option value="${value}" selected>${value}</option>` : raw("")}</select></label>`;
};
async function openScheduleVisit(leads, defaults, done, kind = "site_visit") {
  const names = await projectNames();
  const today = dayKey(new Date());
  const opts = leads.map((l) => html`<option value="${l.dbId}">${l.name} · ${l.mobile} · ${l.id}</option>`);
  const K = VISIT_KINDS[kind] || VISIT_KINDS.site_visit;
  openModal(K.title, html`<div class="form">
    <label class="full">Lead *<select name="lead" data-search data-placeholder="Search by name, phone or ID…" required><option value=""></option>${opts}</select></label>
    ${names.length ? projectPick(names, "", { blank: "Lead's project (default)" }) : comboField("Project", "project", "", { cls: "full", placeholder: "Search a project (defaults to the lead's project)" })}
    ${kind === "video_call" ? field("Meeting link (optional)", "meeting_point", "", "text", 'placeholder="Google Meet / Zoom link"', "full") : raw("")}
    ${timeFields({ date: (defaults && defaults.date) || today, start: "10:00", end: kind === "video_call" ? "10:30" : "11:30", pickup: "" }, kind !== "video_call")}
    ${selectField("Status", "status", VISIT_STATUSES.slice(0, 2), "Scheduled", "full")}</div>`,
    async (f) => {
      const lead = leads.find((l) => String(l.dbId) === f.lead); if (!lead) throw new Error("Choose a lead.");
      await Data.addSiteVisit({ enquiry_id: lead.dbId, kind, project: f.project || lead.project || null, status: f.status, ...(kind === "video_call" && f.meeting_point ? { meeting_point: f.meeting_point } : {}), ...visitTimes(f) });
      if (kind === "site_visit" && ["New Leads", "Contacted", "Interested"].includes(lead.status)) await Data.updateLead(lead.dbId, { status: "Visit Scheduled" });     // a VC or revisit does not move the stage until it is completed
      toast(K.toast); done && done();
    });
  { const mod = document.querySelector(".overlay.open .modal"), pj = mod && mod.querySelector('select[name="project"]'), ls = mod && mod.querySelector('select[name="lead"]');
    if (mod && !pj) wireCombo(mod, "project", () => []);
    // choosing a lead preselects that lead's own project (when it is a registered one)
    if (pj && ls) ls.addEventListener("change", () => { const l = leads.find((x) => String(x.dbId) === ls.value), hit = l && names.find((n) => n.trim().toLowerCase() === String(l.project || "").trim().toLowerCase()); pj.value = hit || ""; if (pj._dd) pj._dd.refresh(); }); }
}
async function openEditVisit(vm, done, onlyTimes) {
  const names = onlyTimes ? [] : await projectNames();
  const v = vm.raw, dt = toLocalInput(v.visit_at), pick = (ts) => (ts ? toLocalInput(ts).slice(11, 16) : "");
  openModal(onlyTimes ? "Reschedule Visit" : "Edit Site Visit", html`<div class="form">
    ${onlyTimes ? raw("") : html`${names.length ? projectPick(names, v.project || "") : comboField("Project", "project", v.project || "", { cls: "full", placeholder: "Search a project" })}${field("Meeting point", "meeting_point", v.meeting_point || "", "text", 'placeholder="e.g. Project site, Undri, Pune"', "full")}`}
    ${timeFields({ date: dt.slice(0, 10), start: dt.slice(11, 16), end: pick(v.end_at), pickup: pick(v.pickup_at) })}
    ${onlyTimes ? raw("") : selectField("Status", "status", VISIT_STATUSES, v.status, "full")}</div>`,
    async (f) => {
      const patch = visitTimes(f);
      if (v.site_end_at && patch.end_at) patch.site_end_at = null;           // plan times are re-derived from the new window
      if (!onlyTimes) { patch.project = f.project || null; patch.meeting_point = f.meeting_point || null; if (f.status !== v.status && f.status === "Completed") { if (!(await completeVisitFlow(v, vm.lead, patch))) return; toast("Visit updated"); done && done(); return; } if (f.status !== v.status) Object.assign(patch, await Data.visitStatusPatch(v, f.status)); }
      await Data.updateSiteVisit(v.id, patch); toast(onlyTimes ? "Visit rescheduled" : "Visit updated"); done && done();
    });
  if (!onlyTimes && !names.length) { const mod = document.querySelector(".overlay.open .modal"); if (mod) wireCombo(mod, "project", () => []); }
}

// ---------- completing a visit: when it happened, which projects, and photos of each ----------
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
// Opens the "Visit done" question and resolves to { when, others, photos: [{ project, file }] }, or null when the user cancels.
// projects=false (a video call) asks only for the date and time.
function askVisitDone(visit, { projects = true } = {}) {
  return new Promise(async (resolve) => {
    const names = projects ? await projectNames() : [], k0 = (x) => String(x || "").trim().toLowerCase();
    const had = (Array.isArray(visit.other_projects) ? visit.other_projects : []).filter((n) => k0(n) !== k0(visit.project));     // the project being visited is never also an "other" one
    const now = new Date(), planned = visit.visit_at && new Date(visit.visit_at) <= now ? visit.visit_at : null;
    const dt = toLocalInput(visit.visited_at || planned || now.toISOString()), mainName = visit.project || "";
    let done = false; const urlOf = new Map(), finish = (v) => { if (!done) { done = true; urlOf.forEach((u) => URL.revokeObjectURL(u)); resolve(v); } };
    let list = [...had]; const files = new Map();      // project -> [File]; "" is the visit's own project
    const kk = (x) => String(x || "").trim().toLowerCase();
    openModal(projects ? "Visit done" : "Video call done", html`<div class="form">
      ${field("Visit date *", "done_date", dt.slice(0, 10), "date", "required")}${field("Visit time *", "done_time", dt.slice(11, 16), "time", "required")}
      ${projects ? html`<fieldset class="full op-scope"><legend>Did the customer visit only ${visit.project || "this project"}, or other projects too?</legend>
        <label class="op-r"><input type="radio" name="scope" value="only" ${had.length ? raw("") : raw("checked")}> Only this project</label>
        <label class="op-r"><input type="radio" name="scope" value="others" ${had.length ? raw("checked") : raw("")}> Other projects too</label></fieldset>
      <div class="full op-box" id="opBox" ${had.length ? raw("") : raw("hidden")}>
        <label>Other projects visited<span class="combo-in"><input id="opIn" type="text" autocomplete="off" placeholder="Search or type a project name" maxlength="120"><button type="button" class="btn sm" id="opAdd">Add</button></span></label>
        <div class="op-chips" id="opChips" aria-live="polite"></div><input type="hidden" name="others" id="opVal" value=""></div>
      <div class="full op-ph" id="opPh"><b>Photos <span class="muted">(optional, JPG / PNG / WebP; each is shrunk to about 200 KB)</span></b><div id="opPhRows"></div><div class="op-err" id="opPhErr" role="alert" hidden></div>
        <input type="file" id="opFile" accept="image/jpeg,image/png,image/webp" multiple hidden></div>` : raw("")}</div>`,
      async (f) => {
        const when = new Date(`${f.done_date}T${f.done_time}`); if (isNaN(when)) throw new Error("Enter the visit date and time.");
        if (+when > Date.now() + 5 * 60000) throw new Error("The visit date and time cannot be in the future.");
        const others = projects && f.scope === "others" ? JSON.parse(f.others || "[]") : [];
        if (projects && f.scope === "others" && !others.length) throw new Error("Add at least one other project, or choose 'Only this project'.");
        const keep = new Set(["", ...others]), photos = [];
        if (projects) files.forEach((arr, k) => { if (keep.has(k)) arr.forEach((file) => photos.push({ project: k || visit.project || "", file })); });
        finish({ when: when.toISOString(), others, photos });
      }, "Mark completed");
    const ov = [...document.querySelectorAll(".overlay.open")].pop();
    const mo = new MutationObserver(() => { if (!document.body.contains(ov)) { mo.disconnect(); finish(null); } }); mo.observe(document.body, { childList: true });
    if (!projects) return;
    const mod = ov.querySelector(".modal"), box = mod.querySelector("#opBox"), inp = mod.querySelector("#opIn"), chips = mod.querySelector("#opChips"), val = mod.querySelector("#opVal"), rows = mod.querySelector("#opPhRows"), fin = mod.querySelector("#opFile"), perr = mod.querySelector("#opPhErr");
    let sg = null, target = ""; const scopeOthers = () => (mod.querySelector("input[name=scope]:checked") || {}).value === "others";
    const thumb = (file) => { if (!urlOf.has(file)) urlOf.set(file, URL.createObjectURL(file)); return urlOf.get(file); };
    const drawPh = () => {
      const keys = ["", ...(scopeOthers() ? list : [])];
      rows.innerHTML = keys.map((k) => { const arr = files.get(k) || [];
        return `<div class="op-prow"><div class="op-ph-h"><span>${esc(k ? k : (mainName || "This project"))}</span><button type="button" class="btn sm" data-add="${esc(k)}"><i data-lucide="image-plus"></i>Add photos</button></div>
          <div class="op-thumbs">${arr.map((fl, i) => `<span class="op-th"><img src="${thumb(fl)}" alt="${esc(fl.name)}"><button type="button" data-rm="${esc(k)}" data-i="${i}" aria-label="Remove ${esc(fl.name)}">×</button></span>`).join("")}</div></div>`; }).join("");
      if (window.lucide) lucide.createIcons();
    };
    const draw = () => { val.value = JSON.stringify(list); chips.innerHTML = list.map((n, i) => `<span class="op-chip">${esc(n)}<button type="button" data-i="${i}" aria-label="Remove ${esc(n)}">×</button></span>`).join(""); drawPh(); };
    const add = () => { const n = inp.value.trim().replace(/\s+/g, " "); if (!n) return; if (kk(n) === kk(mainName)) { inp.value = ""; if (sg) sg.hide(); return; } if (!list.some((x) => kk(x) === kk(n))) list.push(n); inp.value = ""; if (sg) sg.hide(); draw(); };
    mod.querySelector("#opAdd").onclick = add;
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } });
    chips.onclick = (e) => { const b = e.target.closest("button[data-i]"); if (b) { const gone = list.splice(Number(b.dataset.i), 1)[0]; files.delete(gone); draw(); } };
    mod.querySelectorAll("input[name=scope]").forEach((r) => (r.onchange = () => { box.hidden = !scopeOthers(); if (!box.hidden) inp.focus(); drawPh(); }));
    rows.onclick = (e) => {
      const ad = e.target.closest("button[data-add]"), rm = e.target.closest("button[data-rm]");
      if (ad) { target = ad.dataset.add; fin.click(); }
      if (rm) { const arr = files.get(rm.dataset.rm) || []; arr.splice(Number(rm.dataset.i), 1); drawPh(); }
    };
    fin.onchange = () => {
      const bad = [], arr = files.get(target) || [];
      [...fin.files].forEach((fl) => { if (!PHOTO_TYPES.includes(fl.type)) bad.push(`"${fl.name}" is not a JPG, PNG or WebP picture.`); else if (fl.size > 25 * 1048576) bad.push(`"${fl.name}" is larger than 25 MB.`); else arr.push(fl); });
      files.set(target, arr); fin.value = ""; perr.textContent = bad.join(" "); perr.hidden = !bad.length; drawPh();
    };
    sg = attachSuggest(inp, () => names.filter((n) => kk(n) !== kk(mainName) && !list.some((x) => kk(x) === kk(n))), (n) => { inp.value = n; add(); }, { all: true, max: 60 });
    draw();
  });
}
// Shows a small progress box while photos are shrunk and uploaded: "612 KB of 1.1 MB · photo 2 of 5" with a bar.
const fmtBytes = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
function progressBox(title) {
  const ov = document.createElement("div"); ov.className = "overlay open";
  ov.innerHTML = `<div class="modal up-box" role="dialog" aria-label="${esc(title)}"><h2>${esc(title)}</h2><p class="up-txt" aria-live="polite"></p><div class="up-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div><p class="muted up-sz"></p></div>`;
  document.body.appendChild(ov);
  const txt = ov.querySelector(".up-txt"), bar = ov.querySelector(".up-bar"), sz = ov.querySelector(".up-sz");
  return { pulse(text) { bar.classList.add("busy"); txt.textContent = text; sz.textContent = ""; }, set(text, pct, size) { bar.classList.remove("busy"); txt.textContent = text; const v = Math.max(0, Math.min(100, Math.round(pct))); bar.setAttribute("aria-valuenow", v); bar.firstChild.style.width = v + "%"; sz.textContent = size || ""; }, close() { ov.remove(); } };
}
// Shrinks every picture to about 200 KB WebP, then uploads all files one by one with a progress bar. items = [{ file, project }].
// Returns { tags: { path: project }, n: uploaded, bad: [messages] }; a file that fails is reported and the rest continue.
async function uploadVisitPhotos(id, items, shared) {
  const out = { tags: {}, n: 0, bad: [] }; if (!items.length) return out;
  const box = shared || progressBox("Saving photos"), ready = [];
  try {
    for (let i = 0; i < items.length; i++) {
      box.set(`Shrinking photo ${i + 1} of ${items.length}…`, (i / items.length) * 100, "");
      try { ready.push({ file: /^image\//.test(items[i].file.type) ? await Data.compressPhoto(items[i].file) : items[i].file, project: items[i].project }); } catch (e) { out.bad.push(e.message); }
    }
    const total = ready.reduce((t, r) => t + r.file.size, 0); let done = 0;
    for (let i = 0; i < ready.length; i++) {
      const { file, project } = ready[i];
      const show = (loaded) => box.set(`Uploading photo ${i + 1} of ${ready.length}`, total ? ((done + loaded) / total) * 100 : 100, `${fmtBytes(done + loaded)} of ${fmtBytes(total)}`);
      show(0);
      try { out.tags[await Data.uploadVisitFile(id, file, show)] = project; out.n++; } catch (e) { out.bad.push(e.message); }
      done += file.size; show(0);
    }
    box.set(out.n ? `${out.n} photo${out.n > 1 ? "s" : ""} uploaded` : "No photos were uploaded", 100, ready.length ? `${fmtBytes(total)} of ${fmtBytes(total)}` : "");
    await new Promise((r) => setTimeout(r, 600));     // let the finished bar be seen
  } finally { if (!shared) box.close(); }
  return out;
}
// A confirmation after a form is saved: what was saved, and any photo that could not be added. Does not block the page behind it.
function showSaved(title, lines, warn = []) {
  const ov = document.createElement("div"); ov.className = "overlay open";
  ov.innerHTML = `<div class="modal saved-box" role="alertdialog" aria-modal="true" aria-label="${esc(title)}"><div class="saved-ic" aria-hidden="true">✓</div><h2>${esc(title)}</h2><ul class="saved-l">${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>${warn.length ? `<div class="op-err" role="alert">${warn.map(esc).join("<br>")}</div>` : ""}<div class="actions"><button type="button" class="btn gold" data-ok>OK</button></div></div>`;
  document.body.appendChild(ov);
  const ok = ov.querySelector("[data-ok]"), close = () => { document.removeEventListener("keydown", key, true); ov.remove(); }, key = (e) => { if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); close(); } };
  ok.onclick = close; ov.addEventListener("mousedown", (e) => { if (e.target === ov) close(); }); document.addEventListener("keydown", key, true); ok.focus();
}
// Completes a visit after asking when it happened, which projects and the photos. Saves the status and times, the other projects, the photos (tagged with their project), one entry in the lead's Activity history.
// A visit with no id yet (a lead moved to Visit Done with nothing scheduled) is created as a completed visit. Returns false when cancelled.
async function completeVisitFlow(visit, lead, basePatch = {}) {
  const merged = { ...visit, ...basePatch }, video = visit.kind === "video_call", isNew = !visit.id;
  if (!merged.project && lead && lead.project) merged.project = lead.project;     // the lead's own project when the visit names none, so its photos are tagged     // a video call is not a project visit: only the time is asked
  const ans = await askVisitDone(merged, { projects: !video }); if (ans === null) return false;
  const { when, others, photos } = ans, box = progressBox(video ? "Saving video call" : "Saving visit"), bad = []; let n = 0;
  try {
    box.pulse("Saving the visit…");
    const by = await Data.userEmail(), t = new Date().toISOString();
    const patch = { ...basePatch, ...(await Data.visitStatusPatch({ ...merged, visited_at: when }, "Completed")), visited_at: when, ...(video ? {} : { other_projects: others }) };
    if (isNew) patch.visit_at = when;
    if (others.length) patch.timeline = [...patch.timeline, { t, text: "Also visited: " + others.join(", "), kind: "note", by }];
    let id = visit.id;
    if (isNew) id = await Data.addSiteVisit({ enquiry_id: lead.dbId, kind: "site_visit", project: merged.project || null, ...patch });
    else await Data.updateSiteVisit(id, patch);
    const up = await uploadVisitPhotos(id, photos, box), tags = up.tags; n = up.n; bad.push(...up.bad);
    if (n) { box.pulse("Linking the photos to their projects…"); try { await Data.updateSiteVisit(id, { project_photos: { ...(visit.project_photos || {}), ...tags }, ...(await Data.logVisit({ timeline: patch.timeline }, `${n} photo${n > 1 ? "s" : ""} added`, "note")) }); } catch (e) { bad.push("Photos were uploaded but could not be tagged: " + e.message); } }
    if (lead && lead.dbId && !video && (others.length || n || isNew)) {
      const proj = (merged.project || lead.project || "Site") + " visit done on " + fmtDate(when) + ". ";
      await Data.appendActivity(lead.dbId, { type: "visit", title: "Visit done", description: proj + (others.length ? "Also visited: " + others.join(", ") + ". " : "") + (n ? n + " photo" + (n > 1 ? "s" : "") + " added." : ""), at: t, by }).catch(() => {});
    }
  } finally { box.close(); }
  showSaved(video ? "Video call marked completed" : "Visit marked completed", [
    (merged.project ? merged.project + " · " : "") + fmtDate(when),
    ...(video ? [] : [others.length ? "Also visited: " + others.join(", ") : "Visited only this project"]),
    ...(video ? [] : [n ? n + " photo" + (n > 1 ? "s" : "") + " uploaded" : photos.length ? "No photos were uploaded" : "No photos added"])], bad);
  return true;
}

// ---------- moving a lead to Visit Scheduled / Visit Done asks for the visit details first ----------
const needsVisitDetails = (lead, to) => (to === "Visit Scheduled" || to === "Visit Done") && lead.status !== to && !isStageLocked(lead);
const openVisitFor = async (lead) => (await Data.getSiteVisits({ all: true })).filter((v) => v.enquiry_id === lead.dbId && v.kind !== "video_call" && ["Scheduled", "Confirmed"].includes(v.status)).sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0] || null;
function openVisitStage(lead, to, done) { return to === "Visit Done" ? openVisitDone(lead, done) : openVisitScheduled(lead, done); }
async function openVisitDone(lead, done) {
  const open = await openVisitFor(lead);
  if (!(await completeVisitFlow(open || { kind: "site_visit", project: lead.project || null, timeline: [] }, lead))) return;
  await Data.updateLead(lead.dbId, { status: "Visit Done" }); toast("Visit marked done"); done && (await done());
}
async function openVisitScheduled(lead, done) {
  const names = await projectNames(), open = await openVisitFor(lead), dt = open ? toLocalInput(open.visit_at) : "", pick = (ts) => (ts ? toLocalInput(ts).slice(11, 16) : "");
  const proj = (open && open.project) || lead.project || "";
  openModal("Schedule visit · " + lead.name, html`<div class="form">
    ${names.length ? projectPick(names, proj) : comboField("Project", "project", proj, { cls: "full", placeholder: "Search a project" })}
    ${field("Meeting point", "meeting_point", (open && open.meeting_point) || "", "text", 'placeholder="e.g. Project site, Undri, Pune"', "full")}
    ${timeFields({ date: dt ? dt.slice(0, 10) : dayKey(new Date()), start: dt ? dt.slice(11, 16) : "10:00", end: open && open.end_at ? pick(open.end_at) : "11:30", pickup: open ? pick(open.pickup_at) : "" })}</div>`,
    async (f) => {
      const row = { project: f.project || lead.project || null, meeting_point: f.meeting_point || null, ...visitTimes(f) }, by = await Data.userEmail();
      if (open) await Data.updateSiteVisit(open.id, { ...row, ...(await Data.logVisit(open, "Visit scheduled for " + fmtDate(row.visit_at))) });
      else await Data.addSiteVisit({ enquiry_id: lead.dbId, kind: "site_visit", status: "Scheduled", ...row });
      await Data.updateLead(lead.dbId, { status: "Visit Scheduled" });
      await Data.appendActivity(lead.dbId, { type: "visit", title: "Visit scheduled", description: (row.project ? row.project + " · " : "") + fmtDate(row.visit_at), at: new Date().toISOString(), by }).catch(() => {});
      toast("Visit scheduled"); done && (await done());
    }, "Schedule visit");
  const mod = [...document.querySelectorAll(".overlay.open")].pop().querySelector(".modal"); if (!names.length) wireCombo(mod, "project", () => []);
}

// Save the after-visit outcome, complete the visit (unless "No Response") and move the lead accordingly.
async function applyVisitOutcome(visit, lead, outcome, remarks, done) {
  if (!outcome) throw new Error("Choose an outcome first.");
  const EARLY = ["New Leads", "Contacted", "Interested", "Visit Scheduled"];
  const patch = { outcome, remarks: (remarks || "").trim() || null, ...(await Data.logVisit(visit, "Outcome saved: " + outcome, "note")) };
  if (outcome !== "No Response" && visit.status !== "Completed") { if (!(await completeVisitFlow(visit, lead, patch))) return; }     // first completion: ask about other projects
  else { if (outcome !== "No Response") Object.assign(patch, await Data.visitStatusPatch({ ...visit, timeline: patch.timeline }, "Completed")); await Data.updateSiteVisit(visit.id, patch); }
  if (isStageLocked(lead)) { /* a booked lead keeps its stage; the outcome is saved on the visit */ }
  else if (outcome === "Interested") await Data.updateLead(lead.dbId, { status: "On Negotiations" });
  else if (outcome === "Not Interested") await Data.updateLead(lead.dbId, { status: "Spam", lostReason: "Not interested" });
  else if (outcome !== "No Response" && stageAfterVisit(visit.kind, lead.status)) await Data.updateLead(lead.dbId, { status: stageAfterVisit(visit.kind, lead.status) });
  toast("Outcome saved");
  done && (await done());
  if (outcome === "Need More Time" || outcome === "No Response") openFollowUp(lead, done);
}

// Small action menu anchored to a button. items = [[label, lucideIcon, handler, danger?]]
function popMenu(btn, items) {
  document.querySelectorAll(".menu-pop").forEach((m) => m.remove());
  const pop = document.createElement("div"); pop.className = "menu-pop"; pop.setAttribute("role", "menu");
  pop.innerHTML = items.map(([l, ic, , danger], i) => `<button role="menuitem" data-i="${i}" class="${danger ? "danger" : ""}"><i data-lucide="${ic}"></i>${esc(l)}</button>`).join("");
  document.body.appendChild(pop); if (window.lucide) lucide.createIcons();
  const r = btn.getBoundingClientRect(), r0 = r, pw = pop.offsetWidth, ph = pop.offsetHeight;
  pop.style.left = Math.max(8, Math.min(r.right - pw, innerWidth - pw - 8)) + "px"; pop.style.top = (r.bottom + ph + 8 > innerHeight ? r.top - ph - 4 : r.bottom + 4) + "px";
  const close = () => { pop.remove(); document.removeEventListener("mousedown", away, true); window.removeEventListener("scroll", onScroll, true); document.removeEventListener("keydown", onKey); };
  const away = (e) => { if (!pop.contains(e.target)) close(); }, onKey = (e) => { if (e.key === "Escape") close(); };
  const onScroll = () => { if (!btn.isConnected) return close(); const q = btn.getBoundingClientRect(); if (Math.abs(q.top - r0.top) > 2 || Math.abs(q.left - r0.left) > 2) close(); };
  pop.onclick = (e) => { const b = e.target.closest("button"); if (b) { close(); items[Number(b.dataset.i)][2](); } };
  document.addEventListener("mousedown", away, true); window.addEventListener("scroll", onScroll, true); document.addEventListener("keydown", onKey);
  pop.querySelector("button").focus();
}
// Plain information / confirmation dialog with custom HTML body.
function showDialog(title, body, buttons = [["Close", null]], wide = false) {
  const ov = document.createElement("div"); ov.className = "overlay open";
  ov.innerHTML = `<div class="modal ${wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2>${body.__raw}<div class="actions">${buttons.map(([l, , cls], i) => `<button class="btn ${cls || ""}" data-i="${i}">${esc(l)}</button>`).join("")}</div></div>`;
  document.body.appendChild(ov); if (window.lucide) lucide.createIcons();
  const close = () => { ov.remove(); document.removeEventListener("keydown", onKey); }, onKey = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  ov.addEventListener("mousedown", (e) => { if (e.target === ov) close(); });
  ov.querySelectorAll("[data-i]").forEach((b) => (b.onclick = async () => { const h = buttons[Number(b.dataset.i)][1]; if (h) { try { await h(close); } catch (e) { alert(e.message); return; } } else close(); }));
  ov.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = () => copyText(ov.querySelector(b.dataset.copy).value, "Copied")));
  return { el: ov, close };
}

// Where a lead came from and what it answered on the form (Facebook / Google / website forms). Empty for leads without such details.
function sourceRows(l) {
  const s = l.src || {}, plat = { fb: "Facebook", ig: "Instagram", google: "Google Ads", whatsapp: "WhatsApp" }[s.platform] || s.platform;
  return [["Platform", plat], ["Page", s.page], ["Form", s.form], ["Campaign", s.campaign], ["Ad set", s.adset], ["Ad", s.ad]].filter((r) => r[1]);
}
function enquiryDetails(l, cls = "box-b") {
  const rows = sourceRows(l), ans = (l.src && l.src.answers) || [];
  if (!rows.length && !ans.length) return raw("");
  return html`<div class="${cls} ed"><h4>Enquiry details</h4>${rows.length ? html`<dl class="ed-r">${rows.map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>` : raw("")}
    ${ans.length ? html`<h5>Form answers</h5><ul class="ed-q">${ans.map((x) => html`<li><span>${x.q}</span><b>${x.a}</b></li>`)}</ul>` : raw("")}</div>`;
}

// Where a lead came from, as a small coloured chip (Facebook, Instagram, Google Ads, Website...). The raw source stays in the tooltip.
function sourceInfo(l) {
  const raw = String(l.source || "").trim(), plat = (l.src && l.src.platform) || "";
  if (plat === "ig" || /instagram/i.test(raw)) return ["ig", "Instagram"];
  if (plat === "fb" || /facebook|meta/i.test(raw)) return ["fb", plat === "fb" || /facebook/i.test(raw) ? "Facebook" : "Meta Ads"];
  if (/google\s*ads|adwords/i.test(raw)) return ["gads", "Google Ads"];
  if (/google/i.test(raw)) return ["google", "Google"];
  if (/whatsapp/i.test(raw)) return ["wa", "WhatsApp"];
  if (/linkedin/i.test(raw)) return ["li", "LinkedIn"];
  if (/youtube/i.test(raw)) return ["yt", "YouTube"];
  if (/direct/i.test(raw)) return ["direct", "Direct"];
  if (!raw || /website/i.test(raw) || /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(raw.replace(/^[a-z]+:\/\//i, "").replace(/[\/?#].*$/, ""))) return ["web", "Website"];
  return ["other", raw.length > 18 ? raw.slice(0, 17) + "…" : raw];
}
// Priority as stars: A = 3 stars (high), B = 2 (medium), C = 1 (low). Nothing when the lead has no priority.
function prioLevel(l) { const p = String((l && l.priority) || "").trim(); if (!p) return 0; if (/^a\b|high/i.test(p)) return 3; if (/^b\b|medium/i.test(p)) return 2; if (/^c\b|low/i.test(p)) return 1; return 0; }
function priorityChip(l) {
  const n = prioLevel(l); if (!n) return raw("");
  const name = ["", "Low", "Medium", "High"][n], star = (on) => `<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" class="${on ? "on" : "off"}"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z"/></svg>`;
  return html`<span class="prio-c p${n}" title="${l.priority}" aria-label="${name} priority, ${n} of 3 stars"><span class="stars">${raw(star(true) + star(n > 1) + star(n > 2))}</span>${name}</span>`;
}
// "Manual" tag: the lead was typed in by a person (the database records who), not captured from a form, Meta or the website.
function manualTag(l) { return l && l.addedBy ? html`<span class="src-manual" title="Added manually by ${l.addedBy}"><i data-lucide="pencil"></i>Manual</span>` : raw(""); }
function sourceChip(l) { const [k, label] = sourceInfo(l); return html`<span class="src-wrap"><span class="src src-${k}" title="${l.source || "Website"}"><i></i>${label}</span>${manualTag(l)}</span>`; }
