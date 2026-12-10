-- Which other projects the customer visited, asked when a site visit is marked completed (empty = only this project).
alter table public.site_visits add column if not exists other_projects text[] not null default '{}';
