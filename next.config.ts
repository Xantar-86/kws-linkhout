import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: false,
  // Het toestemmingsformulier vult op de server het echte clubdocument in en
  // leest dat met fs uit public/. Zonder deze regel kan de bundelaar niet zien
  // dat die pdf nodig is en ontbreekt hij in de serverfunctie op Vercel.
  outputFileTracingIncludes: {
    '/api/toestemming': ['./public/Docs/gdpr/*.pdf'],
    // Mutualiteitsformulieren uit het CMS staan buiten public/ (prive/mutualiteit)
    // en worden enkel na controle doorgegeven.
    '/mijn-kws/mutualiteit/[id]': ['./prive/mutualiteit/**/*', './content/mutualiteit-secties/*.md'],
    '/documenten-mutualiteit/pdf': ['./prive/mutualiteit/**/*', './content/mutualiteit-secties/*.md'],
    '/api/voetbalkamp/attest': ['./prive/mutualiteit/**/*', './content/mutualiteit-secties/*.md'],
    '/mijn-kws/speler/[id]': ['./content/mutualiteit-secties/*.md'],
  },
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'kwslinkhout.be' }],
        destination: 'https://www.kwslinkhout.be/:path*',
        permanent: true,
      },
      // De ploegen hadden een adres met een vraagteken (/ploegen/team?slug=u9-a).
      // Nu heeft elke ploeg een eigen pad; wie de oude link nog heeft, komt
      // blijvend op het nieuwe uit. Zonder slug: naar het overzicht.
      {
        source: '/ploegen/team',
        has: [{ type: 'query', key: 'slug', value: '(?<slug>[a-z0-9-]+)' }],
        destination: '/ploegen/:slug',
        permanent: true,
      },
      { source: '/ploegen/team', destination: '/ploegen', permanent: true },
      // De U16 heet sinds september 2026 U17 B, en de U17 werd U17 A.
      { source: '/ploegen/u16', destination: '/ploegen/u17-b', permanent: true },
      { source: '/ploegen/u17', destination: '/ploegen/u17-a', permanent: true },
      // Zelfde verhaal voor de clubinfo-secties.
      {
        source: '/clubinfo/sectie',
        has: [{ type: 'query', key: 'slug', value: '(?<slug>[a-z0-9-]+)' }],
        destination: '/clubinfo/:slug',
        permanent: true,
      },
      { source: '/clubinfo/sectie', destination: '/clubinfo', permanent: true },
      // Het blad met wat er per dag nodig is heette eerst "voorraad". Het
      // bestuur noemt dat al jaren LeftOvers, dus heet het nu zo; wie de oude
      // link nog heeft, komt op de juiste pagina uit.
      {
        source: '/mosselfeest/voorraad',
        destination: '/mosselfeest/leftovers',
        permanent: false,
      },
      // En voor de nieuwsartikels.
      {
        source: '/nieuws/artikel',
        has: [{ type: 'query', key: 'slug', value: '(?<slug>[a-z0-9-]+)' }],
        destination: '/nieuws/:slug',
        permanent: true,
      },
      { source: '/nieuws/artikel', destination: '/nieuws', permanent: true },
      // Kort adres voor het overzicht van de toestemmingsformulieren (achter aanmelden).
      { source: '/:kort(gdpr|GDPR|Gdpr)', destination: '/spelers/toestemmingen', permanent: false },
      // Een kortere verwijzing om door te geven of op een affiche te zetten.
      // Hoofdletters staan erbij omdat iemand die de link overtypt van een
      // blad niet met kleine letters bezig is; webadressen zijn hoofdletter-
      // gevoelig en zonder deze varianten kom je op een foutmelding uit.
      //
      // Tijdelijk en niet blijvend: een browser onthoudt een blijvende
      // doorverwijzing zo hardnekkig dat je ze later niet meer weg krijgt bij
      // wie ze een keer gevolgd heeft.
      {
        source:
          '/:kort(mutualiteit|Mutualiteit|kws-mutualiteit|KWS-Mutualiteit|Kws-Mutualiteit|KWS-mutualiteit)',
        destination: '/documenten-mutualiteit',
        permanent: false,
      },
    ];
  },
  async rewrites() {
    return {
      // sponsoring.kwslinkhout.be is de sponsorpagina, met dat adres in de
      // adresbalk. De rest (beelden, /api/sponsoring) komt gewoon van
      // dezelfde site. De canonical van de pagina blijft www.kwslinkhout.be.
      beforeFiles: [
        {
          source: '/',
          has: [{ type: 'host', value: 'sponsoring.kwslinkhout.be' }],
          destination: '/sponsoring',
        },
      ],
      // De stabiliteitstraining is een aparte app (Vercel-project
      // krachtschema, bron apps/kracht-app). Ze staat daar zelf ook op
      // /stabiliteitstraining, zodat al haar links hier gewoon kloppen, en ze
      // komt van dezelfde site: aanmelden en de cookie blijven hier.
      afterFiles: [
        { source: '/stabiliteitstraining', destination: 'https://krachtschema.vercel.app/stabiliteitstraining' },
        { source: '/stabiliteitstraining/:pad*', destination: 'https://krachtschema.vercel.app/stabiliteitstraining/:pad*' },
      ],
    };
  },
  async headers() {
    return [
      // Het CMS en de interne matchday-schermen horen niet in een
      // zoekresultaat. robots.txt vraagt het al vriendelijk; deze kop is de
      // afspraak die ook geldt als iemand er toch naartoe linkt.
      {
        source: '/admin/:pad*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      {
        source: '/matchday/:pad*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      // De stabiliteitstraining: enkel via de link, niet in Google.
      {
        source: '/stabiliteitstraining/:pad*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      // Het toestemmingsformulier voor beeldmateriaal gaat via de
      // afgevaardigden naar de ouders van één ploeg en hoort niet in een
      // zoekresultaat.
      {
        source: '/toestemming',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      // Het mosselfeest: het inschrijvingsformulier en het overzicht met de
      // namen en bedragen erachter.
      {
        source: '/mosselfeest/:pad*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      // Het voetbalkamp: formulier en overzicht met namen van kinderen.
      {
        source: '/voetbalkamp/:pad*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      {
        source: '/voetbalkamp',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      // Mijn KWS: achter een aanmelding, met gegevens van minderjarigen.
      {
        source: '/mijn-kws/:pad*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Cache-Control', value: 'private, no-store' },
        ],
      },
      {
        source: '/mijn-kws',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Cache-Control', value: 'private, no-store' },
        ],
      },
    ];
  },
};

export default nextConfig;
