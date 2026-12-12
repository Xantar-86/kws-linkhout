-- Een gesprek met de trainer inplannen: de trainer stelt een paar momenten
-- voor, de ouders kiezen er een (of laten weten dat er geen past). Enkel een
-- nieuwe tabel; raakt niets aan van wat de live site nu gebruikt.
--
-- Eén afspraak per speler per evaluatieronde. Stelt de trainer nieuwe
-- momenten voor, dan wordt dezelfde rij overschreven en vervalt de keuze.

create table public.jeugd_afspraken (
  id uuid primary key default gen_random_uuid(),
  ronde_id uuid not null references public.jeugd_rondes (id) on delete cascade,
  speler_id text not null references public.jeugd_spelers (id) on delete cascade,
  ploeg_id text,
  -- [{ "op": "2026-12-17T19:00", "waar": "Kantine" }], tijd in Belgische tijd.
  momenten jsonb not null check (jsonb_typeof(momenten) = 'array' and jsonb_array_length(momenten) between 1 and 4),
  -- Duur van het gesprek in minuten, voor de agenda.
  duur integer not null default 30 check (duur between 10 and 120),
  -- Een woordje van de trainer bij de momenten (niet verplicht).
  uitleg text check (length(uitleg) <= 1000),
  -- Wie de momenten voorstelde: account op /spelers, voor de mail terug.
  trainer_id uuid references public.jeugd_gebruikers (id) on delete set null,
  trainer_naam text,
  -- Telt elke nieuwe reeks momenten; zit in de sleutel van de melding en de agenda.
  versie integer not null default 1,
  -- De keuze van de ouders: index in momenten, of -1 als er geen past.
  gekozen integer check (gekozen is null or gekozen between -1 and 3),
  gekozen_door text check (length(gekozen_door) <= 120),
  gekozen_op timestamptz,
  -- Bij "geen past": wanneer het wel kan.
  antwoord text check (length(antwoord) <= 1000),
  -- Hoe vaak de ouders al kozen: een rem op heen en weer klikken (en mails).
  keuzes integer not null default 0,
  aangemaakt timestamptz not null default now(),
  gewijzigd timestamptz not null default now(),
  unique (ronde_id, speler_id)
);
create index jeugd_afspraken_ploeg on public.jeugd_afspraken (ploeg_id);

alter table public.jeugd_afspraken enable row level security;
revoke all on public.jeugd_afspraken from anon, authenticated;
-- Enkel de server (service_role) mag erin, zoals bij de andere jeugdtabellen.
grant select, insert, update, delete on public.jeugd_afspraken to service_role;
