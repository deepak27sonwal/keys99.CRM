-- GST can be One time (the full GST is one charge) or Partial (a GST % on each payment demand).
alter table public.post_sales add column if not exists gst_type text not null default 'one_time' check (gst_type in ('one_time','partial'));
alter table public.payment_demands add column if not exists gst_pct numeric(6,2) not null default 0 check (gst_pct >= 0 and gst_pct <= 100);
