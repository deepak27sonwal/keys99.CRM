-- Booking form: optional floor, carpet area and parking shown on the Booking details PDF.
alter table public.bookings
  add column if not exists floor_no text,
  add column if not exists carpet_area text,
  add column if not exists parking_type text;
