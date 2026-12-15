import type { MetadataRoute } from "next";

/**
 * robots.txt, gemaakt bij de build.
 *
 * Stond er tot nu toe niet: /robots.txt gaf een 404. Zonder dit bestand vindt
 * een zoekmachine wel de weg, maar krijgt ze geen enkele aanwijzing over wat
 * er niet in de index hoort, en vindt ze de sitemap alleen als iemand die met
 * de hand indient.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          // Het CMS en het aanmeldscherm erachter.
          "/admin",
          // De interne schermen voor de matchday-berichten.
          "/matchday/",
          // Een oude proefopstelling die nooit is opgeruimd.
          "/nieuws-test/",
          // Het toestemmingsformulier voor beeldmateriaal van de jeugd.
          "/toestemming",
          // Inschrijven voor het mosselfeest, en het overzicht erachter.
          "/mosselfeest",
          // De stabiliteitstraining, enkel voor wie de link kreeg.
          "/stabiliteitstraining",
          // Het spelersdossier van de jeugd, enkel na aanmelden.
          "/spelers",
          // Het overzicht van alles online, enkel voor de beheerder.
          "/alles-online",
          // Persoonlijke evaluatielinks voor spelers en ouders.
          "/evaluatie/",
          // Persoonlijke links om een trainer te antwoorden.
          "/bericht/",
          // Mijn KWS, de omgeving voor spelers en ouders, enkel na aanmelden.
          "/mijn-kws",
          // Antwoorden van de server, geen pagina's.
          "/api/",
        ],
      },
    ],
    sitemap: "https://www.kwslinkhout.be/sitemap.xml",
    host: "https://www.kwslinkhout.be",
  };
}
