-- Meldingen in Mijn KWS: het belletje bovenaan. Elke melding komt hier per
-- account terecht, ook wie de meldingen op de gsm niet aanzette. De sleutel
-- zorgt dat niemand dezelfde melding twee keer krijgt.
create table public.profiel_meldingen (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.profiel_accounts(id) on delete cascade,
  sleutel text not null check (length(sleutel) between 1 and 200),
  titel text not null check (length(titel) between 1 and 120),
  tekst text not null check (length(tekst) <= 300),
  pad text not null check (pad like '/mijn-kws%' and length(pad) <= 200),
  aangemaakt timestamptz not null default now(),
  gelezen timestamptz,
  unique (account_id, sleutel)
);
create index profiel_meldingen_account on public.profiel_meldingen (account_id, aangemaakt desc);

alter table public.profiel_meldingen enable row level security;
revoke all on public.profiel_meldingen from anon, authenticated;
grant select, insert, update, delete on public.profiel_meldingen to service_role;
