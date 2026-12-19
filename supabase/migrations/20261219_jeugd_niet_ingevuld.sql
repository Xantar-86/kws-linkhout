-- De trainer kan een evaluatie afsluiten zonder in te vullen (bv. langdurig gekwetst).
-- ingediend blijft leeg, dus er volgt geen verslag; de reden staat hier.
alter table public.jeugd_evaluaties
  add column if not exists niet_ingevuld_reden text,
  add column if not exists niet_ingevuld_op timestamptz,
  add column if not exists niet_ingevuld_door text;
comment on column public.jeugd_evaluaties.niet_ingevuld_reden is 'Trainer sloot de evaluatie af zonder in te vullen (bv. langdurig gekwetst).';
