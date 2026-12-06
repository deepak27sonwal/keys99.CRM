# Idea (parked, not built): per-project lead form link + QR code

Status: discussed, parked by the user ("remember it, we will create it later"). Nothing implemented. Resume when the user says so; first settle the open questions below, then run the normal flow (branch → tests → PR → `@codex review` → user says "Merge").

## Idea
On each Project page, generate a public link and a QR code to a short "add enquiry" form for that project. Share it with the receptionist (site office) and with customers (WhatsApp, brochure, hoarding). A submission becomes a lead in the CRM for that project.

## Why
Walk-in visitors fill in their own details on their phone; nobody types them. Reuses existing project auto-assignment, phone duplicate check, and the source field.

## Proposed design (first version)
- Link: `…/enquire.html?p=<random token>` (a random token per project, not the project name; can be rotated or switched off). Stored on the project (new column or small `project_links` table; additive migration + `supabase/schema.sql`).
- Form fields: name, mobile, email (optional), property type + configuration, budget range (reuse the Add Lead slider helpers in `js/modals.js`), optional preferred visit date. Project and developer pre-filled and locked; status always "New Leads".
- Source "QR / Link" (add to `LEAD_SOURCES`), plus a tag/label showing which link it came from; optional per-link label ("Reception", "Brochure", a channel partner).
- QR on the project page (`js/property.js`): show QR, Copy link, Download PNG / printable A4 standee. Use a small QR library from an allowed CDN, pinned version.
- Safe submit: do NOT insert straight into `enquiries` with the public key. Go through a Supabase Edge Function that verifies the token, validates fields, rate-limits by IP and phone, rejects bots (honeypot / captcha), then inserts with the service role and returns a thank-you. Reuse the phone duplicate check (`phone_matches` rpc) and project auto-assignment.
- After submit: assigned by existing project rules, RM notified as usual, lead tagged with its origin like the "Manual" tag.
- Later: several labelled links per project, per-link scan/lead counts, visit-booking step.

## Open questions (ask the user before building)
1. Who fills it in: visitor on own phone, or receptionist on a shared tablet (needs auto-reset after each submit)?
2. One link per project, or several labelled ones (start with one + optional label)?
3. Assignment: project auto-assign rules, or a named site RM?
4. Page branding: project name only, or logo, developer and RERA number too?
5. Consent: "I agree to be contacted" checkbox and privacy line?
6. Hosting: same GitHub Pages site, or the user's own domain (e.g. housingmantra.in)?

## Verification (when built)
Playwright with mocked Supabase for the form (required validation, locked project, token-based project lookup, honeypot, success page, phone width, dark mode) and the project-page QR/copy/download; SQL tests (rolled back) for the token table/RLS and the Edge Function checks (bad token, rate limit, duplicate phone); then GitHub Pages check after merge.
