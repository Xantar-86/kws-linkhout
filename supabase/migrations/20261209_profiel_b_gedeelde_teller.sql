-- Spelersomgeving /profiel, deel B: pas uitvoeren bij het live zetten.
-- De teller van de evaluatiemails telt dan ook de mails van /profiel mee, zodat
-- het daglimiet voor alle mails van de jeugd samen geldt.

create or replace function public.jeugd_mails_vandaag()
returns integer language sql security definer set search_path to 'public' as $$
  select (
    (select count(*) from jeugd_mails
      where aangemaakt >= (date_trunc('day', now() at time zone 'utc') at time zone 'utc') and status <> 'fout')
    + (select count(*) from profiel_mails
      where aangemaakt >= (date_trunc('day', now() at time zone 'utc') at time zone 'utc') and status <> 'fout')
  )::int;
$$;

create or replace function public.jeugd_mail_reserveer(p_rijen jsonb, p_max integer)
returns table(ok boolean, vandaag integer) language plpgsql security definer set search_path to 'public' as $$
declare
  teller int;
  n int := jsonb_array_length(p_rijen);
begin
  perform pg_advisory_xact_lock(hashtext('jeugd_mails_dag'));
  teller := jeugd_mails_vandaag();
  if teller + n > p_max then
    return query select false, teller;
    return;
  end if;
  insert into jeugd_mails (id, ronde_id, speler_id, ploeg_id, adres, links, door)
  select (x->>'id')::uuid, (x->>'ronde_id')::uuid, x->>'speler_id', x->>'ploeg_id', x->>'adres',
         array(select jsonb_array_elements_text(x->'links')), x->>'door'
  from jsonb_array_elements(p_rijen) x;
  return query select true, teller + n;
end;
$$;
