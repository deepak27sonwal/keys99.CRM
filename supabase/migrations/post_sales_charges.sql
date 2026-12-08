-- Post Sales total value: stamp duty % and registration amount can be changed per booking (defaults 7% and 30,000 apply when empty).
alter table public.post_sales
  add column if not exists stamp_duty_pct numeric(5,2) check (stamp_duty_pct is null or (stamp_duty_pct >= 0 and stamp_duty_pct <= 100)),
  add column if not exists registration_value numeric(14,2) check (registration_value is null or registration_value >= 0);
