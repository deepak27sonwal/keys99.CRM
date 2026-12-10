-- Photos taken on a visit, tagged with the project they belong to: { "visits/<id>/<file>": "<project name>" }.
alter table public.site_visits add column if not exists project_photos jsonb not null default '{}'::jsonb;
