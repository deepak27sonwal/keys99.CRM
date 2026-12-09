-- Token / booking amount paid at booking (optional, not more than the agreement value).
alter table public.bookings add column if not exists booking_amount numeric(14,2) check (booking_amount is null or booking_amount >= 0);
