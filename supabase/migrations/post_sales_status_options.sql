-- Post Sales status dropdown: exactly 7 options. Existing rows are mapped first.
alter table public.post_sales drop constraint if exists post_sales_agreement_status_check;
update public.post_sales set agreement_status = case agreement_status
  when 'Draft received' then 'Draft shared' when 'Customer signing' then 'Agreement schedule'
  when 'Signed' then 'Agreement done' when 'Registered' then 'Agreement done' else agreement_status end;
alter table public.post_sales add constraint post_sales_agreement_status_check check (agreement_status in
  ('Stamp Duty Received','Registration Amount Received','GST Received','Draft pending','Draft shared','Agreement schedule','Agreement done'));
