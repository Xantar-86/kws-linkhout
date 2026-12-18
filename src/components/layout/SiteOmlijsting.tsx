"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { PaginaOvergang } from "@/components/beweging/PaginaOvergang";

/**
 * De vaste omlijsting van de site: de navigatiebalk boven en de voettekst
 * onder de inhoud.
 *
 * Een enkele pagina is geen gewone websitepagina maar een toepassing op zich,
 * met een eigen kop, eigen tabbladen en een eigen voettekst. Daar zou de
 * omlijsting van de site er alleen maar bovenop staan, dus die laten we weg.
 * Zo'n pagina zorgt zelf voor zijn `main`.
 *
 * We kijken naar de route die echt getoond wordt, niet naar het adres in de
 * browser. Op sponsoring.kwslinkhout.be is het adres gewoon "/" (een rewrite
 * in next.config.ts), maar de route is wel die van /sponsoring.
 */
const ZONDER_OMLIJSTING = [
  "kws-cup-2026",
  // Staat ook als losse site op sponsoring.kwslinkhout.be.
  "sponsoring",
  // Het toestemmingsformulier voor beeldmateriaal. Staat niet in het menu en
  // gaat via de afgevaardigden naar de ouders; een formulier om af te werken,
  // geen pagina om van weg te klikken.
  "toestemming",
  // Inschrijven voor het mosselfeest, en het overzicht met de totalen.
  "mosselfeest",
  // Inschrijven voor het voetbalkamp, en het overzicht voor de organisatoren.
  "voetbalkamp",
  // Het scherm voor de tv in de kantine: vult het hele scherm zelf.
  "uitslagen-sponsoring",
  // Het spelersdossier van de jeugd: achter een login, met een eigen kop.
  "spelers",
  // Alles online: enkel voor de beheerder, met een eigen kop.
  "alles-online",
  // De evaluatie via een persoonlijke link: eigen kop, geen menu.
  "evaluatie",
  // Antwoorden op een bericht van de trainer via een persoonlijke link: eigen kop, geen menu.
  "bericht",
  // Mijn KWS, de omgeving voor spelers en ouders: eigen kop, werkt ook als app.
  "mijn-kws",
  // De stabiliteitstraining voor de spelers: eigen kop, werkt als app op de gsm.
  "stabiliteitstraining",
];

export function SiteOmlijsting({ children }: { children: React.ReactNode }) {
  const segment = useSelectedLayoutSegment();
  const kaal = segment !== null && ZONDER_OMLIJSTING.includes(segment);

  if (kaal) return <>{children}</>;

  return (
    <>
      <Header />
      <main className="grow">
        <PaginaOvergang>{children}</PaginaOvergang>
      </main>
      <Footer />
    </>
  );
}
