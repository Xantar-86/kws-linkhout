import { ongeval, type Ongeval } from "./ongeval";
import { huidigAccount, mijnSpeler } from "./toegang";
import { huidigeGebruiker, magSpeler } from "@/lib/jeugd/toegang";
import { leestVertrouwelijk } from "@/lib/jeugd/vertrouwelijk";
import { speler } from "@/lib/jeugd/gegevens";

type Gevonden = { o: Ongeval; s: { voornaam: string; achternaam: string } } | null;

/** Voor de ouders en de speler zelf in Mijn KWS. */
export async function ongevalVoorAccount(id: string): Promise<Gevonden> {
  const ik = await huidigAccount();
  if (!ik?.akkoord) return null;
  const o = await ongeval(id);
  if (!o) return null;
  const m = await mijnSpeler(ik, o.speler_id);
  return m ? { o, s: m.speler } : null;
}

/** Voor het spelersdossier: enkel coördinator en bestuur, niet de trainers. */
export async function ongevalVoorDossier(id: string): Promise<Gevonden> {
  const ik = await huidigeGebruiker();
  if (!ik || !leestVertrouwelijk(ik)) return null;
  const o = await ongeval(id);
  if (!o) return null;
  const s = await speler(o.speler_id);
  return s && magSpeler(ik, s.ploegen) ? { o, s } : null;
}
