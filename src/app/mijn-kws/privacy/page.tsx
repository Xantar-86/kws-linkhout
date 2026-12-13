import type { Metadata } from "next";
import Link from "next/link";
import { PRIVACY_VERSIE } from "@/lib/mijn-kws/toegang";
import { Band } from "../Onderdelen";

export const metadata: Metadata = { title: "Privacyverklaring Mijn KWS" };

/**
 * De privacyverklaring van Mijn KWS. Een aanvulling op de algemene
 * privacyverklaring van de club (public/Docs/Privacyverklaring.pdf).
 *
 * Inhoud gewijzigd? Verhoog PRIVACY_VERSIE in lib/mijn-kws/toegang.ts: dan
 * vraagt Mijn KWS iedereen bij de volgende aanmelding opnieuw om akkoord.
 */

function Deel({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2">
      <h2 className="font-display text-xl font-bold uppercase">{titel}</h2>
      <div className="grid gap-2 leading-relaxed text-inkt-800 [&_li]:ml-5 [&_li]:list-disc">{children}</div>
    </section>
  );
}

export default function Privacy() {
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <Band klein>
        <div className="grid gap-1">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-primary-300">Mijn KWS</p>
          <h1 className="font-display text-3xl font-bold uppercase leading-none sm:text-4xl">Privacyverklaring</h1>
          <p className="text-sm text-white/65">Versie {PRIVACY_VERSIE}</p>
        </div>
      </Band>

      <article className="grid gap-7 rounded-3xl border border-zand-200 bg-white p-6 shadow-blad sm:p-8">
        <p className="leading-relaxed text-inkt-800">
          Mijn KWS is de online omgeving van KWS Linkhout voor spelers en ouders. Deze verklaring legt uit welke gegevens je er ziet,
          welke gegevens we bijhouden over je account en wat je rechten zijn. Ze vult de{" "}
          <a href="/Docs/Privacyverklaring.pdf" target="_blank" className="font-semibold text-primary-700 underline">
            algemene privacyverklaring van de club
          </a>{" "}
          aan.
        </p>

        <Deel titel="Wie is verantwoordelijk?">
          <p>
            KWS vzw, met maatschappelijke zetel te Linkhout, Kambergen 23. Voor alle vragen over je gegevens kun je terecht op{" "}
            <a href="mailto:info@kwslinkhout.be" className="font-semibold text-primary-700">info@kwslinkhout.be</a>.
          </p>
        </Deel>

        <Deel titel="Wie kan aanmelden?">
          <ul>
            <li>Ouders van jeugdspelers, met het e-mailadres dat bij de speler in Spond staat.</li>
            <li>Spelers vanaf U15, met hun eigen e-mailadres uit Spond. Tot en met U13 melden enkel de ouders aan.</li>
          </ul>
          <p>Wie welke speler ziet, volgt telkens uit de adressen in Spond. Staat je adres niet meer in Spond, dan kun je niet meer aanmelden.</p>
        </Deel>

        <Deel titel="Wat zie je in Mijn KWS?">
          <ul>
            <li>Naam, ploeg, rugnummer en positie van de speler.</li>
            <li>De aanwezigheden op trainingen en wedstrijden, zoals ze in Spond staan.</li>
            <li>De verslagen van de evaluaties, maar enkel nadat de trainer ze vrijgegeven heeft en de speler zijn eigen evaluatie ingevuld heeft.</li>
            <li>Je eigen antwoorden op een evaluatie, ook nadat die afgesloten is.</li>
            <li>Of het formulier voor de toestemming voor foto&apos;s en filmpjes ingevuld is.</li>
            <li>De namen van de trainers van de ploeg.</li>
            <li>De wedstrijden, uitslagen en het klassement van de ploeg, zoals de voetbalbond ze publiceert.</li>
          </ul>
          <p>
            Een ouder ziet enkel zijn eigen kinderen, een speler enkel zichzelf. Notities van trainers staan niet in Mijn KWS. De
            aandachtspunten (allergie, medisch) ziet enkel een ouder, niet de speler.
          </p>
        </Deel>

        <Deel titel="Wat je zelf via Mijn KWS doorgeeft">
          <ul>
            <li>
              <strong>Gesprek met de jeugdcoördinator.</strong> Je berichten en de antwoorden van de club worden bewaard bij de speler.
              Enkel de jeugdcoördinatoren en het bestuur lezen ze, de trainer niet.
            </li>
            <li>
              <strong>Aandachtspunten.</strong> Allergieën, medicatie, medische info en waar de trainers rekening mee moeten houden, met je
              naam. Dat zijn medische gegevens: de club bewaart ze enkel als je daar uitdrukkelijk toestemming voor geeft, en noteert
              wanneer je dat deed. De trainers van de ploeg, de jeugdcoördinatoren en het bestuur zien ze in het spelersdossier; enkel de
              jeugdcoördinatoren en het bestuur kunnen ze daar aanpassen. Je kan ze altijd zelf aanpassen of wissen, en dan verdwijnt ook je
              toestemming.
            </li>
            <li>
              <strong>Ongeval.</strong> Wat je invult (datum, wanneer en hoe het gebeurde, het letsel, je naam en e-mailadres en eventueel een telefoonnummer) en
              het formulier van de geneesheer dat je oplaadt. Dat zijn medische gegevens. Pas als je het formulier oplaadt, gaat alles per
              mail naar de club, die de aangifte bij de verzekering van de voetbalbond indient. In het spelersdossier zien de trainers van de
              ploeg, de jeugdcoördinatoren en het bestuur de details en het document.
            </li>
            <li>
              <strong>Attest voor de mutualiteit.</strong> Op het formulier zetten we enkel de naam van de speler, nooit een adres of
              rijksregisternummer. Een attest van een kamp krijg je enkel als de speler voor dat kamp ingeschreven was en betaald heeft;
              daarvoor vergelijken we de naam en geboortedatum uit de inschrijving met de gegevens van de speler.
            </li>
            <li>
              <strong>Helpen bij de club.</strong> Als je je opgeeft als vrijwilliger: je naam, e-mailadres, telefoonnummer en waarmee je
              wilt helpen. Dat gaat per mail naar info@kwslinkhout.be en wordt bewaard zodat de club je kan contacteren.
            </li>
          </ul>
        </Deel>

        <Deel titel="Meldingen">
          <ul>
            <li>
              Bij een nieuw verslag van de trainer, een antwoord van de jeugdcoördinator of een evaluatie om in te vullen, komt er een
              melding onder het belletje bovenaan. Die meldingen blijven staan tot je ze zelf wist.
            </li>
            <li>
              Zet je de meldingen op je gsm aan, dan bewaren we voor dat toestel een adres van de meldingsdienst van Apple, Google of je
              browser. Daarlangs sturen we de melding. Een melding zegt enkel wat er is en voor welke speler, nooit de inhoud: ze kan op
              een vergrendeld scherm verschijnen.
            </li>
            <li>
              Zet je de meldingen uit met de knop in Mijn KWS, dan wissen we dat adres meteen. Zet je ze uit in de instellingen van je
              toestel, dan wissen we het zodra de meldingsdienst laat weten dat het niet meer werkt.
            </li>
          </ul>
        </Deel>

        <Deel titel="Wat houden we bij over je account?">
          <ul>
            <li>Je e-mailadres.</li>
            <li>Je wachtwoord, enkel versleuteld. Niemand bij de club kan het lezen.</li>
            <li>Wanneer je laatst aanmeldde, en mislukte pogingen om aan te melden (om misbruik tegen te gaan).</li>
            <li>Wanneer je akkoord ging met welke versie van deze privacyverklaring.</li>
            <li>Wanneer we je een mail stuurden om een wachtwoord te kiezen (de club mag maar een beperkt aantal mails per dag versturen).</li>
          </ul>
        </Deel>

        <Deel titel="Waarom?">
          <p>
            Om spelers en ouders zelf te laten volgen hoe het met de speler gaat bij de club, en om alles wat de club voor hen klaarzet op
            één plaats te zetten. De gegevens van de speler gebruiken we voor de werking van de jeugdopleiding. We verkopen niets en
            gebruiken niets voor reclame.
          </p>
        </Deel>

        <Deel titel="Wie verwerkt de gegevens voor ons?">
          <ul>
            <li>Spond, de app waarin de ploegen, trainingen en wedstrijden staan.</li>
            <li>Supabase, de databank van de clubsite, met servers in Ierland.</li>
            <li>Vercel, waar de clubsite draait.</li>
            <li>Resend, dat de mails van de club verstuurt.</li>
            <li>De meldingsdienst van Apple, Google of je browser, als je de meldingen op je gsm aanzet.</li>
          </ul>
          <p>Binnen de club zien de trainers, de jeugdcoördinator en het bestuur de gegevens van de spelers waarvoor ze verantwoordelijk zijn.</p>
        </Deel>

        <Deel titel="Cookies">
          <p>
            Mijn KWS gebruikt één cookie, enkel om je aangemeld te houden (maximaal 90 dagen). De clubsite houdt anonieme
            bezoekersstatistieken bij zonder cookies.
          </p>
        </Deel>

        <Deel titel="Hoe lang?">
          <p>
            KWS bewaart de gegevens niet langer dan nodig voor de werking van de jeugdopleiding. Je account blijft bestaan tot je vraagt om
            het te verwijderen.
          </p>
        </Deel>

        <Deel titel="Je rechten">
          <p>
            Je kunt je gegevens altijd inkijken, laten verbeteren of laten verwijderen, je verzetten tegen een verwerking en je akkoord
            intrekken. Stuur daarvoor een mail naar{" "}
            <a href="mailto:info@kwslinkhout.be" className="font-semibold text-primary-700">info@kwslinkhout.be</a>. Klopt een
            gegeven in Spond niet, laat het dan ook weten aan je trainer of afgevaardigde.
          </p>
          <p>
            Ben je niet tevreden over hoe we met je gegevens omgaan, dan kun je een klacht indienen bij de Gegevensbeschermingsautoriteit
            (gegevensbeschermingsautoriteit.be).
          </p>
        </Deel>

        <Link href="/mijn-kws" className="w-fit rounded-xl bg-inkt-900 px-5 py-3 text-sm font-bold text-white hover:bg-primary-700">
          Naar Mijn KWS
        </Link>
      </article>
    </div>
  );
}
