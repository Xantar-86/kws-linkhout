import type { Metadata } from "next";
import ToestemmingClient, { type Vooraf } from "./Client";
import { speler as leesSpeler, ploegen } from "@/lib/jeugd/gegevens";
import { linkToken, spelerUitToken } from "@/lib/jeugd/toestemming";

/**
 * Het toestemmingsformulier voor beeldmateriaal van de jeugd.
 *
 * Dit is geen gewone websitepagina. Ze staat niet in het menu, niet in de
 * sitemap en niet in de zoekresultaten: het adres gaat via de afgevaardigden
 * naar de ouders van één ploeg. Wie het adres niet heeft, hoeft hier ook niet
 * te zijn. Daarom `robots: noindex` hier, een regel in robots.ts en een
 * X-Robots-Tag in next.config.ts, zodat het ook geldt als iemand er toch naar
 * linkt.
 *
 * De omlijsting van de site (menu en voettekst) valt weg, net als bij
 * sponsoring: dit is een formulier om af te werken, geen pagina om van weg te
 * klikken. Zie components/layout/SiteOmlijsting.tsx.
 *
 * Het ingevulde formulier wordt het echte clubdocument uit
 * public/Docs/gdpr/, ingevuld en afgevlakt door /api/toestemming.
 */
export const metadata: Metadata = {
  title: "Toestemming beeldmateriaal jeugd",
  description:
    "Geef per kanaal aan welke foto’s en filmpjes KWS Linkhout van je kind mag gebruiken.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/** Spond-ploeg (U08, U16-U17) naar de naam in de keuzelijst van het formulier (U8 A, U17 B). */
function sitePloeg(kort: string): string {
  if (kort === "U16-U17") return "U17 B";
  if (kort === "U17") return "U17 A";
  return kort.replace(/^U0/, "U");
}

/**
 * Met ?voor=... (de persoonlijke link uit het spelersdossier) staan naam en
 * ploeg al ingevuld, en komt het formulier zeker bij de juiste speler terecht.
 * De geboortedatum vult de ouder zelf in: die staat niet in de link.
 */
async function voorafIngevuld(token: string | undefined): Promise<Vooraf | null> {
  const id = spelerUitToken(token);
  if (!id || !token) return null;
  try {
    const [s, alle] = await Promise.all([leesSpeler(id), ploegen()]);
    if (!s) return null;
    const ploeg = alle.find((p) => s.ploegen.includes(p.id));
    return { speler: `${s.achternaam} ${s.voornaam}`, ploeg: ploeg ? sitePloeg(ploeg.kort) : "", token: linkToken(id) };
  } catch {
    return null;
  }
}

export default async function Pagina({ searchParams }: { searchParams: Promise<{ voor?: string }> }) {
  const { voor } = await searchParams;
  return <ToestemmingClient vooraf={await voorafIngevuld(voor)} />;
}
