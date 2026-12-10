-- Mijn KWS, uitbreiding van 10/12/2026.

-- 1. Gesprekken die ouders zelf beginnen in Mijn KWS hangen aan een speler in
--    plaats van aan een evaluatie. Een bericht hangt aan minstens een van beide.
--    Afgehandeld zet de coördinator op het laatste bericht van de ouders.
alter table public.jeugd_berichten alter column evaluatie_id drop not null;
alter table public.jeugd_berichten
  add column speler_id text references public.jeugd_spelers(id) on delete cascade,
  add column afgehandeld timestamptz,
  add column afgehandeld_door text;
alter table public.jeugd_berichten
  add constraint jeugd_berichten_waarover check (evaluatie_id is not null or speler_id is not null);
create index jeugd_berichten_speler on public.jeugd_berichten (speler_id, aangemaakt) where speler_id is not null;

-- 2. Meldingen op de gsm (web push): de toestellen per account.
create table public.profiel_push (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.profiel_accounts(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  aangemaakt timestamptz not null default now(),
  laatst_ok timestamptz,
  mislukt int not null default 0
);
create index profiel_push_account on public.profiel_push (account_id);

-- Wat al gemeld is, zodat niemand twee keer dezelfde melding krijgt.
create table public.profiel_push_gemeld (
  account_id uuid not null references public.profiel_accounts(id) on delete cascade,
  sleutel text not null,
  aangemaakt timestamptz not null default now(),
  primary key (account_id, sleutel)
);

-- 3. Vrijwilligers die zich opgeven via Mijn KWS.
create table public.profiel_vrijwilligers (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references public.profiel_accounts(id) on delete set null,
  naam text not null check (length(naam) between 1 and 120),
  email text not null,
  telefoon text,
  taken text[] not null default '{}',
  opmerking text check (opmerking is null or length(opmerking) <= 2000),
  aangemaakt timestamptz not null default now()
);

alter table public.profiel_push enable row level security;
alter table public.profiel_push_gemeld enable row level security;
alter table public.profiel_vrijwilligers enable row level security;
revoke all on public.profiel_push, public.profiel_push_gemeld, public.profiel_vrijwilligers from anon, authenticated;
grant select, insert, update, delete on public.profiel_push, public.profiel_push_gemeld, public.profiel_vrijwilligers to service_role;
