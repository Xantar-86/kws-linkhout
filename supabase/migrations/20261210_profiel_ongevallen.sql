-- Ongevalsmeldingen uit Mijn KWS, met de opgeladen (door de geneesheer
-- ingevulde) getuigschriften. De documenten staan in de private opslagmap
-- "ongevallen"; enkel de server (service_role) kan erbij. In het
-- spelersdossier zien enkel coördinator en bestuur de documenten.

create table public.profiel_ongevallen (
  id uuid primary key default gen_random_uuid(),
  speler_id text not null references public.jeugd_spelers(id) on delete cascade,
  account_id uuid references public.profiel_accounts(id) on delete set null,
  gemeld_door text,
  email text,
  telefoon text,
  datum date not null,
  tijdens text not null check (tijdens in ('training', 'wedstrijd', 'andere')),
  beschrijving text not null check (length(beschrijving) between 5 and 3000),
  letsel text check (letsel is null or length(letsel) <= 500),
  bestanden jsonb not null default '[]'::jsonb,
  aangemaakt timestamptz not null default now()
);
create index profiel_ongevallen_speler on public.profiel_ongevallen (speler_id, aangemaakt desc);

alter table public.profiel_ongevallen enable row level security;
revoke all on public.profiel_ongevallen from anon, authenticated;
grant select, insert, update, delete on public.profiel_ongevallen to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ongevallen', 'ongevallen', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp']);

-- Naar wie de meldingen en documenten gaan (aanpasbaar zonder uitrol).
insert into public.site_instellingen (sleutel, waarde)
values ('ongeval_adressen', '["info@kwslinkhout.be", "gert.peremans@kellogg.com"]'::jsonb);
