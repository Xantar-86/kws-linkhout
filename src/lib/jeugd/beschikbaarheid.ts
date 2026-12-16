import { db } from "@/lib/supabase";
import { gekozenMoment, nuInBelgie, overlapt, voorbij, type Bezet, type Blok, type Moment } from "./afspraak-tekst";
import type { Afspraak } from "./afspraak";
import { TOON_DEMO, isDemo } from "./demo";

/**
 * De agenda van een trainer voor gesprekken met ouders.
 *
 * De trainer geeft blokken op waarin hij tijd heeft (jeugd_beschikbaarheid:
 * datum, van, tot, waar). Bij "Momenten voorstellen" deelt de site die op in
 * stukken van de duur van het gesprek en vinkt er al een paar aan. Een moment
 * dat een gezin kiest, is daarna bezet: het verdwijnt uit de vrije momenten,
 * en wie hetzelfde moment voorgesteld kreeg, kan het niet meer kiezen (wie
 * eerst kiest, heeft het).
 */

export const MAX_BLOKKEN = 60;

export async function blokkenVan(gebruikerId: string): Promise<Blok[]> {
  const { data, error } = await db()
    .from("jeugd_beschikbaarheid")
    .select("id, datum, van, tot, waar")
    .eq("gebruiker_id", gebruikerId)
    .gte("datum", nuInBelgie().slice(0, 10))
    .order("datum")
    .order("van")
    .range(0, 499);
  if (error) throw new Error(`Beschikbaarheid: ${error.message}`);
  return ((data ?? []) as Blok[]).map((b) => ({ ...b, van: b.van.slice(0, 5), tot: b.tot.slice(0, 5) }));
}

const AFSPRAAK_VELDEN = "id, ronde_id, speler_id, ploeg_id, momenten, duur, gekozen, trainer_id";
type AfspraakKort = Pick<Afspraak, "id" | "ronde_id" | "speler_id" | "ploeg_id" | "momenten" | "duur" | "gekozen" | "trainer_id">;

async function afsprakenVanTrainer(gebruikerId: string): Promise<AfspraakKort[]> {
  const { data, error } = await db().from("jeugd_afspraken").select(AFSPRAAK_VELDEN).eq("trainer_id", gebruikerId).range(0, 999);
  if (error) throw new Error(`Afspraken: ${error.message}`);
  // Gesprekken met de verzonnen demospelers tellen enkel lokaal mee (TOON_DEMO=1), live nooit.
  return ((data ?? []) as AfspraakKort[]).filter((a) => TOON_DEMO || !isDemo(a.speler_id));
}

/** De gesprekken van deze trainer die al vaststaan en nog moeten komen, behalve die van één afspraak. */
export async function bezetVan(gebruikerId: string, behalve?: string): Promise<Bezet[]> {
  return (await afsprakenVanTrainer(gebruikerId)).flatMap((a) => {
    const m = a.id !== behalve ? gekozenMoment(a) : null;
    return m && !voorbij(m.op) ? [{ op: m.op, duur: a.duur }] : [];
  });
}

/** Welke van de voorgestelde momenten intussen door een ander gezin gekozen zijn (hun volgnummer). */
export async function bezetteKeuzes(a: Pick<Afspraak, "id" | "trainer_id" | "momenten" | "duur">): Promise<number[]> {
  if (!a.trainer_id) return [];
  const bezet = await bezetVan(a.trainer_id, a.id);
  return a.momenten.flatMap((m, i) => (bezet.some((x) => overlapt({ op: m.op, duur: a.duur }, x)) ? [i] : []));
}

export type AgendaItem = {
  op: string;
  duur: number;
  waar: string;
  soort: "vast" | "voorstel";
  speler: string;
  ploeg: string;
  link: string;
};

export type AgendaDag = { datum: string; blokken: Blok[]; items: AgendaItem[] };

/**
 * De agenda per dag, vanaf vandaag: de blokken van de trainer, de gesprekken
 * die vaststaan en de momenten die nog voorgesteld staan.
 */
export async function agendaVan(gebruikerId: string): Promise<AgendaDag[]> {
  const [blokken, afspraken] = await Promise.all([blokkenVan(gebruikerId), afsprakenVanTrainer(gebruikerId)]);
  const nu = nuInBelgie();
  const vandaag = nu.slice(0, 10);
  const spelerIds = [...new Set(afspraken.map((a) => a.speler_id))];
  const ploegIds = [...new Set(afspraken.map((a) => a.ploeg_id).filter((p): p is string => Boolean(p)))];
  const [{ data: spelers }, { data: ploegen }] = await Promise.all([
    spelerIds.length ? db().from("jeugd_spelers").select("id, voornaam, achternaam").in("id", spelerIds) : Promise.resolve({ data: [] }),
    ploegIds.length ? db().from("jeugd_ploegen").select("id, kort").in("id", ploegIds) : Promise.resolve({ data: [] }),
  ]);
  const naam = new Map(((spelers ?? []) as { id: string; voornaam: string; achternaam: string }[]).map((s) => [s.id, `${s.voornaam} ${s.achternaam}`]));
  const kort = new Map(((ploegen ?? []) as { id: string; kort: string }[]).map((p) => [p.id, p.kort]));

  const items: AgendaItem[] = [];
  for (const a of afspraken) {
    const basis = {
      duur: a.duur,
      speler: naam.get(a.speler_id) ?? "Speler",
      ploeg: (a.ploeg_id && kort.get(a.ploeg_id)) || "",
      link: `/spelers/evaluaties/${a.ronde_id}/speler/${a.speler_id}#gesprek`,
    };
    const vast = gekozenMoment(a);
    if (vast) {
      if (vast.op.slice(0, 10) >= vandaag) items.push({ ...basis, op: vast.op, waar: vast.waar, soort: "vast" });
    } else if (a.gekozen === null) {
      for (const m of a.momenten as Moment[]) if (m.op > nu) items.push({ ...basis, op: m.op, waar: m.waar, soort: "voorstel" });
    }
  }

  const dagen = new Map<string, AgendaDag>();
  const dag = (d: string) => dagen.get(d) ?? dagen.set(d, { datum: d, blokken: [], items: [] }).get(d)!;
  for (const b of blokken) dag(b.datum).blokken.push(b);
  for (const i of items) dag(i.op.slice(0, 10)).items.push(i);
  for (const d of dagen.values()) d.items.sort((a, b) => a.op.localeCompare(b.op) || (a.soort === "vast" ? -1 : 1));
  return [...dagen.values()].sort((a, b) => a.datum.localeCompare(b.datum));
}
