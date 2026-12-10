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
            <li>De verslagen van de evaluaties, maar enkel nadat de trainer ze besproken en vrijgegeven heeft.</li>
            <li>Of het formulier voor de toestemming voor foto&apos;s en filmpjes ingevuld is.</li>
            <li>De namen van de trainers van de ploeg.</li>
          </ul>
          <p>
            Een ouder ziet enkel zijn eigen kinderen, een speler enkel zichzelf. Notities van trainers, medische informatie en
            aandachtspunten staan niet in Mijn KWS.
          </p>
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
