-- Kleine instellingen van de site die zonder nieuwe uitrol moeten kunnen
-- wijzigen, zoals de adressen van de API van de voetbalbond (sleutel
-- rbfa_adressen: een lijst van https-adressen, het eerste wordt eerst
-- geprobeerd) en de toestand van de wachter daarop (rbfa_storing).

create table public.site_instellingen (
  sleutel text primary key,
  waarde jsonb not null,
  bijgewerkt timestamptz not null default now()
);

alter table public.site_instellingen enable row level security;
revoke all on public.site_instellingen from anon, authenticated;
grant select, insert, update, delete on public.site_instellingen to service_role;

insert into public.site_instellingen (sleutel, waarde)
values ('rbfa_adressen', '["https://www.rbfa.be/graphql"]'::jsonb);
