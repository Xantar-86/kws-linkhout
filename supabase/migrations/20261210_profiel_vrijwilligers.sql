-- De tabel profiel_vrijwilligers staat in 20261210_mijn_kws_uitbreiding.sql.
-- Hier komt enkel bij voor welk evenement uit de clubagenda iemand zich
-- aanbiedt (leeg = algemeen, "als er iets is").
alter table public.profiel_vrijwilligers
  add column evenement text check (evenement is null or length(evenement) <= 200);
