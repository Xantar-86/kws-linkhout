import { db } from "@/lib/supabase";
import { evaluatiesVanRonde, gesprekVoor, rondes, type Evaluatie, type Ronde } from "./evaluatie";
import type { Ploeg, Speler } from "./gegevens";
import { afsprakenVanRondes, type Afspraak } from "./afspraak";

/**
 * Wie om een gesprek vroeg in de laatste verstuurde evaluatie van zijn ploeg:
 * de trainer (verplicht gemaakt) of de ouders (aangeduid in hun formulier),
 * plus elk gesprek waarvoor de trainer momenten voorstelde, met wat er
 * afgesproken is. Dezelfde lijst voor de coördinator en voor de trainer.
 */

export type GesprekVraag = {
  speler: Pick<Speler, "id" | "voornaam" | "achternaam">;
  ploeg: string;
  ronde: Ronde;
  trainer: boolean;
  ouders: boolean;
  waarover: string | null;
  besproken: string | null;
  /** Gesprek met elke speler in deze ronde. */
  iedereen: boolean;
  afspraak: Pick<Afspraak, "id" | "momenten" | "gekozen" | "gekozen_door" | "antwoord" | "duur"> | null;
};

export type RondeStand = { ploeg: Ploeg; ronde: Ronde; perSpeler: Map<string, Partial<Record<Evaluatie["rol"], Evaluatie>>> };

/** De laatste verstuurde ronde per ploeg, met de evaluaties per speler. */
export async function laatsteRondes(ploegen: Ploeg[]): Promise<RondeStand[]> {
  const verstuurd = (await rondes())
    .filter((r) => r.status === "verstuurd")
    .sort((a, b) => (b.verstuurd ?? b.aangemaakt).localeCompare(a.verstuurd ?? a.aangemaakt));
  const perPloeg = ploegen.flatMap((p) => {
    const r = verstuurd.find((x) => x.ploegen.includes(p.id));
    return r ? [{ ploeg: p, ronde: r }] : [];
  });
  const ids = [...new Set(perPloeg.map((x) => x.ronde.id))];
  const lijsten = new Map(await Promise.all(ids.map(async (id) => [id, await evaluatiesVanRonde(id)] as const)));
  return perPloeg.map(({ ploeg, ronde }) => {
    const m = new Map<string, Partial<Record<Evaluatie["rol"], Evaluatie>>>();
    for (const e of lijsten.get(ronde.id) ?? []) if (e.ploeg_id === ploeg.id) m.set(e.speler_id, { ...m.get(e.speler_id), [e.rol]: e });
    return { ploeg, ronde, perSpeler: m };
  });
}

export async function gevraagdeGesprekken(standen: RondeStand[]): Promise<GesprekVraag[]> {
  const ids = [...new Set(standen.flatMap((s) => [...s.perSpeler.keys()]))];
  const { data } = ids.length
    ? await db().from("jeugd_spelers").select("id, voornaam, achternaam").in("id", ids)
    : { data: [] as { id: string; voornaam: string; achternaam: string }[] };
  const namen = new Map((data ?? []).map((s) => [s.id as string, s as GesprekVraag["speler"]]));
  const afspraken = await afsprakenVanRondes([...new Set(standen.map((s) => s.ronde.id))]);
  const uit: GesprekVraag[] = [];
  const gezien = new Set<string>();
  for (const { ploeg, ronde, perSpeler } of standen) {
    for (const [spelerId, v] of perSpeler) {
      const sleutel = `${ronde.id}|${spelerId}`;
      const speler = namen.get(spelerId);
      if (gezien.has(sleutel) || !speler) continue;
      const modus = gesprekVoor(ronde, spelerId);
      const afspraak = afspraken.get(sleutel) ?? null;
      const g = modus !== "iedereen" && v.ouders?.ingediend ? v.ouders.antwoorden?.gesprek : undefined;
      const trainer = modus === "verplicht";
      if (!trainer && !g?.wil && !afspraak) continue;
      gezien.add(sleutel);
      uit.push({
        speler,
        ploeg: ploeg.kort,
        ronde,
        trainer,
        ouders: Boolean(g?.wil),
        waarover: g?.wil ? g.waarover?.trim() || null : null,
        besproken: v.trainer?.besproken_op ?? null,
        iedereen: modus === "iedereen",
        afspraak,
      });
    }
  }
  // Eerst de afgesproken gesprekken, het vroegste bovenaan; dan de rest per ploeg en naam.
  const wanneer = (g: GesprekVraag) => (g.afspraak && g.afspraak.gekozen !== null && g.afspraak.gekozen >= 0 ? (g.afspraak.momenten[g.afspraak.gekozen]?.op ?? "9999") : "9999");
  return uit.sort(
    (a, b) => wanneer(a).localeCompare(wanneer(b)) || a.ploeg.localeCompare(b.ploeg, "nl") || a.speler.voornaam.localeCompare(b.speler.voornaam, "nl"),
  );
}
