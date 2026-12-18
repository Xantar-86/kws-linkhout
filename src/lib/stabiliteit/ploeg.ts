import { ploegen, type Ploeg } from "@/lib/jeugd/gegevens";
import type { StabSpeler } from "./sessie";

/**
 * Van welke ploeg doet de speler het schema? Staat hij in meer dan een ploeg,
 * dan telt zijn eigen keuze, anders de jongste ploeg (zoals elders in het
 * dossier).
 */
export async function ploegVan(s: StabSpeler): Promise<{ huidig: Ploeg | null; keuzes: Ploeg[] }> {
  const keuzes = (await ploegen()).filter((p) => s.ploegen.includes(p.id));
  const huidig = keuzes.find((p) => p.id === s.keuze) ?? keuzes[0] ?? null;
  return { huidig, keuzes };
}
