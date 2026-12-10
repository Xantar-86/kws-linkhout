-- Spelersomgeving /profiel, deel A: enkel nieuwe tabellen en een nieuwe functie.
-- Raakt niets aan van wat de live site nu gebruikt.
--
-- Accounts voor spelers (vanaf U15) en ouders. Wie welke speler ziet, staat
-- hier niet: dat volgt telkens uit de e-mailadressen in Spond (jeugd_spelers).

create table public.profiel_accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  wachtwoord text,
  sessie_versie int not null default 1,
  mislukt int not null default 0,
  geblokkeerd_tot timestamptz,
  aangemaakt timestamptz not null default now(),
  laatst_aangemeld timestamptz
);

-- Links om een wachtwoord te kiezen. Enkel de hash van de code staat hier.
create table public.profiel_links (
  hash text primary key,
  email text not null,
  aangemaakt timestamptz not null default now(),
  geldig_tot timestamptz not null,
  gebruikt timestamptz
);
create index profiel_links_email on public.profiel_links (email, aangemaakt desc);

-- Elke mail die /profiel verstuurt, voor het daglimiet (samen met jeugd_mails).
create table public.profiel_mails (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  aangemaakt timestamptz not null default now(),
  status text not null default 'wacht' check (status in ('wacht', 'verstuurd', 'fout')),
  resend_id text,
  fout text
);
create index profiel_mails_dag on public.profiel_mails (aangemaakt);

-- Wie wanneer akkoord ging met welke versie van de privacyverklaring.
create table public.profiel_akkoorden (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.profiel_accounts (id) on delete cascade,
  email text not null,
  versie text not null,
  tijdstip timestamptz not null default now(),
  unique (account_id, versie)
);

alter table public.profiel_accounts enable row level security;
alter table public.profiel_links enable row level security;
alter table public.profiel_mails enable row level security;
alter table public.profiel_akkoorden enable row level security;
revoke all on public.profiel_accounts, public.profiel_links, public.profiel_mails, public.profiel_akkoorden from anon, authenticated;

-- Alle mails van de jeugd van vandaag samen: evaluaties en /profiel.
create or replace function public.profiel_mails_vandaag_samen()
returns integer language sql security definer set search_path to 'public' as $$
  select (
    (select count(*) from jeugd_mails
      where aangemaakt >= (date_trunc('day', now() at time zone 'utc') at time zone 'utc') and status <> 'fout')
    + (select count(*) from profiel_mails
      where aangemaakt >= (date_trunc('day', now() at time zone 'utc') at time zone 'utc') and status <> 'fout')
  )::int;
$$;
revoke all on function public.profiel_mails_vandaag_samen() from anon, authenticated, public;

-- Een plaats reserveren voor een mail van /profiel. Telt de evaluatiemails van
-- vandaag mee. Geeft het id terug, of null als het daglimiet vol is.
create or replace function public.profiel_mail_reserveer(p_email text, p_max integer)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare
  nieuw uuid;
begin
  perform pg_advisory_xact_lock(hashtext('jeugd_mails_dag'));
  if profiel_mails_vandaag_samen() + 1 > p_max then
    return null;
  end if;
  insert into profiel_mails (email) values (p_email) returning id into nieuw;
  return nieuw;
end;
$$;
revoke all on function public.profiel_mail_reserveer(text, integer) from anon, authenticated, public;

-- De server van de site (service_role) moet erbij; anon en authenticated niet.
grant select, insert, update, delete on public.profiel_accounts, public.profiel_links, public.profiel_mails, public.profiel_akkoorden to service_role;
grant execute on function public.profiel_mails_vandaag_samen() to service_role;
grant execute on function public.profiel_mail_reserveer(text, integer) to service_role;
