-- A "mandate" project gets the demand letter (bank details, site address, logos...). Projects already configured stay usable.
alter table public.projects add column if not exists is_mandate boolean not null default false;
update public.projects set is_mandate = true where coalesce(bank_account,'') <> '' or coalesce(bank_name,'') <> '' or coalesce(site_address,'') <> '';
