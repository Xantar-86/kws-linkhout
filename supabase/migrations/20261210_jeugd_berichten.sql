-- Gesprek over een vertrouwelijke opmerking van de ouders: de antwoorden van
-- de coördinator en de reacties van de ouders. Enkel een nieuwe tabel; raakt
-- niets aan van wat de live site nu gebruikt.
--
-- Elk antwoord van de club heeft een eigen code voor de knop "Reageer" in de
-- mail. Enkel de hash van die code staat hier. Wordt de evaluatie verwijderd,
-- dan verdwijnt het gesprek mee.

create table public.jeugd_berichten (
  id uuid primary key default gen_random_uuid(),
  evaluatie_id uuid not null references public.jeugd_evaluaties (id) on delete cascade,
  van text not null check (van in ('club', 'ouders')),
  tekst text not null check (length(tekst) between 1 and 4000),
  -- Naam van wie schreef (coördinator, of wat de ouder invulde).
  door text,
  -- Adressen waar een antwoord van de club naartoe ging.
  naar text[] not null default '{}',
  -- Hash van de code in de knop "Reageer" (enkel bij berichten van de club).
  code_hash text unique,
  aangemaakt timestamptz not null default now()
);
create index jeugd_berichten_evaluatie on public.jeugd_berichten (evaluatie_id, aangemaakt);

alter table public.jeugd_berichten enable row level security;
revoke all on public.jeugd_berichten from anon, authenticated;
-- Enkel de server (service_role) mag erin, zoals bij de andere jeugdtabellen.
grant select, insert, update, delete on public.jeugd_berichten to service_role;
