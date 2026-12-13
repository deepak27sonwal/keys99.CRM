-- Shared default booking note / terms, used on the Booking details PDF when a project has none of its own.
insert into public.app_settings (key, value) values ('booking_note_default', '""'::jsonb), ('booking_terms_default', '""'::jsonb) on conflict (key) do nothing;
drop policy if exists "all read booking defaults" on public.app_settings;
create policy "all read booking defaults" on public.app_settings for select to authenticated using (key in ('booking_note_default', 'booking_terms_default'));
