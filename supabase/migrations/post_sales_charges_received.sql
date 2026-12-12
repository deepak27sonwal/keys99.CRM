-- Stamp duty, registration and GST: each is Received or Pending. All three received moves the booking to Agreement scheduled.
alter table public.post_sales
  add column if not exists stamp_duty_received boolean not null default false,
  add column if not exists registration_received boolean not null default false,
  add column if not exists gst_received boolean not null default false;
