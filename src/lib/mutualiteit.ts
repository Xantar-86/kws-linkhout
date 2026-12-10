import fs from "fs";
import path from "path";
import matter from "gray-matter";

export interface MutualiteitDocument {
  naam: string;
  beschrijving: string;
  bestand: string;
}

export interface MutualiteitSectie {
  titel: string;
  volgorde: number;
  /**
   * Het id van een kamp met online inschrijvingen (bv. allerheiligen-2026).
   * Zo'n sectie is afgeschermd: niet op de publieke pagina, en in Mijn KWS
   * enkel voor wie ingeschreven was en betaalde. Leeg = voor iedereen.
   */
  kamp?: string;
  documenten: MutualiteitDocument[];
}

/**
 * Voorlopig staan ook de kampattesten nog op de publieke pagina, tot Mijn KWS
 * door iedereen gebruikt wordt. Op false: een kamp met online inschrijvingen
 * staat dan enkel nog in Mijn KWS (voor wie meedeed) en in het kampoverzicht.
 */
export const KAMPEN_OOK_PUBLIEK = true;

/**
 * Formulieren die via het CMS opgeladen worden, komen in prive/mutualiteit:
 * buiten public/, dus niet rechtstreeks op te vragen. De site geeft ze door
 * na de nodige controle (zie bestandInhoud).
 */
export const PRIVE_MAP = "/prive/mutualiteit/";

export function isPrive(bestand: string): boolean {
  return bestand.startsWith(PRIVE_MAP);
}

/** De inhoud van een privaat formulier, of null als het er niet (meer) is. */
export function bestandInhoud(bestand: string): Buffer | null {
  if (!isPrive(bestand) || bestand.includes("..") || bestand.includes("\\")) return null;
  const basis = path.join(process.cwd(), "prive", "mutualiteit");
  const vol = path.join(process.cwd(), bestand);
  if (!vol.startsWith(basis + path.sep)) return null;
  try {
    return fs.readFileSync(vol);
  } catch {
    return null;
  }
}

/** De sectie waar een bestand in staat, als het echt op de site staat. */
export function sectieVan(secties: MutualiteitSectie[], bestand: string): MutualiteitSectie | undefined {
  return secties.find((s) => s.documenten.some((d) => d.bestand === bestand));
}

export async function getMutualiteitSecties(): Promise<MutualiteitSectie[]> {
  try {
    const dir = path.join(process.cwd(), "content", "mutualiteit-secties");
    if (!fs.existsSync(dir)) return [];

    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md"));

    const secties: MutualiteitSectie[] = files.map((file) => {
      const filePath = path.join(dir, file);
      const { data } = matter(fs.readFileSync(filePath, "utf8"));

      const rawDocs = Array.isArray(data.documenten) ? data.documenten : [];
      const documenten: MutualiteitDocument[] = rawDocs.map(
        (d: { naam?: unknown; beschrijving?: unknown; bestand?: unknown }) => ({
          naam: typeof d.naam === "string" ? d.naam : "",
          beschrijving: typeof d.beschrijving === "string" ? d.beschrijving : "",
          bestand: typeof d.bestand === "string" ? d.bestand : "",
        })
      );

      return {
        titel: typeof data.titel === "string" ? data.titel : "Onbenoemd",
        volgorde: typeof data.volgorde === "number" ? data.volgorde : 0,
        kamp: typeof data.kamp === "string" && data.kamp.trim() ? data.kamp.trim() : undefined,
        documenten: documenten.filter((d) => d.naam && d.bestand),
      };
    });

    return secties.sort((a, b) => a.volgorde - b.volgorde);
  } catch (error) {
    console.error("Fout bij lezen mutualiteit-secties:", error);
    return [];
  }
}
