import Link from "next/link";
import { huidigeBeheerder } from "@/lib/jeugd/toegang";
import { laatsteSync } from "@/lib/jeugd/gegevens";
import { db } from "@/lib/supabase";
import { KAMP } from "@/lib/voetbalkamp/kamp";
import { EVENEMENT } from "@/lib/mosselfeest/kaart";
import { basisUrl } from "@/lib/jeugd/url";
import { KopieerAlles } from "@/components/jeugd/Formulieren";
import { tijdstip } from "@/app/spelers/Onderdelen";
import { Aanmelden } from "./Aanmelden";

/**
 * Een overzicht van alles wat de club online heeft staan: formulieren voor
 * ouders, werkschermen, de kantine-tv en wat er vanzelf loopt. Bijhouden
 * gebeurt hier met de hand: komt er iets bij, zet het in lijst().
 *
 * Enkel voor de beheerder, met een eigen aanmelding: deze pagina hoort niet
 * bij het spelersdossier en staat daar ook niet in het menu.
 */

type Stand = "loopt" | "auto" | "afgelopen" | "gepland";
type Item = {
  titel: string;
  pad: string;
  uitleg: string;
  stand?: Stand;
  standTekst?: string;
  toegang?: string;
  extern?: boolean;
};
type Groep = { titel: string; uitleg: string; items: Item[] };

const STAND: Record<Stand, string> = {
  loopt: "bg-emerald-100 text-emerald-800",
  auto: "bg-sky-100 text-sky-800",
  afgelopen: "bg-zand-200 text-inkt-700",
  gepland: "bg-amber-100 text-amber-900",
};

function voorbij(iso: string): boolean {
  return new Date(iso).getTime() < Date.now();
}

function lijst(sync: Awaited<ReturnType<typeof laatsteSync>>, aantallen: { toestemmingen: number; spelers: number }): Groep[] {
  const kampVoorbij = voorbij(`${KAMP.dagen[KAMP.dagen.length - 1]}T23:59:59+01:00`);
  const mosselVoorbij = voorbij((EVENEMENT.zittingen[EVENEMENT.zittingen.length - 1] as { tot?: string }).tot ?? EVENEMENT.inschrijvenTot);
  return [
    {
      titel: "Formulieren voor ouders en leden",
      uitleg: "Publieke pagina's. De meeste staan niet in het menu van de site: de link gaat via de club naar de ouders.",
      items: [
        {
          titel: "Toestemming beeldmateriaal jeugd",
          pad: "/toestemming",
          uitleg: `Ouders kiezen per kanaal wat mag. Komt in het spelersdossier, in de mail van de club en in OneDrive. ${aantallen.toestemmingen} formulieren binnen.`,
          stand: "loopt",
        },
        {
          titel: "Evaluaties voor speler en ouders",
          pad: "/spelers/evaluaties",
          uitleg: "Elke speler en elke ouder krijgt een persoonlijke link per evaluatieronde. De jeugdcoördinator verstuurt ze per ploeg in één keer via info@kwslinkhout.be (maximaal 80 mails per dag).",
          stand: "loopt",
          toegang: "persoonlijke link",
        },
        {
          titel: KAMP.naam,
          pad: "/voetbalkamp",
          uitleg: `Inschrijven voor het kamp van ${KAMP.datumTekst}.`,
          stand: kampVoorbij ? "afgelopen" : "loopt",
        },
        {
          titel: `${EVENEMENT.naam} ${EVENEMENT.jaar}`,
          pad: "/mosselfeest",
          uitleg: `Inschrijven en bestellen voor ${EVENEMENT.datumTekst}.`,
          stand: mosselVoorbij ? "afgelopen" : voorbij(EVENEMENT.inschrijvenTot) ? "gepland" : "loopt",
          standTekst: mosselVoorbij ? undefined : voorbij(EVENEMENT.inschrijvenTot) ? "inschrijving dicht" : undefined,
        },
        { titel: "Sponsor worden en wedstrijdbal", pad: "/sponsoring", uitleg: "Sponsorformules, Project Linkwood Park en een wedstrijdbal sponsoren met online betaling (Mollie). Ook op sponsoring.kwslinkhout.be.", stand: "loopt" },
        { titel: "Proeftraining", pad: "/proeftraining", uitleg: "Een training komen proberen, met de trainingsuren per ploeg.", stand: "loopt" },
        { titel: "Lid worden", pad: "/word-lid", uitleg: "Alles voor nieuwe leden: lidgeld, inschrijven, veelgestelde vragen.", stand: "loopt" },
        { titel: "Attest mutualiteit", pad: "/documenten-mutualiteit", uitleg: "Het attest voor de terugbetaling van het lidgeld. Kort adres: /mutualiteit.", stand: "loopt" },
        { titel: "KWS Cup 2026", pad: "/kws-cup-2026", uitleg: "Tornooipagina met het schema.", stand: "loopt" },
        { titel: "Stabiliteitstraining", pad: "/stabiliteitstraining", uitleg: "Oefenschema's voor de ploegen, met eigen login voor de trainers.", stand: "loopt" },
      ],
    },
    {
      titel: "Spelersdossier",
      uitleg: "Achter aanmelden, voor trainers, coördinatoren en bestuur. Elk ziet enkel zijn eigen ploegen.",
      items: [
        { titel: "Ploegen en spelersfiches", pad: "/spelers", uitleg: `${aantallen.spelers} actieve spelers uit Spond, met aanwezigheid, aandachtspunten en notities.`, stand: "loopt", toegang: "aanmelden" },
        { titel: "Evaluaties", pad: "/spelers/evaluaties", uitleg: "Rondes per ploeg maken, online zetten, per ploeg mailen via info@, opvolgen en verslag delen.", stand: "loopt", toegang: "aanmelden" },
        { titel: "Toestemmingen beeldmateriaal", pad: "/spelers/toestemmingen", uitleg: "Wie heeft het formulier ingevuld, wie nog niet, met de persoonlijke link om te sturen. Kort adres: /gdpr.", stand: "loopt", toegang: "aanmelden" },
        { titel: "Coördinator", pad: "/spelers/coordinator", uitleg: "Overzicht per speler en de vertrouwelijke opmerkingen van ouders.", stand: "loopt", toegang: "coördinator en bestuur" },
        { titel: "Beheer", pad: "/spelers/beheer", uitleg: "Accounts, Spond-koppeling en meldingen.", stand: "loopt", toegang: "beheerder" },
      ],
    },
    {
      titel: "Werkschermen mosselfeest en voetbalkamp",
      uitleg: "Voor de vrijwilligers tijdens en na het evenement.",
      items: [
        { titel: "Overzicht voetbalkamp", pad: "/voetbalkamp/overzicht", uitleg: "Alle inschrijvingen, betalingen en lijsten.", toegang: "wachtwoord", stand: kampVoorbij ? "afgelopen" : "loopt" },
        { titel: "Overzicht mosselfeest", pad: "/mosselfeest/overzicht", uitleg: "Inschrijvingen per zitting, bewerken en kaarten toevoegen.", toegang: "wachtwoord", stand: mosselVoorbij ? "afgelopen" : "loopt" },
        { titel: "Avondscherm (kassa)", pad: "/mosselfeest/kassa", uitleg: "Afvinken wie er is, splitsen, cash of Bancontact.", toegang: "wachtwoord", stand: mosselVoorbij ? "afgelopen" : "loopt" },
        { titel: "Keuken", pad: "/mosselfeest/keuken", uitleg: "Wat de keuken per zitting moet klaarmaken.", toegang: "wachtwoord", stand: mosselVoorbij ? "afgelopen" : "loopt" },
        { titel: "Afdrukken", pad: "/mosselfeest/afdruk", uitleg: "Lijsten en kaartjes om af te drukken.", toegang: "wachtwoord", stand: mosselVoorbij ? "afgelopen" : "loopt" },
        { titel: "LeftOvers", pad: "/mosselfeest/leftovers", uitleg: "Wat er per dag nodig is tegenover wat er voorzien wordt.", toegang: "wachtwoord", stand: mosselVoorbij ? "afgelopen" : "loopt" },
      ],
    },
    {
      titel: "Sociale media en kantine-tv",
      uitleg: "Wat er op Facebook, Instagram en het scherm in de kantine komt.",
      items: [
        { titel: "Weekoverzicht", pad: "/matchday/weekoverzicht", uitleg: "De uitslagen van het weekend als beeld. Gaat elke maandag om 18 uur vanzelf naar Facebook en Instagram via de thuis-pc; de knop op de pagina is de terugval.", stand: "auto" },
        { titel: "Matchday-opdrachten", pad: "/matchday/opdrachten", uitleg: "Per wedstrijd een opdracht om het matchday-beeld te maken.", toegang: "sleutel in de link", stand: "loopt" },
        { titel: "Matchday-post goedkeuren", pad: "/matchday/goedkeuren", uitleg: "Een gemaakte post nakijken en laten plaatsen, via de link uit de mail.", toegang: "link uit de mail", stand: "loopt" },
        { titel: "Tv-scherm kantine", pad: "/uitslagen-sponsoring", uitleg: "Om beurten uitslagen, klassement per ploeg, ploegfoto's en sponsors. Met ?ploeg=25&sponsor=12 stel je de duur in.", stand: "loopt" },
        { titel: "Tv-scherm voor de IAdea-speler", pad: "/uitslagen-sponsoring/tv", uitleg: "Lichte versie voor de mediaspeler in de kantine (oude Chrome).", stand: "loopt" },
      ],
    },
    {
      titel: "Website",
      uitleg: "Het beheer van de inhoud van kwslinkhout.be.",
      items: [
        { titel: "Startpagina", pad: "/", uitleg: "De publieke site van de club.", stand: "loopt" },
        { titel: "Inhoud beheren (CMS)", pad: "/admin", uitleg: "Nieuws, berichten en pagina's aanpassen.", toegang: "aanmelden", stand: "loopt" },
      ],
    },
    {
      titel: "Loopt vanzelf op de achtergrond",
      uitleg: "Taken zonder pagina. Hier zie je wanneer ze lopen.",
      items: [
        {
          titel: "Spond-koppeling",
          pad: "/spelers/beheer",
          uitleg: `Elke nacht om 4 uur de laatste 45 dagen en 3 weken vooruit; in de nacht van zondag op maandag het hele seizoen.${sync ? ` Laatste run: ${tijdstip(sync.start)}${sync.ok === false ? ", mislukt" : ""}.` : ""}`,
          stand: sync?.ok === false ? "gepland" : "auto",
          standTekst: sync?.ok === false ? "laatste run mislukt" : undefined,
        },
        { titel: "Toestemmingen naar OneDrive", pad: "/spelers/toestemmingen", uitleg: "De mappenwachter op de thuis-pc zet elk online formulier in Goedkeuring Spelers, per ploeg.", stand: "auto" },
        { titel: "Herinnering en controle weekoverzicht", pad: "/matchday/weekoverzicht", uitleg: "Maandag 7 uur een herinnering, maandag 20 uur een controle of het weekoverzicht geplaatst is.", stand: "auto" },
        { titel: "Database wakker houden", pad: "/", uitleg: "Elke ochtend een seintje naar de database, zodat het gratis project niet gepauzeerd wordt.", stand: "auto" },
      ],
    },
  ];
}

export default async function AllesOnline() {
  const ik = await huidigeBeheerder();
  if (!ik) {
    return (
      <div className="mx-auto mt-10 grid max-w-sm gap-5 rounded-xl border border-zand-200 bg-white p-6 shadow-zacht">
        <div className="grid gap-1">
          <h1 className="font-display text-2xl font-bold uppercase">Aanmelden</h1>
          <p className="text-sm text-inkt-700">Enkel voor de beheerder van de site.</p>
        </div>
        <Aanmelden />
      </div>
    );
  }
  const [sync, basis, t, s] = await Promise.all([
    laatsteSync().catch(() => null),
    basisUrl(),
    db().from("jeugd_toestemmingen").select("id", { count: "exact", head: true }).not("speler_id", "is", null).not("speler_id", "like", "DEMO%"),
    db().from("jeugd_spelers").select("id", { count: "exact", head: true }).eq("actief", true).not("id", "like", "DEMO%"),
  ]);
  const groepen = lijst(sync, { toestemmingen: t.count ?? 0, spelers: s.count ?? 0 });
  const www = basis.includes("localhost") ? "https://www.kwslinkhout.be" : basis;

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="font-display text-3xl font-bold uppercase">Alles online</h1>
        <p className="max-w-3xl text-inkt-700">
          Alles wat KWS Linkhout online heeft staan, met de link erbij. Klik om erheen te gaan of kopieer het adres om door te sturen.
        </p>
        <nav className="flex flex-wrap gap-1.5 pt-2">
          {groepen.map((g, i) => (
            <a key={g.titel} href={`#groep-${i}`} className="rounded-md border border-zand-300 bg-white px-2.5 py-1 text-sm font-medium hover:border-inkt-600">
              {g.titel}
            </a>
          ))}
        </nav>
      </div>

      {groepen.map((g, i) => (
        <section key={g.titel} id={`groep-${i}`} className="grid scroll-mt-4 gap-3">
          <div className="grid gap-0.5">
            <h2 className="font-display text-xl font-bold uppercase tracking-wide">{g.titel}</h2>
            <p className="text-sm text-inkt-600">{g.uitleg}</p>
          </div>
          <ul className="grid gap-3 md:grid-cols-2">
            {g.items.map((it) => {
              const adres = `${www}${it.pad}`;
              return (
                <li key={it.titel} className="group relative grid content-start gap-2 rounded-xl border border-zand-200 bg-white p-4 shadow-zacht transition hover:border-primary-300 hover:shadow-md">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <Link href={it.pad} target="_blank" className="font-display text-lg font-bold leading-tight after:absolute after:inset-0 group-hover:text-primary-700">
                      {it.titel}
                    </Link>
                    <span className="flex flex-wrap gap-1">
                      {it.stand && (
                        <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STAND[it.stand]}`}>
                          {it.standTekst ?? { loopt: "Loopt", auto: "Automatisch", afgelopen: "Afgelopen", gepland: "Let op" }[it.stand]}
                        </span>
                      )}
                      {it.toegang && <span className="rounded-md bg-inkt-900 px-2 py-0.5 text-xs font-semibold text-white">{it.toegang}</span>}
                    </span>
                  </div>
                  <p className="text-sm text-inkt-700">{it.uitleg}</p>
                  <div className="relative z-10 flex flex-wrap items-center gap-2">
                    <code className="truncate rounded-md bg-zand-100 px-2 py-1 text-xs text-inkt-700">{adres.replace(/^https?:\/\//, "")}</code>
                    <KopieerAlles tekst={adres} label="Kopieer" />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
