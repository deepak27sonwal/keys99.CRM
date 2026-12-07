// @ts-nocheck
// capture-lead: receives leads from Meta, Google Ads, LinkedIn, WhatsApp, YouTube and websites (webhooks) and stores them in `enquiries`.
// URL: <project>/functions/v1/capture-lead?i=<integration id>      Secret: header x-webhook-secret, ?s=, Bearer token, or Google's google_key.
// A signed-in CRM user (Bearer = Supabase session token) may only run dry-run tests (?test=1) and manage private tokens.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import * as L from "./lib.js";

const sb = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, x-webhook-secret, apikey", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "content-type": "application/json" } });
const MAX_BODY = 200_000, RATE_PER_MIN = 120;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const url = new URL(req.url), id = url.searchParams.get("i") || "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ ok: false, error: "Unknown integration" }, 404);
  const { data: integ } = await sb.from("integrations").select("*").eq("id", id).maybeSingle();
  if (!integ) return json({ ok: false, error: "Unknown integration" }, 404);   // same answer for a bad id and a bad secret path
  const platform = integ.platform, secretMatches = async (s) => !!s && L.ctEqual(await L.sha256Hex(s), integ.secret_hash);

  // ---- Meta / WhatsApp webhook handshake: GET ?hub.mode=subscribe&hub.verify_token=<secret>&hub.challenge=...
  if (req.method === "GET") {
    const tok = url.searchParams.get("hub.verify_token"), ch = url.searchParams.get("hub.challenge");
    if (url.searchParams.get("hub.mode") === "subscribe" && ch && (await secretMatches(tok))) return new Response(ch, { status: 200, headers: { ...CORS, "content-type": "text/plain" } });
    return json({ ok: false, error: "Verification failed" }, 403);
  }
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);

  // ---- read body (JSON or form-encoded)
  const text = await req.text();
  if (text.length > MAX_BODY) return json({ ok: false, error: "Payload too large" }, 413);
  let body = {};
  try {                                                                           // detect JSON by its content: some tools send JSON with the wrong content-type
    const t = text.trim(), ct = req.headers.get("content-type") || "";
    if (!t) body = {};
    else if (t[0] === "{" || t[0] === "[") body = JSON.parse(t);
    else if (/urlencoded|text\/plain/i.test(ct) || t.includes("=")) body = Object.fromEntries(new URLSearchParams(t));
    else throw new Error("unsupported");
  } catch { return json({ ok: false, error: "Body must be JSON or form-encoded" }, 400); }

  // ---- authenticate
  const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const provided = req.headers.get("x-webhook-secret") || url.searchParams.get("s") || (body && !Array.isArray(body) ? body.google_key : "") || bearer;
  const viaSecret = await secretMatches(provided);
  let viaUser = false;
  if (!viaSecret && bearer) { const { data } = await sb.auth.getUser(bearer); viaUser = !!(data && data.user); }
  if (!viaSecret && !viaUser) return json({ ok: false, error: "Invalid or missing secret" }, 401);

  // ---- private token management (signed-in CRM users only; values are never returned)
  const action = url.searchParams.get("action");
  if (action) {
    if (!viaUser) return json({ ok: false, error: "Sign in to the CRM to do this" }, 403);
    if (action === "secret_status") { const { data } = await sb.from("integration_secrets").select("name").eq("integration_id", id); return json({ ok: true, saved: (data || []).map((r) => r.name) }); }
    if (action === "set_secret") {
      const val = body.value;
      if (typeof val !== "string" || val.length < 20 || val.length > 1000) return json({ ok: false, error: "Invalid token" }, 400);
      let pages; try { pages = await L.discoverPages(val.trim()); } catch (e) { return json({ ok: false, error: L.scrub((e && e.message) || "Could not verify the token with Meta") }, 400); }
      const now = new Date().toISOString();
      if (pages.some((p) => p.token !== val.trim())) await sb.from("integration_secrets").upsert({ integration_id: id, name: "user_token", value: val.trim(), updated_at: now });   // a user token: kept (server-side only) so "Sync Pages" can find new Pages later
      for (const p of pages) { const { error } = await sb.from("integration_secrets").upsert({ integration_id: id, name: "page_token:" + p.id, value: p.token, updated_at: now }); if (error) return json({ ok: false, error: "Could not save" }, 500); }
      const { data: cur } = await sb.from("integrations").select("config").eq("id", id).single(), cfg = (cur && cur.config) || {};
      const byId = new Map((cfg.pages || []).map((p) => [p.id, p])); pages.forEach((p) => byId.set(p.id, { id: p.id, name: p.name }));
      await sb.from("integrations").update({ config: { ...cfg, pages: [...byId.values()].slice(0, 300) } }).eq("id", id);
      return json({ ok: true, pages: pages.map(({ id, name }) => ({ id, name })) });
    }
    if (action === "sync_pages") {                                                   // find Pages added on Facebook since the token was saved, and connect them
      const { data: ut } = await sb.from("integration_secrets").select("value").eq("integration_id", id).eq("name", "user_token").maybeSingle();
      if (!ut || !ut.value) return json({ ok: false, code: "no_user_token", error: "To find new Pages from here, paste your Facebook user access token once in Sync Settings (a Page token cannot list other Pages)." }, 400);
      let pages; try { pages = await L.discoverPages(ut.value); } catch (e) { return json({ ok: false, code: "token_rejected", error: L.scrub((e && e.message) || "Meta did not accept the saved token") + " Paste a fresh token in Sync Settings." }, 400); }
      const { data: cur } = await sb.from("integrations").select("config").eq("id", id).single(), cfg = (cur && cur.config) || {};
      const known = new Set((cfg.pages || []).map((p) => p.id)), now = new Date().toISOString();
      for (const p of pages) { const { error } = await sb.from("integration_secrets").upsert({ integration_id: id, name: "page_token:" + p.id, value: p.token, updated_at: now }); if (error) return json({ ok: false, error: "Could not save" }, 500); }
      const byId = new Map((cfg.pages || []).map((p) => [p.id, p])); pages.forEach((p) => byId.set(p.id, { id: p.id, name: p.name }));
      await sb.from("integrations").update({ config: { ...cfg, pages: [...byId.values()].slice(0, 300) } }).eq("id", id);
      const added = pages.filter((p) => !known.has(p.id)).map(({ id, name }) => ({ id, name }));
      let subscribed = 0, failed = []; if (added.length) { const r = await L.mapLimit(pages.filter((p) => !known.has(p.id)), 6, (p) => L.subscribePage(p.id, p.token)); r.forEach((x, n) => { if (x && x.ok) subscribed++; else failed.push({ id: added[n].id, name: added[n].name, error: (x && x.error) || "Meta refused the subscription" }); }); }   // new Pages start sending leads straight away
      return json({ ok: true, total: pages.length, added, subscribed, failed });
    }
    if (action === "clear_secret") {
      const pid = String(body.page_id || "");
      if (!pid) { await sb.from("integration_secrets").delete().eq("integration_id", id).in("name", ["page_access_token", "user_token"]); return json({ ok: true }); }
      if (!/^\d+$/.test(pid)) return json({ ok: false, error: "Invalid page" }, 400);
      await sb.from("integration_secrets").delete().eq("integration_id", id).eq("name", "page_token:" + pid);
      const { data: cur } = await sb.from("integrations").select("config").eq("id", id).single(), cfg = (cur && cur.config) || {};
      await sb.from("integrations").update({ config: { ...cfg, pages: (cfg.pages || []).filter((p) => p.id !== pid) } }).eq("id", id);
      return json({ ok: true });
    }
    if (action === "subscribe_pages" || action === "page_status") {
      const only = body.page_id ? String(body.page_id) : "";
      if (only && !/^\d+$/.test(only)) return json({ ok: false, error: "Invalid page" }, 400);
      const { data: rows } = await sb.from("integration_secrets").select("name,value").eq("integration_id", id).like("name", "page_token:%").limit(300);
      const list = (rows || []).map((r) => ({ id: r.name.slice("page_token:".length), token: r.value })).filter((r) => !only || r.id === only);
      if (!list.length) return json({ ok: false, error: "No Pages are connected yet" }, 400);
      if (action === "subscribe_pages") return json({ ok: true, results: await L.mapLimit(list, 6, (p) => L.subscribePage(p.id, p.token)) });
      const appId = await L.getAppId(list[0].token);
      return json({ ok: true, results: await L.mapLimit(list, 6, (p) => L.pageStatus(p.id, p.token, appId)) });
    }
    if (action === "token_check" || action === "sync_forms") {
      const { data: rows } = await sb.from("integration_secrets").select("name,value").eq("integration_id", id).like("name", "page_token:%").limit(300);
      const list = (rows || []).map((r) => ({ id: r.name.slice("page_token:".length), token: r.value }));
      if (!list.length) return json({ ok: false, error: "No Pages are connected yet" }, 400);
      if (action === "token_check") {
        const results = await L.mapLimit(list, 6, async (p) => {
          const { data: last } = await sb.from("enquiries").select("meta_form_id").eq("meta_page_id", p.id).not("meta_form_id", "is", null).order("id", { ascending: false }).limit(1);
          return L.checkToken(p.token, p.id, last && last[0] && last[0].meta_form_id);
        });
        return json({ ok: true, results });
      }
      // sync_forms: every form on every connected Page, plus the forms our leads came from, saved to meta_forms
      const now = new Date().toISOString(), seen = new Set(), errors = []; let withQuestions = 0;
      const save = async (f) => { seen.add(f.form_id); if (f.questions.length) withQuestions++; await sb.from("meta_forms").upsert({ integration_id: id, form_id: f.form_id, page_id: f.page_id, name: f.name || null, status: f.status || null, locale: f.locale || null, leads_count: f.leads_count, questions: f.questions, created_time: f.created_time || null, follow_up_url: f.follow_up_url || null, fetched_at: now }); if (f.name) await sb.from("enquiries").update({ meta_form_name: f.name }).eq("meta_form_id", f.form_id).or(`meta_form_name.is.null,meta_form_name.eq.Form ${f.form_id}`); };
      await L.mapLimit(list, 4, async (p) => { const r = await L.listPageForms(p.id, p.token); if (!r.ok) errors.push({ page_id: p.id, error: r.err }); for (const f of r.forms) await save(f); });
      const { data: used } = await sb.from("enquiries").select("meta_form_id,meta_page_id").eq("source", "Meta Ads").not("meta_form_id", "is", null).limit(1000);
      const todo = [...new Map((used || []).filter((u) => !seen.has(u.meta_form_id)).map((u) => [u.meta_form_id, u])).values()].slice(0, 50), tokOf = new Map(list.map((p) => [p.id, p.token]));
      await L.mapLimit(todo, 4, async (u) => { const t = tokOf.get(String(u.meta_page_id)); if (!t) return; const r = await L.fetchFormDetails(u.meta_form_id, u.meta_page_id, t); if (r.form) await save(r.form); else if (r.notes[0] && !errors.some((e) => e.error === r.notes[0])) errors.push({ page_id: String(u.meta_page_id), error: r.notes[0] }); });
      return json({ ok: true, pages: list.length, forms: seen.size, with_questions: withQuestions, errors: errors.slice(0, 10) });
    }
    return json({ ok: false, error: "Unknown action" }, 400);
  }

  const wantsTest = url.searchParams.get("test") === "1" || (body && body._test === true);
  if (!viaSecret && !wantsTest) return json({ ok: false, error: "A signed-in session can only run tests (?test=1)" }, 403);

  if (!wantsTest) {                                                                 // rate limit real traffic
    const since = new Date(Date.now() - 60_000).toISOString();
    const { count } = await sb.from("integration_events").select("id", { count: "exact", head: true }).eq("integration_id", id).gte("received_at", since);
    if ((count || 0) > RATE_PER_MIN) return json({ ok: false, error: "Rate limit exceeded" }, 429);
  }

  const safeBody = L.redact(body);                                               // credentials in the payload are never logged or stored
  const log = async (status, message, extra = {}, lead_id = null, payload = safeBody) => {
    try { await sb.from("integration_events").insert({ integration_id: id, status, message, ...L.formInfo(platform, extra), lead_id, payload: L.trimPayload(payload) }); } catch { /* logging must never break capture */ }
  };

  const results = [];
  const items = L.parsePayload(platform, body);
  const failStatus = wantsTest ? "test" : "error";                                // a failed TEST is not a sync error
  if (!items.length) { await log(failStatus, (wantsTest ? "Test: " : "") + "No lead found in the payload"); return json({ ok: false, results: [{ status: "error", message: "No lead found in the payload" }] }, 422); }

  for (const item of items) {
    try {
      if (item.skip) { await log("skipped", item.skip); results.push({ status: "skipped", message: item.skip }); continue; }

      let flat = item.flat, extra = item.extra || {}, answers = null;
      if (item.ref) {                                                               // Meta notification: fetch the lead from the Graph API
        if (wantsTest) { const m = `Meta lead notification recognised (lead ${item.ref.leadgen_id}). Details are fetched from Meta for real leads only.`; await log("test", m, { platform: "fb" }); results.push({ status: "test", message: m }); continue; }
        const pid = String(item.ref.page_id || ""), names = [...(/^\d+$/.test(pid) ? ["page_token:" + pid] : []), "page_access_token"];   // this Page's own token, else the older single token
        const { data: toks } = await sb.from("integration_secrets").select("name,value").eq("integration_id", id).in("name", names), tok = names.map((n) => (toks || []).find((t) => t.name === n)).find(Boolean);
        if (!tok) { const m = `No access token for Facebook Page ${pid || "(unknown)"}. Add it in Integrations \u2192 Sync Settings.`; await log("error", m, {}, null, item.ref); results.push({ status: "error", message: m }); continue; }
        const known = ((integ.config || {}).pages || []).find((g) => String(g.id) === pid), got = await L.fetchMetaLead(item.ref, tok.value, fetch, { pageName: known && known.name }); flat = got.flat; extra = got.extra; answers = got.answers;
        if (extra.form_id) {                                                        // remember each form's real name; reuse it when Meta refuses the lookup for this lead
          const { data: cf } = await sb.from("meta_forms").select("name").eq("integration_id", id).eq("form_id", extra.form_id).maybeSingle();
          if (extra.form_note && cf && cf.name) { extra.form_name = cf.name; extra.form_note = ""; }
          else if (!extra.form_note && extra.form_name) await sb.from("meta_forms").upsert({ integration_id: id, form_id: extra.form_id, page_id: pid || null, name: extra.form_name, fetched_at: new Date().toISOString() });
        }
      }
      if (extra.is_test) { await log("test", "Google test lead received", extra); results.push({ status: "test", message: "Google test lead received" }); continue; }

      const mapped = L.mapLead(flat, (integ.config || {}).mapping);
      if (!wantsTest && platform === "meta" && (integ.config || {}).accept_test_leads === true && L.isMetaTestLead(flat)) L.applyTestLead(mapped);   // opt-in, off by default
      const v = L.validateLead(mapped);
      if (v.error) { await log(failStatus, (wantsTest ? "Test: " : "") + v.error, extra, null, flat); results.push({ status: "error", message: v.error }); continue; }
      const row = L.buildEnquiryRow({ platform, mapped, phone: v.phone, name: v.name, extra, defaults: integ.config || {}, raw: { answers: answers && answers.length ? answers : L.answersFromFlat(flat), data: L.trimPayload(item.ref ? { ref: item.ref, lead: flat } : safeBody) } });
      const preview = { name: row.name, phone: row.phone, email: row.email, interest: row.interest, project: row.project, budget: row.budget, location: row.location, source: row.source, form: L.formInfo(platform, extra).form_name };

      if (wantsTest) { await log("test", "Test OK: lead would be created", extra, null, flat); results.push({ status: "test", message: "Test OK: this lead would be created", preview }); continue; }
      if (!integ.auto_capture) { await log("skipped", "Auto Lead Capture is off", extra, null, flat); results.push({ status: "skipped", message: "Auto Lead Capture is off" }); continue; }

      // duplicates: same platform lead id, or the same phone from the same source within the window
      let dup = null;
      if (row.meta_lead_id) { const { data } = await sb.from("enquiries").select("id").eq("meta_lead_id", row.meta_lead_id).limit(1); dup = data && data[0]; }
      if (!dup) { const since = new Date(Date.now() - L.dedupeWindowMinutes(platform) * 60_000).toISOString(); const { data } = await sb.from("enquiries").select("id").eq("phone", row.phone).eq("source", row.source).gte("created_at", since).limit(1); dup = data && data[0]; }
      if (dup) { await log("duplicate", "Duplicate ignored (already captured)", extra, dup.id, flat); results.push({ status: "duplicate", lead_id: dup.id, message: "Duplicate ignored" }); continue; }

      const { data: ins, error } = await sb.from("enquiries").insert(row).select("id").single();
      if (error) { await log("error", "Could not save the lead: " + error.message, extra, null, flat); results.push({ status: "error", message: "Could not save the lead" }); continue; }
      await log("ok", extra.form_note ? `Lead captured (form name not available: ${extra.form_note})`.slice(0, 300) : "Lead captured", extra, ins.id, flat);
      await sb.from("integrations").update({ last_event_at: new Date().toISOString(), ...(integ.status === "pending" ? { status: "connected" } : {}) }).eq("id", id);
      results.push({ status: "ok", lead_id: ins.id });
    } catch (e) {
      const m = L.scrub((e && e.message) || e); await log(failStatus, m); results.push({ status: "error", message: m });
    }
  }
  const good = results.some((r) => ["ok", "duplicate", "skipped", "test"].includes(r.status));
  return json({ ok: good, results }, good || platform === "meta" || platform === "whatsapp" ? 200 : 422);   // Meta / WhatsApp retry on non-2xx, so bad data is logged, not retried
});
