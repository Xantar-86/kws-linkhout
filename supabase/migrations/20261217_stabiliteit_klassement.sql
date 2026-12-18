-- Spelers kunnen zichzelf uit het ploegklassement halen.
alter table public.stab_spelers add column if not exists klassement boolean not null default true;
