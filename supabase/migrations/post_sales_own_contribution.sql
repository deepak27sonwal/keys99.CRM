-- Own contribution charge (e.g. 10% own contribution, 90% loan): an amount added to the booking's total, with its own Received / Pending status.
alter table public.post_sales
  add column if not exists own_contribution numeric(14,2) not null default 0 check (own_contribution >= 0),
  add column if not exists own_contribution_received boolean not null default false;
