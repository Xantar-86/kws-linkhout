import { db } from "@/lib/supabase";
import { gedaanUit, schema, seconden, totaalVan, type Blok } from "./schema";
import { timerKlopt, AKKOORD_VERSIE } from "./sessie";
import { klassementRij, korteNamen, type KlassementRij } from "./beloning";

/** Datum in Brussel als 'YYYY-MM-DD'. */
export function vandaag(offsetDagen = 0): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(new Date(Date.now() + offsetDagen * 864e5));
}

/** De dagen voor een datum, oudste eerst. */
export function dagenTot(eind: string, aantal: number): string[] {
  const e = new Date(`${eind}T12:00:00Z`).getTime();
  return [...Array(aantal)].map((_, i) => new Date(e - (aantal - 1 - i) * 864e5).toISOString().slice(0, 10));
}

function fout(error: { message: string } | null, wat: string) {
  if (error) throw new Error(`${wat}: ${error.message}`);
}

export type Vinkje = { oefening_id: string; ronde: number };
export type Dag = { datum: string; gedaan: number; totaal: number };

async function vinkjesVan(spelerId: string, datum: string): Promise<Vinkje[]> {
  const { data, error } = await db().from("stab_vinkjes").select("oefening_id, ronde").eq("speler_id", spelerId).eq("datum", datum);
  fout(error, "Vinkjes");
  return (data ?? []) as Vinkje[];
}

/** Legt "x van y" van de dag vast. */
export async function bewaarDag(spelerId: string, ploegId: string, datum: string, s?: Blok[]): Promise<Dag> {
  const sch = s ?? (await schema(ploegId));
  const gedaan = gedaanUit(await vinkjesVan(spelerId, datum), sch);
  const totaal = totaalVan(sch);
  const { error } = await db().from("stab_dagen").upsert({ speler_id: spelerId, datum, ploeg_id: ploegId, gedaan, totaal }, { onConflict: "speler_id,datum" });
  fout(error, "Dag");
  return { datum, gedaan, totaal };
}

/** Alles wat de speler vandaag nodig heeft. */
export async function trainingVan(spelerId: string, ploegId: string) {
  const datum = vandaag();
  const [s, vinkjes, { data, error }] = await Promise.all([
    schema(ploegId),
    vinkjesVan(spelerId, datum),
    // Alle dagen: de badges en reeksen rekenen over de hele historiek.
    db().from("stab_dagen").select("datum, gedaan, totaal").eq("speler_id", spelerId).gt("gedaan", 0).order("datum").range(0, 4999),
  ]);
  fout(error, "Dagen");
  const dagen = new Map(((data ?? []) as Dag[]).map((d) => [d.datum, d]));
  dagen.set(datum, { datum, gedaan: gedaanUit(vinkjes, s), totaal: totaalVan(s) });
  return { datum, schema: s, vinkjes, dagen: [...dagen.values()].sort((a, b) => a.datum.localeCompare(b.datum)) };
}

/**
 * Eén vinkje aan of uit; geeft de nieuwe stand van vandaag. Een oefening met
 * een tijd gaat enkel aan met een geldig timerbewijs (zie sessie.ts).
 */
export async function vink(spelerId: string, ploegId: string, oefeningId: string, ronde: number, aan: boolean, bewijs?: string): Promise<Dag | null> {
  const s = await schema(ploegId);
  const blok = s.find((b) => b.oefeningen.some((o) => o.id === oefeningId));
  if (!blok || !Number.isInteger(ronde) || ronde < 1 || ronde > blok.rondes) return null;
  const sec = seconden(blok.oefeningen.find((o) => o.id === oefeningId)!.dosering);
  if (aan && sec && !timerKlopt(bewijs, spelerId, oefeningId, ronde, sec)) return null;
  const datum = vandaag();
  if (aan) {
    const { error } = await db()
      .from("stab_vinkjes")
      .upsert({ speler_id: spelerId, datum, oefening_id: oefeningId, ronde }, { onConflict: "speler_id,datum,oefening_id,ronde", ignoreDuplicates: true });
    fout(error, "Vinkje");
  } else {
    const { error } = await db().from("stab_vinkjes").delete().eq("speler_id", spelerId).eq("datum", datum).eq("oefening_id", oefeningId).eq("ronde", ronde);
    fout(error, "Vinkje");
  }
  await db().from("stab_spelers").update({ laatst: new Date().toISOString() }).eq("speler_id", spelerId);
  return bewaarDag(spelerId, ploegId, datum, s);
}

/**
 * Het klassement van een ploeg. Een speler ziet enkel ploegmaats die het
 * huidige akkoord gaven en in het klassement willen staan (en zichzelf);
 * de trainer ziet iedereen die al eens trainde of akkoord gaf.
 */
export async function klassementPloeg(ploegId: string, opts: { ik?: string; trainer?: boolean } = {}): Promise<KlassementRij[]> {
  const nu = vandaag();
  const { data: sp, error } = await db().from("jeugd_spelers").select("id, voornaam, achternaam").contains("ploegen", [ploegId]).eq("actief", true);
  fout(error, "Spelers");
  const spelers = ((sp ?? []) as { id: string; voornaam: string; achternaam: string | null }[]).map((x) => ({ ...x, achternaam: x.achternaam ?? "" }));
  if (!spelers.length) return [];
  const ids = spelers.map((x) => x.id);
  const [stabR, dagR] = await Promise.all([
    db().from("stab_spelers").select("speler_id, akkoord_versie, klassement").in("speler_id", ids),
    db().from("stab_dagen").select("speler_id, datum, gedaan, totaal").in("speler_id", ids).gt("gedaan", 0).range(0, 49999),
  ]);
  fout(stabR.error, "Spelers");
  fout(dagR.error, "Dagen");
  const stab = new Map(((stabR.data ?? []) as { speler_id: string; akkoord_versie: number; klassement: boolean }[]).map((r) => [r.speler_id, r]));
  const perSpeler = new Map<string, Dag[]>();
  for (const d of (dagR.data ?? []) as (Dag & { speler_id: string })[]) {
    if (!perSpeler.has(d.speler_id)) perSpeler.set(d.speler_id, []);
    perSpeler.get(d.speler_id)!.push(d);
  }
  const namen = korteNamen(spelers);
  const rijen: KlassementRij[] = [];
  for (const x of spelers) {
    const r = stab.get(x.id);
    const ik = x.id === opts.ik;
    const doetMee = (r?.akkoord_versie ?? 0) >= AKKOORD_VERSIE && r?.klassement !== false;
    if (opts.trainer ? !r?.akkoord_versie && !perSpeler.has(x.id) : !doetMee && !ik) continue;
    rijen.push(klassementRij({ id: x.id, naam: namen.get(x.id) ?? x.voornaam, ik, verborgen: !doetMee }, perSpeler.get(x.id) ?? [], nu));
  }
  return rijen;
}

// ---------------------------------------------------------------------------
// Voor de trainer

export type SpelerStand = {
  id: string;
  voornaam: string;
  achternaam: string;
  akkoord: boolean;
  aangemeld: boolean;
  eigenPin: boolean;
  verjaardag: boolean;
  dag: Dag;
  week: Dag[];
  laatste: string | null;
  volledig30: number;
  actief30: number;
};

export async function overzichtPloeg(ploegId: string, datumIn?: string) {
  const nu = vandaag();
  const datum = datumIn && /^\d{4}-\d{2}-\d{2}$/.test(datumIn) && datumIn <= nu ? datumIn : nu;
  const week = dagenTot(datum, 7);
  const sinds30 = vandaag(-29);
  const { data: sp, error } = await db()
    .from("jeugd_spelers")
    .select("id, voornaam, achternaam, geboortedatum")
    .contains("ploegen", [ploegId])
    .eq("actief", true)
    .order("voornaam")
    .order("achternaam");
  fout(error, "Spelers");
  const spelers = (sp ?? []) as { id: string; voornaam: string; achternaam: string | null; geboortedatum: string | null }[];
  const ids = spelers.map((s) => s.id);
  const van = week[0] < sinds30 ? week[0] : sinds30;
  const [s, dagenR, vinkR, stabR, laatsteR] = await Promise.all([
    schema(ploegId),
    ids.length ? db().from("stab_dagen").select("speler_id, datum, gedaan, totaal").in("speler_id", ids).gte("datum", van).range(0, 9999) : Promise.resolve({ data: [], error: null }),
    ids.length ? db().from("stab_vinkjes").select("speler_id, oefening_id, ronde").in("speler_id", ids).eq("datum", nu).range(0, 9999) : Promise.resolve({ data: [], error: null }),
    ids.length ? db().from("stab_spelers").select("speler_id, pincode, akkoord_versie, laatst").in("speler_id", ids) : Promise.resolve({ data: [], error: null }),
    ids.length ? db().from("stab_dagen").select("speler_id, datum").in("speler_id", ids).gt("gedaan", 0).order("datum", { ascending: false }).range(0, 9999) : Promise.resolve({ data: [], error: null }),
  ]);
  fout(dagenR.error, "Dagen");
  fout(vinkR.error, "Vinkjes");
  fout(stabR.error, "Spelers");
  fout(laatsteR.error, "Laatste");
  const totaal = totaalVan(s);
  const dagen = (dagenR.data ?? []) as (Dag & { speler_id: string })[];
  const vinkVandaag = (vinkR.data ?? []) as (Vinkje & { speler_id: string })[];
  const stab = new Map(((stabR.data ?? []) as { speler_id: string; pincode: string | null; akkoord_versie: number; laatst: string | null }[]).map((r) => [r.speler_id, r]));
  const laatste = new Map<string, string>();
  for (const r of (laatsteR.data ?? []) as { speler_id: string; datum: string }[]) if (!laatste.has(r.speler_id)) laatste.set(r.speler_id, r.datum);

  const stand = (id: string, d: string): Dag => {
    // Vandaag altijd live tegen het huidige schema, vroeger zoals vastgelegd.
    if (d === nu) return { datum: d, gedaan: gedaanUit(vinkVandaag.filter((v) => v.speler_id === id), s), totaal };
    const r = dagen.find((x) => x.speler_id === id && x.datum === d);
    return r ? { datum: d, gedaan: r.gedaan, totaal: r.totaal } : { datum: d, gedaan: 0, totaal: 0 };
  };
  const rijen: SpelerStand[] = spelers.map((x) => {
    const mijn = dagen.filter((d) => d.speler_id === x.id && d.datum >= sinds30);
    const r = stab.get(x.id);
    return {
      id: x.id,
      voornaam: x.voornaam,
      achternaam: x.achternaam ?? "",
      akkoord: (r?.akkoord_versie ?? 0) >= 1,
      aangemeld: Boolean(r?.laatst || r?.akkoord_versie),
      eigenPin: Boolean(r?.pincode),
      verjaardag: Boolean(x.geboortedatum),
      dag: stand(x.id, datum),
      week: week.map((d) => stand(x.id, d)),
      laatste: laatste.get(x.id) ?? null,
      volledig30: mijn.filter((d) => d.totaal > 0 && d.gedaan >= d.totaal).length,
      actief30: mijn.filter((d) => d.gedaan > 0).length,
    };
  });
  return { datum, vandaag: nu, week, totaal, schema: s, spelers: rijen };
}

/** De historiek van een speler: laatste 120 dagen met iets gedaan, en vandaag in detail. */
export async function historiekSpeler(spelerId: string, ploegId: string) {
  const nu = vandaag();
  const [s, vinkjes, { data, error }] = await Promise.all([
    schema(ploegId),
    vinkjesVan(spelerId, nu),
    db().from("stab_dagen").select("datum, gedaan, totaal").eq("speler_id", spelerId).gt("gedaan", 0).order("datum", { ascending: false }).limit(120),
  ]);
  fout(error, "Historiek");
  const dagen = (data ?? []) as Dag[];
  const h = dagen.find((d) => d.datum === nu);
  if (h) Object.assign(h, { gedaan: gedaanUit(vinkjes, s), totaal: totaalVan(s) });
  return { vandaag: nu, schema: s, vinkjes, dagen };
}
