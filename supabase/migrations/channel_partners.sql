-- Channel partners: the firms / people who bring leads. Admins manage them in Settings; everyone signed in can read them to pick one on a lead.
create table if not exists public.channel_partners (
  id bigint generated always as identity primary key,
  name text not null check (length(trim(name)) > 1),
  firm text,
  phone text not null check (length(trim(phone)) > 0),
  email text,
  city text,
  commission_pct numeric(5,2) check (commission_pct is null or (commission_pct >= 0 and commission_pct <= 100)),
  rera_no text,
  pan text,
  gst text,
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  notes text,
  created_by text,
  created_at timestamptz not null default now()
);
create unique index if not exists channel_partners_phone_key on public.channel_partners ((right(regexp_replace(phone, '\D', '', 'g'), 10)));
alter table public.channel_partners enable row level security;
drop policy if exists "admin all channel partners" on public.channel_partners;
create policy "admin all channel partners" on public.channel_partners for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "signed-in read channel partners" on public.channel_partners;
create policy "signed-in read channel partners" on public.channel_partners for select to authenticated using (public.is_admin() or public.my_member_id() is not null);
-- the partner a lead came through (the partner can be deleted: the lead keeps its other details)
alter table public.enquiries add column if not exists channel_partner_id bigint references public.channel_partners(id) on delete set null;
create index if not exists enquiries_channel_partner_idx on public.enquiries (channel_partner_id);
