import { haalKlassementInBrowser, haalSeizoenInBrowser, type Klassement, type SeizoenWedstrijd } from "@/lib/rbfa";

/**
 * Het deel van de wedstrijden dat in de browser draait: kalender en klassement
 * ophalen bij de bond en bij twee ploegen van dezelfde leeftijd de juiste
 * kiezen. Geen servercode hier.
 */

export type Kandidaat = { naam: string; slug: string; teamId: string };
export type SpondWedstrijd = { start: string; tegenstander: string | null };
/** Per Spond-ploeg de ploegen van de bond die kunnen passen. */
export type WedstrijdBron = { ploegen: Kandidaat[][]; spond: SpondWedstrijd[] };

export type PloegWedstrijden = {
  ploeg: string;
  slug: string;
  komend: SeizoenWedstrijd[];
  gespeeld: SeizoenWedstrijd[];
  klassement: Klassement | null;
};

const AANTAL = 3;

/** Woorden van een clubnaam die iets zeggen: geen "KFC", "A" of "1". */
function woorden(naam: string): Set<string> {
  return new Set(
    naam
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter((w) => w.length >= 4 && !/^(united|sport|jeugd)$/.test(w)),
  );
}

const dag = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });

/** Hoeveel wedstrijden uit Spond terug te vinden zijn in het seizoen van een ploeg. */
function overeenkomst(seizoen: SeizoenWedstrijd[], spond: SpondWedstrijd[]): number {
  let n = 0;
  for (const s of spond) {
    const w = woorden(s.tegenstander ?? "");
    const raak = seizoen.some((x) => {
      if (dag(x.start) !== dag(s.start)) return false;
      if (w.size === 0) return true;
      const tegen = woorden(x.eigenThuis ? x.uitNaam : x.thuisNaam);
      return [...w].some((woord) => tegen.has(woord));
    });
    if (raak) n++;
  }
  return n;
}

// Eén keer per ploeg ophalen, ook als twee kinderen in dezelfde ploeg spelen.
const seizoenen = new Map<string, Promise<SeizoenWedstrijd[]>>();
const klassementen = new Map<string, Promise<Klassement | null>>();
const seizoenVan = (id: string) => {
  if (!seizoenen.has(id)) seizoenen.set(id, haalSeizoenInBrowser(id).catch(() => []));
  return seizoenen.get(id)!;
};
const klassementVan = (id: string) => {
  if (!klassementen.has(id)) klassementen.set(id, haalKlassementInBrowser(id).catch(() => null));
  return klassementen.get(id)!;
};

/** Kalender en klassement van de ploeg(en) van een speler, opgehaald in de browser. */
export async function haalWedstrijden(bron: WedstrijdBron, metKlassement = true): Promise<PloegWedstrijden[]> {
  const perPloeg = await Promise.all(
    bron.ploegen.map(async (lijst) => {
      const paren = await Promise.all(lijst.map(async (k) => ({ k, seizoen: await seizoenVan(k.teamId) })));
      if (paren.length === 1) return paren;
      const scores = paren.map((p) => overeenkomst(p.seizoen, bron.spond));
      const beste = Math.max(...scores);
      // Geen duidelijke winnaar: beide ploegen tonen, met hun naam erbij.
      const winnaars = paren.filter((_, j) => scores[j] === beste && beste > 0);
      return winnaars.length === 1 ? winnaars : paren;
    }),
  );
  const uniek = [...new Map(perPloeg.flat().map((p) => [p.k.slug, p])).values()];
  const nu = Date.now();
  return Promise.all(
    uniek.map(async ({ k, seizoen }) => ({
      ploeg: k.naam,
      slug: k.slug,
      komend: seizoen.filter((w) => w.toestand !== "gespeeld" && new Date(w.start).getTime() > nu - 3 * 3600e3).slice(0, AANTAL),
      gespeeld: seizoen.filter((w) => w.toestand === "gespeeld").slice(-AANTAL).reverse(),
      klassement: metKlassement ? await klassementVan(k.teamId) : null,
    })),
  );
}
