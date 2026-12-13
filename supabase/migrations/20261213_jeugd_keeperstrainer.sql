-- Keeperstrainer: een vinkje bij het account en een eigen evaluatie per keeper.
--
-- De keeperstrainer vult dezelfde vragen in als de trainer, maar vanuit wat
-- hij op de keeperstraining ziet. Zijn evaluatie staat als rol
-- 'keeperstrainer' naast die van de trainer (een per keeper per ronde).

alter table public.jeugd_gebruikers
  add column if not exists keeperstrainer boolean not null default false;

comment on column public.jeugd_gebruikers.keeperstrainer is
  'Keeperstrainer: ziet de tab Keepers en evalueert alle keepers van de lopende rondes.';

alter table public.jeugd_evaluaties drop constraint if exists jeugd_evaluaties_rol_check;
alter table public.jeugd_evaluaties
  add constraint jeugd_evaluaties_rol_check check (rol = any (array['trainer', 'speler', 'ouders', 'keeperstrainer']));
