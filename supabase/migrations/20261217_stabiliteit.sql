-- Stabiliteitstraining in de clubsite (was de aparte app apps/kracht-app op
-- Neon). Enkel nieuwe tabellen met het voorvoegsel stab_; raakt niets aan van
-- wat de live site nu gebruikt.
--
-- Schema: blokken en oefeningen met ploeg_id null zijn het clubschema, voor
-- elke jeugdploeg. Een trainer voegt eigen blokken of oefeningen toe met de
-- ploeg_id van zijn ploeg (enkel die ploeg ziet ze), en verbergt onderdelen
-- van het clubschema voor zijn ploeg in stab_verborgen.
--
-- Spelers zijn de spelers uit het dossier (jeugd_spelers, uit Spond). Ze melden
-- zich aan via Mijn KWS of met voornaam en pincode; zonder eigen pincode is dat
-- de verjaardag (DDMM) uit het dossier.

create table public.stab_blokken (
  id uuid primary key default gen_random_uuid(),
  ploeg_id text references public.jeugd_ploegen (id) on delete cascade,
  titel text not null check (length(titel) between 1 and 80),
  rondes integer not null default 1 check (rondes between 1 and 5),
  notitie text not null default '' check (length(notitie) <= 300),
  volgorde integer not null default 0,
  -- Verwijderen verbergt enkel, zodat oude dagen blijven kloppen.
  actief boolean not null default true,
  aangemaakt_door uuid references public.jeugd_gebruikers (id) on delete set null,
  aangemaakt timestamptz not null default now()
);
create index stab_blokken_ploeg on public.stab_blokken (ploeg_id);

create table public.stab_oefeningen (
  id uuid primary key default gen_random_uuid(),
  blok_id uuid not null references public.stab_blokken (id) on delete cascade,
  -- null: hoort bij het clubschema (of bij het blok van de ploeg).
  ploeg_id text references public.jeugd_ploegen (id) on delete cascade,
  naam text not null check (length(naam) between 1 and 80),
  -- "45 sec", "1 min", "20 keer": een tijd geeft de speler een timer.
  dosering text not null default '' check (length(dosering) <= 40),
  beschrijving text not null default '' check (length(beschrijving) <= 400),
  -- Sleutel van de lijntekening (src/lib/stabiliteit/figuren.ts).
  figuur text not null default '' check (figuur ~ '^[a-z]{0,20}$'),
  volgorde integer not null default 0,
  actief boolean not null default true,
  aangemaakt_door uuid references public.jeugd_gebruikers (id) on delete set null,
  aangemaakt timestamptz not null default now()
);
create index stab_oefeningen_blok on public.stab_oefeningen (blok_id);
create index stab_oefeningen_ploeg on public.stab_oefeningen (ploeg_id);

-- Onderdelen van het clubschema die een ploeg niet doet (blok of oefening).
create table public.stab_verborgen (
  ploeg_id text not null references public.jeugd_ploegen (id) on delete cascade,
  item_id uuid not null,
  door uuid references public.jeugd_gebruikers (id) on delete set null,
  op timestamptz not null default now(),
  primary key (ploeg_id, item_id)
);

create table public.stab_spelers (
  speler_id text primary key references public.jeugd_spelers (id) on delete cascade,
  -- Eigen pincode (scrypt). Leeg: de verjaardag als DDMM.
  pincode text,
  akkoord timestamptz,
  akkoord_versie integer not null default 0,
  -- Verhogen = op elk toestel afgemeld.
  sessie_versie integer not null default 1,
  -- De ploeg waarvan de speler het schema doet, als hij in meer dan een ploeg staat.
  ploeg_id text references public.jeugd_ploegen (id) on delete set null,
  laatst timestamptz
);

create table public.stab_vinkjes (
  speler_id text not null references public.jeugd_spelers (id) on delete cascade,
  datum date not null,
  oefening_id uuid not null references public.stab_oefeningen (id) on delete cascade,
  ronde integer not null check (ronde between 1 and 5),
  tijd timestamptz not null default now(),
  primary key (speler_id, datum, oefening_id, ronde)
);
create index stab_vinkjes_datum on public.stab_vinkjes (datum);

-- Per speler per dag "x van y", vastgelegd bij elk vinkje: een latere
-- wijziging aan het schema verandert de historiek niet.
create table public.stab_dagen (
  speler_id text not null references public.jeugd_spelers (id) on delete cascade,
  datum date not null,
  ploeg_id text,
  gedaan integer not null,
  totaal integer not null,
  primary key (speler_id, datum)
);
create index stab_dagen_datum on public.stab_dagen (datum);

-- Rem op het raden van pincodes (per naam en per adres).
create table public.stab_pogingen (
  sleutel text primary key,
  n integer not null,
  tot timestamptz not null
);

do $$
declare t text;
begin
  foreach t in array array['stab_blokken','stab_oefeningen','stab_verborgen','stab_spelers','stab_vinkjes','stab_dagen','stab_pogingen'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    -- Enkel de server (service_role) mag erin, zoals bij de jeugdtabellen.
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- Een foute poging tellen; geeft het nieuwe aantal terug.
create or replace function public.stab_poging(p_sleutel text) returns integer
language sql security definer set search_path = public as $$
  insert into stab_pogingen (sleutel, n, tot) values (p_sleutel, 1, now() + interval '15 minutes')
  on conflict (sleutel) do update set
    n = case when stab_pogingen.tot < now() then 1 else stab_pogingen.n + 1 end,
    tot = case when stab_pogingen.tot < now() then now() + interval '15 minutes' else stab_pogingen.tot end
  returning n;
$$;
revoke all on function public.stab_poging(text) from public, anon, authenticated;
grant execute on function public.stab_poging(text) to service_role;

-- Het clubschema: de oefeningen van Jasper Peremans, zoals in de oude app.
do $$
declare b uuid;
begin
  insert into stab_blokken (titel, rondes, notitie, volgorde) values ('Warming-up', 1, '', 0) returning id into b;
  insert into stab_oefeningen (blok_id, naam, dosering, beschrijving, figuur, volgorde) values
    (b, 'Plaatslopen met losgooien', '1 min', 'Rustig lopen op de plek, armen voor en achter zwaaien.', 'lopen', 0),
    (b, 'Heupcirkels', '1 min', 'Handen in de zij, grote cirkels maken met de heupen.', 'heupcirkel', 1),
    (b, 'Knieheffen', '1 min', 'Knie tot heuphoogte tillen, romp recht.', 'knieheffen', 2),
    (b, 'Zijwaartse stappen met romprotatie', '1 min', 'Stap opzij, draai je bovenlichaam mee.', 'zijstap', 3),
    (b, 'Armcirkels', '1 min', 'Armen grote cirkels, voorwaarts en achterwaarts.', 'armcirkel', 4),
    (b, 'Lichte jumping jacks', '1 min', 'Rustig tempo, voeten openen en sluiten, romp stabiel.', 'jacks', 5);

  insert into stab_blokken (titel, rondes, notitie, volgorde) values ('Kern: blok A', 2, 'Doe de hele reeks twee keer.', 1) returning id into b;
  insert into stab_oefeningen (blok_id, naam, dosering, beschrijving, figuur, volgorde) values
    (b, 'Plank', '45 sec', 'Onderarmen en tenen, lichaam in een rechte lijn.', 'voorplank', 0),
    (b, 'Dead bug', '45 sec', 'Rug op de vloer, tegenovergestelde arm en been strekken.', 'deadbug', 1),
    (b, 'Side plank rechts', '30 sec', 'Op de rechteronderarm, heupen hoog houden.', 'zijplank', 2),
    (b, 'Side plank links', '30 sec', 'Zelfde als rechts.', 'zijplank', 3),
    (b, 'Bird-dog', '1 min', 'Tegenovergestelde arm en been strekken en terug.', 'birddog', 4);

  insert into stab_blokken (titel, rondes, notitie, volgorde) values ('Kern: blok B', 2, 'Doe de hele reeks twee keer.', 2) returning id into b;
  insert into stab_oefeningen (blok_id, naam, dosering, beschrijving, figuur, volgorde) values
    (b, 'Single-leg stand rechts', '1 min', 'Balans op één been, knie licht gebogen.', 'eenbeen', 0),
    (b, 'Single-leg stand links', '1 min', 'Herhalen aan de andere zijde.', 'eenbeen', 1),
    (b, 'Achterwaartse lunges', '1 min', 'Stap achteruit, rustig zakken, romp recht.', 'lunge', 2),
    (b, 'Squat hold', '45 sec', 'Zitpositie vasthouden, knieën boven de voeten.', 'squat', 3),
    (b, 'Knee-to-elbow rotation', '1 min', 'Knie optillen naar de tegenovergestelde elleboog.', 'knieelleboog', 4),
    (b, 'Hip hinge', '1 min', 'Romp recht naar voren kantelen vanuit de heup.', 'hinge', 5);

  insert into stab_blokken (titel, rondes, notitie, volgorde) values ('Kern: blok C', 2, 'Doe de hele reeks twee keer.', 3) returning id into b;
  insert into stab_oefeningen (blok_id, naam, dosering, beschrijving, figuur, volgorde) values
    (b, 'Mountain climbers', '45 sec', 'Plankpositie, knie naar de borst, gecontroleerd.', 'climber', 0),
    (b, 'Glute bridge', '1 min', 'Heupen omhoog, een rechte lijn vormen.', 'brug', 1),
    (b, 'Plank met schoudertaps', '45 sec', 'Schouders aantikken zonder de heup te draaien.', 'schoudertap', 2),
    (b, 'Superman hold', '45 sec', 'Armen en benen optillen en vasthouden.', 'superman', 3),
    (b, 'Rotational lunge', '1 min', 'Lunge en de romp draaien naar de voorste knie.', 'rotlunge', 4);

  insert into stab_blokken (titel, rondes, notitie, volgorde) values ('Kracht', 2, 'Na de reeks 2 min rust, daarna alles nog één keer.', 4) returning id into b;
  insert into stab_oefeningen (blok_id, naam, dosering, beschrijving, figuur, volgorde) values
    (b, 'Push-ups', '20 keer', 'Lichaam in een rechte lijn, borst tot net boven de grond.', 'pomp', 0),
    (b, 'Pomphouding', '30 sec', 'Na de push-ups blijven staan in pomphouding.', 'pomp', 1),
    (b, 'Sit-ups', '20 keer', '', 'situp', 2),
    (b, 'Benen laag, romp op', '30 sec', 'Op de rug liggen, benen 10 cm van de grond en de romp oprichten.', 'hollow', 3),
    (b, 'Push-ups', '15 keer', '', 'pomp', 4),
    (b, 'Sit-ups', '15 keer', '', 'situp', 5),
    (b, 'Benen laag, romp op', '30 sec', 'Op de rug liggen, benen 10 cm van de grond en de romp oprichten.', 'hollow', 6);
end $$;
