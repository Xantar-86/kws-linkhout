import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, Camera, ChevronRight, ClipboardCheck, MessageSquare, Sparkles } from "lucide-react";
import { huidigAccount, normaal, spelersVanAdres, ZELF_VANAF_U, type MijnSpeler } from "@/lib/mijn-kws/toegang";
import { isNieuw, overzicht, type Overzicht } from "@/lib/mijn-kws/gegevens";
import { tegelsVoor } from "@/lib/mijn-kws/tegels";
import { rugnummerVan, siteFoto } from "@/lib/jeugd/gegevens";
import { Portret } from "@/app/spelers/Onderdelen";
import { Aanmelden } from "./Formulieren";
import { InstallKaart } from "./Installeren";
import { Band, Kop, Ring, TegelKaart } from "./Onderdelen";
import { alKlaar } from "@/lib/beelden";
import { wedstrijdBron } from "@/lib/mijn-kws/wedstrijden";
import type { WedstrijdBron } from "@/lib/mijn-kws/wedstrijd-keuze";
import { VolgendeWedstrijd } from "./Wedstrijden";
import { gesprekkenVan, nieuwAntwoord } from "@/lib/mijn-kws/gesprek";
import { Agenda } from "./Agenda";
import { Meldingen } from "./Meldingen";
import { publiekeSleutel } from "@/lib/mijn-kws/push";

export default async function MijnKws() {
  const ik = await huidigAccount();
  if (!ik) return <Welkom />;
  if (!ik.akkoord) redirect("/mijn-kws/akkoord");

  const gezin = await spelersVanAdres(ik.email);
  const [overzichten, wedstrijden, gesprekken] = await Promise.all([
    Promise.all(gezin.map((m) => overzicht(m, ik.email))),
    Promise.all(gezin.map(wedstrijdBron)),
    Promise.all(gezin.map((m) => gesprekkenVan(m, ik.email))),
  ]);
  const zelf = gezin.find((m) => m.rol === "speler");
  const ouder = gezin.flatMap((m) => m.speler.ouders).find((o) => o.email && normaal(o.email) === ik.email);
  const voornaam = zelf?.speler.voornaam ?? ouder?.naam?.trim().split(/\s+/)[0] ?? "";
  const kinderen = gezin.filter((m) => m.rol === "ouder");

  return (
    <div className="grid gap-8">
      <Band>
        <div className="grid max-w-xl gap-2">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-primary-300">Mijn KWS</p>
          <h1 className="font-display text-4xl font-bold uppercase leading-none sm:text-5xl">Dag{voornaam ? ` ${voornaam}` : ""}!</h1>
          <p className="text-white/75">
            {zelf && kinderen.length === 0
              ? "Hier vind je je aanwezigheden, de verslagen van je trainer en alles wat de club voor je klaarzet."
              : "Hier vind je per speler de aanwezigheden, de verslagen van de trainer en alles wat de club voor jullie klaarzet."}
          </p>
        </div>
      </Band>

      {gezin.length === 0 ? (
        <section className="grid gap-2 rounded-2xl border border-zand-200 bg-white p-6">
          <h2 className="font-display text-xl font-bold uppercase">Geen speler gevonden</h2>
          <p className="text-inkt-700">
            Je adres staat op dit moment bij geen enkele speler in Spond. Vraag je trainer of afgevaardigde om het na te kijken.
          </p>
        </section>
      ) : (
        <section className="grid gap-4">
          <Kop>{gezin.length === 1 ? (zelf ? "Jouw profiel" : "Jouw speler") : "Jouw spelers"}</Kop>
          <div className="grid gap-4 md:grid-cols-2">
            {gezin.map((m, i) => (
              <SpelerKaart key={m.speler.id} m={m} o={overzichten[i]} w={wedstrijden[i]} antwoord={nieuwAntwoord(gesprekken[i])} />
            ))}
          </div>
        </section>
      )}

      <InstallKaart />
      {gezin.length > 0 && publiekeSleutel() && <Meldingen sleutel={publiekeSleutel()!} />}

      <section className="grid gap-4">
        <Kop sub="Alles van de club op één plaats.">Voor jou klaargezet</Kop>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tegelsVoor(gezin).map((t) => (
            <TegelKaart key={t.sleutel} t={t} />
          ))}
        </div>
      </section>

      {gezin.length > 0 && <Agenda naam={zelf ? `${zelf.speler.voornaam} ${zelf.speler.achternaam}` : (ouder?.naam?.trim() ?? "")} />}
    </div>
  );
}

function SpelerKaart({ m, o, w, antwoord }: { m: MijnSpeler; o: Overzicht; w: WedstrijdBron; antwoord: boolean }) {
  const s = m.speler;
  const naam = `${s.voornaam} ${s.achternaam}`;
  const foto = siteFoto(s);
  const nr = rugnummerVan(s);
  const nieuw = o.verslagen.find(isNieuw);
  // Meekijken bij een speler die zelf invult, is geen taak voor de ouder.
  const teDoen = o.open.filter((x) => !x.ingediend && !x.meekijken);
  return (
    <Link
      href={`/mijn-kws/speler/${s.id}`}
      className="group relative grid gap-5 overflow-hidden rounded-3xl bg-inkt-900 p-5 text-white shadow-zwevend transition hover:-translate-y-0.5 hover:shadow-opgetild"
    >
      <div aria-hidden className="absolute -right-16 inset-y-0 w-28 skew-x-[-24deg] bg-primary-700/90 transition group-hover:bg-primary-600" />
      <div className="relative flex items-center gap-4">
        {foto ? (
          <Image src={foto.klein} unoptimized={alKlaar(foto.klein)} alt="" width={72} height={72} className="h-18 w-18 rounded-2xl bg-inkt-800 object-cover ring-2 ring-white/15" />
        ) : (
          <span className="rounded-2xl ring-2 ring-white/15">
            <Portret foto={null} naam={naam} grootte={72} />
          </span>
        )}
        <div className="grid min-w-0 gap-1">
          <span className="font-display text-2xl font-bold uppercase leading-none">{s.voornaam}</span>
          <span className="truncate text-sm text-white/65">
            {m.ploegen.map((p) => p.kort).join(", ")}
            {nr !== undefined && <> · nr. {nr}</>}
          </span>
        </div>
        <ChevronRight className="relative ml-auto h-5 w-5 text-white/70 transition group-hover:translate-x-0.5" />
      </div>

      <div className="relative grid grid-cols-2 gap-3">
        <Ring procent={o.training} label="trainingen dit seizoen" licht />
        <Ring procent={o.wedstrijd} label="wedstrijden dit seizoen" licht />
      </div>

      <VolgendeWedstrijd bron={w}>
        <CalendarDays className="h-3.5 w-3.5 shrink-0" />
      </VolgendeWedstrijd>

      {(teDoen.length > 0 || nieuw || antwoord || !o.toestemming) && (
        <div className="relative flex flex-wrap gap-2 text-xs font-semibold">
          {teDoen.length > 0 && (
            <span className="flex items-center gap-1.5 rounded-full bg-primary-600 px-3 py-1">
              <ClipboardCheck className="h-3.5 w-3.5" /> Evaluatie in te vullen
            </span>
          )}
          {nieuw && (
            <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-inkt-900">
              <Sparkles className="h-3.5 w-3.5 text-primary-700" /> Nieuw verslag van de trainer
            </span>
          )}
          {antwoord && (
            <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-inkt-900">
              <MessageSquare className="h-3.5 w-3.5 text-primary-700" /> Antwoord van de jeugdcoördinator
            </span>
          )}
          {!o.toestemming && (
            <span className="flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-inkt-900">
              <Camera className="h-3.5 w-3.5" /> Toestemming foto&apos;s nog niet ingevuld
            </span>
          )}
        </div>
      )}
    </Link>
  );
}

function Welkom() {
  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr] lg:items-start">
      <Band>
        <div className="grid max-w-md gap-4">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-primary-300">Voor spelers en ouders</p>
          <h1 className="font-display text-4xl font-bold uppercase leading-none sm:text-5xl">Mijn KWS</h1>
          <p className="text-white/80">
            Je eigen plek bij KWS Linkhout: de aanwezigheden, de verslagen van de trainer en alles wat de club voor jou klaarzet, zoals de
            toestemming voor foto&apos;s en de voetbalkampen.
          </p>
          <ul className="grid gap-2 text-sm text-white/80">
            <li className="flex gap-2">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary-500" />
              Ouders melden aan met het e-mailadres dat in Spond staat.
            </li>
            <li className="flex gap-2">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary-500" />
              Vanaf U{ZELF_VANAF_U} kunnen spelers ook zelf aanmelden, met hun eigen adres uit Spond.
            </li>
            <li className="flex gap-2">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary-500" />
              De eerste keer kies je zelf een wachtwoord via een link in je mailbox.
            </li>
          </ul>
        </div>
      </Band>
      <section className="grid gap-4 rounded-3xl border border-zand-200 bg-white p-6 shadow-blad">
        <Aanmelden />
      </section>
    </div>
  );
}
