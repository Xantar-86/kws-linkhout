-- Ouders vullen de aandachtspunten zelf in via Mijn KWS. Gezondheidsgegevens:
-- enkel met uitdrukkelijke toestemming van een ouder (GDPR art. 9.2.a).
alter table public.jeugd_aandacht
  add column if not exists toestemming_op timestamptz,
  add column if not exists toestemming_door text;

comment on column public.jeugd_aandacht.toestemming_op is 'Wanneer een ouder in Mijn KWS toestemming gaf om deze info te bewaren en te tonen aan de staf van de ploeg.';
comment on column public.jeugd_aandacht.toestemming_door is 'Naam van de ouder die toestemming gaf.';
