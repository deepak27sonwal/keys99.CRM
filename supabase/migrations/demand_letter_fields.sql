-- Demand letter: per-project letterhead / bank details and per-demand construction stage.
alter table public.projects
  add column if not exists site_address text,
  add column if not exists bank_beneficiary text,
  add column if not exists bank_name text,
  add column if not exists bank_account text,
  add column if not exists bank_ifsc text,
  add column if not exists bank_branch text,
  add column if not exists signatory_company text,
  add column if not exists letter_terms text,
  add column if not exists logo_left text,     -- small data: URL (client-resized) shown top-left on the letter
  add column if not exists logo_right text;
alter table public.payment_demands
  add column if not exists stage_name text,
  add column if not exists stage_pct numeric(6,2) check (stage_pct is null or (stage_pct > 0 and stage_pct <= 100));
