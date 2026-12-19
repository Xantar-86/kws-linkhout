import { randomBytes } from "node:crypto";
import { db } from "@/lib/supabase";
import { groepVanPloeg, metNieuweIds, standaardU, uVanPloeg, type Antwoorden, type EigenVraag, type EvalRol, type Groep, type Instellingen, type Profiel } from "./vragen";
import { TOON_DEMO, isDemoRonde } from "./demo";
import { SPELER_VELDEN, metContacten } from "./gegevens";
import { isApart, ouderAdressen } from "./apart";

/** Evaluatierondes en de ingevulde evaluaties per speler. */

export type Ronde = {
  id: string;
  naam: string;
  seizoen: string;
  open_van: string | null;
  open_tot: string;
  ploegen: string[];
  aangemaakt_door: string | null;
  aangemaakt: string;
  status: "concept" | "verstuurd";
  keuze: Partial<Record<EvalRol, string[]>> | null;
  eigen: EigenVraag[];
  verstuurd: string | null;
  /** op_vraag: de ouders kiezen zelf of ze een gesprek willen; iedereen: gesprek met elke speler. */
  gesprek: "op_vraag" | "iedereen";
  /** Spelers waarvoor de trainer een gesprek verplicht maakt. */
  gesprek_spelers: string[];
  /** De keepers van deze ronde: zij krijgen de keepersevaluatie. */
  keeper_spelers: string[];
};

export type GesprekModus = "iedereen" | "kiezen" | "verplicht";

/** Hoe het gesprek voor deze speler loopt: met iedereen, de ouders kiezen, of de trainer wil het. */
export function gesprekVoor(r: Pick<Ronde, "gesprek" | "gesprek_spelers">, spelerId: string): GesprekModus {
  if (r.gesprek === "iedereen") return "iedereen";
  return (r.gesprek_spelers ?? []).includes(spelerId) ? "verplicht" : "kiezen";
}

export function instellingen(r: Pick<Ronde, "eigen">): Instellingen {
  return { eigen: r.eigen ?? [] };
}

export function isKeeper(r: Pick<Ronde, "keeper_spelers">, spelerId: string): boolean {
  return (r.keeper_spelers ?? []).includes(spelerId);
}

/** Wie er geëvalueerd wordt: groep, U van de ploeg en keeper of niet. */
export function profielVan(e: Pick<Evaluatie, "groep" | "u" | "speler_id">, r: Pick<Ronde, "keeper_spelers">): Profiel {
  return { groep: e.groep, u: e.u ?? standaardU(e.groep), keeper: isKeeper(r, e.speler_id) };
}

export type Evaluatie = {
  id: string;
  ronde_id: string;
  speler_id: string;
  /** keeperstrainer: dezelfde vragen als de trainer, ingevuld door de keeperstrainer. */
  rol: EvalRol | "keeperstrainer";
  ploeg_id: string | null;
  /**
   * Enkel bij de vragen voor de ouders als ze apart invullen (gescheiden
   * ouders): het mailadres van de ouder. Leeg = de ouders vullen samen in.
   */
  ouder: string | null;
  groep: Groep;
  /** De U van de ploeg toen de evaluatie aangemaakt werd. */
  u: number | null;
  token: string | null;
  antwoorden: Antwoorden;
  ingevuld_door: string | null;
  ingediend: string | null;
  besproken_op: string | null;
  vrijgegeven: string | null;
  bijgewerkt: string;
  /** De trainer sloot de evaluatie af zonder in te vullen; ingediend blijft dan leeg (geen verslag). */
  niet_ingevuld_reden: string | null;
  niet_ingevuld_op: string | null;
  niet_ingevuld_door: string | null;
};

const RONDE_VELDEN = "id, naam, seizoen, open_van, open_tot, ploegen, aangemaakt_door, aangemaakt, status, keuze, eigen, verstuurd, gesprek, gesprek_spelers, keeper_spelers";
const EVAL_VELDEN =
  "id, ronde_id, speler_id, rol, ploeg_id, ouder, groep, u, token, antwoorden, ingevuld_door, ingediend, besproken_op, vrijgegeven, bijgewerkt, niet_ingevuld_reden, niet_ingevuld_op, niet_ingevuld_door";

/** Een rij uit de database, met oude spelersantwoorden omgezet naar de gedeelde ids. */
function rij(x: unknown): Evaluatie {
  const e = x as Evaluatie;
  return { ...e, antwoorden: metNieuweIds(e.rol, e.antwoorden) };
}

function fout(error: { message: string } | null, wat: string) {
  if (error) throw new Error(`${wat}: ${error.message}`);
}

/** Vandaag in Belgische tijd, als JJJJ-MM-DD. */
export function vandaag(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });
}

/** Verstuurd en de einddatum nog niet voorbij: speler en ouders kunnen invullen. */
export function isOpen(r: Pick<Ronde, "status" | "open_van" | "open_tot">): boolean {
  const d = vandaag();
  return r.status === "verstuurd" && (r.open_van ?? d) <= d && d <= r.open_tot;
}

export async function rondes(): Promise<Ronde[]> {
  const { data, error } = await db().from("jeugd_rondes").select(RONDE_VELDEN).order("aangemaakt", { ascending: false });
  fout(error, "Rondes");
  return ((data ?? []) as Ronde[]).filter((r) => TOON_DEMO || !isDemoRonde(r));
}

export async function ronde(id: string): Promise<Ronde | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db().from("jeugd_rondes").select(RONDE_VELDEN).eq("id", id).maybeSingle();
  fout(error, "Ronde");
  return data as Ronde | null;
}

/**
 * Zorgt dat elke actieve speler van de ronde (of van één ploeg ervan, of één
 * speler) zijn drie evaluaties heeft, met een persoonlijke link voor speler en
 * ouders. Spelers die na het aanmaken in Spond bijkwamen, komen er zo vanzelf bij.
 *
 * Vullen de ouders apart in (zie lib/jeugd/apart), dan krijgt elke ouder een
 * eigen evaluatie. Bestond de gezamenlijke al, dan gaat die naar de ouder die
 * de mail ervoor kreeg (anders de eerste ouder): diens link blijft zo werken.
 */
export async function zorgVoorEvaluaties(r: Ronde, enkelPloeg?: string, enkelSpeler?: string): Promise<void> {
  const ploegIds = enkelPloeg ? r.ploegen.filter((p) => p === enkelPloeg) : r.ploegen;
  if (!ploegIds.length) return;
  let spelersVraag = db().from("jeugd_spelers").select(SPELER_VELDEN).overlaps("ploegen", ploegIds).eq("actief", true);
  if (enkelSpeler) spelersVraag = spelersVraag.eq("id", enkelSpeler);
  const [{ data: spelers, error: e1 }, { data: ploegen, error: e2 }, { data: bestaand, error: e3 }] = await Promise.all([
    spelersVraag.range(0, 4999),
    db().from("jeugd_ploegen").select("id, kort").in("id", ploegIds),
    db().from("jeugd_evaluaties").select("id, speler_id, rol, ouder").eq("ronde_id", r.id).range(0, 9999),
  ]);
  fout(e1 ?? e2 ?? e3, "Evaluaties klaarzetten");
  const kort = new Map((ploegen ?? []).map((p) => [p.id as string, p.kort as string]));
  const rijen = (bestaand ?? []) as { id: string; speler_id: string; rol: string; ouder: string | null }[];
  const heeft = new Set(rijen.map((b) => `${b.speler_id}:${b.rol}`));
  const oudersRijen = new Map<string, typeof rijen>();
  for (const b of rijen) if (b.rol === "ouders") oudersRijen.set(b.speler_id, [...(oudersRijen.get(b.speler_id) ?? []), b]);
  // Wie kreeg al een mail met de vragen voor de ouders? Enkel nodig als er iets over te zetten valt.
  let gekregen: Map<string, Set<string>> | null = null;
  const kregen = async () => {
    if (gekregen) return gekregen;
    const { data } = await db()
      .from("jeugd_mails")
      .select("speler_id, adres, links")
      .eq("ronde_id", r.id)
      .eq("status", "verstuurd")
      .not("adres", "like", "test:%")
      .range(0, 9999);
    gekregen = new Map();
    for (const m of (data ?? []) as { speler_id: string; adres: string; links: string[] | null }[]) {
      if (!m.links?.includes("ouders")) continue;
      gekregen.set(m.speler_id, (gekregen.get(m.speler_id) ?? new Set()).add(m.adres.toLowerCase()));
    }
    return gekregen;
  };

  const nieuw: Record<string, unknown>[] = [];
  for (const s of (spelers ?? []).map(metContacten)) {
    // Speelt iemand in twee ploegen van de ronde, dan telt de jongste (de eerste in volgorde).
    const ploeg = ploegIds.find((p) => s.ploegen.includes(p)) ?? s.ploegen[0];
    const groep = groepVanPloeg(kort.get(ploeg));
    const u = uVanPloeg(kort.get(ploeg));
    const rij = (rol: "trainer" | "speler" | "ouders", ouder: string | null = null) => ({
      ronde_id: r.id,
      speler_id: s.id,
      rol,
      ploeg_id: ploeg,
      ouder,
      groep,
      u,
      token: rol === "trainer" ? null : randomBytes(16).toString("base64url"),
    });
    for (const rol of ["trainer", "speler"] as const) if (!heeft.has(`${s.id}:${rol}`)) nieuw.push(rij(rol));

    const al = oudersRijen.get(s.id) ?? [];
    if (!isApart(s)) {
      if (!al.length) nieuw.push(rij("ouders"));
      continue;
    }
    const adressen = ouderAdressen(s).map((o) => o.adres);
    const met = new Set(al.map((x) => x.ouder).filter((x): x is string => Boolean(x)));
    const samen = al.find((x) => !x.ouder);
    if (samen && !met.size) {
      const mail = (await kregen()).get(s.id);
      const naar = adressen.find((a) => mail?.has(a)) ?? adressen[0];
      const { error } = await db().from("jeugd_evaluaties").update({ ouder: naar }).eq("id", samen.id).is("ouder", null);
      fout(error, "Evaluatie van de ouders toewijzen");
      met.add(naar);
    }
    for (const a of adressen) if (!met.has(a)) nieuw.push(rij("ouders", a));
  }
  for (let i = 0; i < nieuw.length; i += 500) {
    const { error } = await db()
      .from("jeugd_evaluaties")
      .upsert(nieuw.slice(i, i + 500), { onConflict: "ronde_id,speler_id,rol,ouder", ignoreDuplicates: true });
    fout(error, "Evaluaties aanmaken");
  }
}

/** Per speler: de evaluatie per rol, en alle evaluaties van de ouders (meer dan één als ze apart invullen). */
export type PerRol = Partial<Record<Evaluatie["rol"], Evaluatie>> & { alleOuders: Evaluatie[] };

/** Eerst de gezamenlijke evaluatie van de ouders, dan per ouder op adres: overal dezelfde volgorde. */
function volgorde(a: Evaluatie, b: Evaluatie): number {
  return (a.ouder ?? "").localeCompare(b.ouder ?? "");
}

export function groepeer(evals: Evaluatie[]): Map<string, PerRol> {
  const m = new Map<string, PerRol>();
  for (const e of [...evals].sort(volgorde)) {
    const v = m.get(e.speler_id) ?? { alleOuders: [] };
    if (e.rol === "ouders") {
      v.alleOuders.push(e);
      v.ouders ??= e;
    } else v[e.rol] = e;
    m.set(e.speler_id, v);
  }
  return m;
}

/** Samen voor alle ouders: ingediend als iedereen indiende, bezig als iemand begon. */
export function oudersStatus(lijst: Evaluatie[]): Status {
  if (!lijst.length) return "leeg";
  if (lijst.every((e) => e.ingediend)) return "ingediend";
  return lijst.some((e) => e.ingediend || heeftIets(e)) ? "bezig" : "leeg";
}

/** Wil een van de ouders (in een ingediende evaluatie) een gesprek, en waarover? */
export function oudersGesprek(lijst: Evaluatie[]): { ingevuld: boolean; wil: boolean; waarover: string | null } {
  const ingediend = lijst.filter((e) => e.ingediend && e.antwoorden?.gesprek);
  const willen = ingediend.filter((e) => e.antwoorden.gesprek?.wil);
  const waarover = willen.map((e) => e.antwoorden.gesprek?.waarover?.trim()).filter((x): x is string => Boolean(x));
  return { ingevuld: ingediend.length > 0, wil: willen.length > 0, waarover: waarover.length ? waarover.join(" / ") : null };
}

/**
 * De evaluatie van de keeperstrainer voor deze keeper, aangemaakt bij de eerste
 * keer openen. Ploeg, groep en U komen van de evaluatie van de trainer.
 */
export async function keeperstrainerEvaluatie(r: Ronde, spelerId: string): Promise<Evaluatie | null> {
  const al = await evaluatieVanSpeler(r.id, spelerId, "keeperstrainer");
  if (al) return al;
  if (!isKeeper(r, spelerId)) return null;
  let tr = await evaluatieVanSpeler(r.id, spelerId, "trainer");
  if (!tr) {
    await zorgVoorEvaluaties(r);
    tr = await evaluatieVanSpeler(r.id, spelerId, "trainer");
  }
  if (!tr) return null;
  // De nieuwe rij meteen teruggeven: dezelfde leesvraag opnieuw stellen geeft
  // binnen hetzelfde paginaverzoek het onthouden (lege) antwoord terug.
  const { data, error } = await db()
    .from("jeugd_evaluaties")
    .insert({ ronde_id: r.id, speler_id: spelerId, rol: "keeperstrainer", ploeg_id: tr.ploeg_id, groep: tr.groep, u: tr.u, token: null })
    .select(EVAL_VELDEN)
    .maybeSingle();
  if (data) return rij(data);
  // Tegelijk aangemaakt door een ander verzoek: met een andere vraag opnieuw lezen.
  if (error?.code !== "23505") fout(error, "Keepersevaluatie aanmaken");
  const { data: bestaand, error: e2 } = await db()
    .from("jeugd_evaluaties")
    .select(EVAL_VELDEN)
    .eq("speler_id", spelerId)
    .eq("ronde_id", r.id)
    .eq("rol", "keeperstrainer")
    .limit(1);
  fout(e2, "Keepersevaluatie");
  return bestaand?.[0] ? rij(bestaand[0]) : null;
}

export async function evaluatiesVanRonde(rondeId: string, ploegId?: string): Promise<Evaluatie[]> {
  let q = db().from("jeugd_evaluaties").select(EVAL_VELDEN).eq("ronde_id", rondeId);
  if (ploegId) q = q.eq("ploeg_id", ploegId);
  const { data, error } = await q.range(0, 9999);
  fout(error, "Evaluaties");
  return (data ?? []).map(rij);
}

export async function evaluatie(id: string): Promise<Evaluatie | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db().from("jeugd_evaluaties").select(EVAL_VELDEN).eq("id", id).maybeSingle();
  fout(error, "Evaluatie");
  return data ? rij(data) : null;
}

export async function evaluatieVanSpeler(rondeId: string, spelerId: string, rol: Evaluatie["rol"]): Promise<Evaluatie | null> {
  const { data, error } = await db()
    .from("jeugd_evaluaties")
    .select(EVAL_VELDEN)
    .eq("ronde_id", rondeId)
    .eq("speler_id", spelerId)
    .eq("rol", rol)
    // Vullen de ouders apart in, dan zijn er meerdere: eerst de gezamenlijke, dan per adres.
    .order("ouder", { ascending: true, nullsFirst: true })
    .limit(1);
  fout(error, "Evaluatie");
  return data?.[0] ? rij(data[0]) : null;
}

/** Alle evaluaties van de ouders van een speler in een ronde (één, of één per ouder). */
export async function oudersVanSpeler(rondeId: string, spelerId: string): Promise<Evaluatie[]> {
  const { data, error } = await db().from("jeugd_evaluaties").select(EVAL_VELDEN).eq("ronde_id", rondeId).eq("speler_id", spelerId).eq("rol", "ouders");
  fout(error, "Evaluaties ouders");
  return (data ?? []).map(rij).sort(volgorde);
}

export async function evaluatieVanToken(token: string): Promise<Evaluatie | null> {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) return null;
  const { data, error } = await db().from("jeugd_evaluaties").select(EVAL_VELDEN).eq("token", token).maybeSingle();
  fout(error, "Evaluatie");
  return data ? rij(data) : null;
}

/** Alle evaluaties van een speler, met hun ronde, oudste ronde eerst. */
export async function evaluatiesVanSpeler(
  spelerId: string,
): Promise<({ ronde: Ronde } & PerRol)[]> {
  const { data, error } = await db().from("jeugd_evaluaties").select(EVAL_VELDEN).eq("speler_id", spelerId);
  fout(error, "Evaluaties speler");
  const lijst = (data ?? []).map(rij);
  if (!lijst.length) return [];
  const ids = [...new Set(lijst.map((e) => e.ronde_id))];
  const { data: r, error: e2 } = await db().from("jeugd_rondes").select(RONDE_VELDEN).in("id", ids);
  fout(e2, "Rondes speler");
  return ((r ?? []) as Ronde[])
    .sort((a, b) => (a.verstuurd ?? a.aangemaakt).localeCompare(b.verstuurd ?? b.aangemaakt))
    .map((ronde) => ({ ronde, ...(groepeer(lijst.filter((e) => e.ronde_id === ronde.id)).get(spelerId) ?? { alleOuders: [] }) }));
}

/** De werkpunten van de vorige evaluatie door de trainer, om nu op te volgen. */
export async function vorigeWerkpunten(spelerId: string, voor: Ronde): Promise<{ ronde: string; werkpunten: string[] } | null> {
  const alle = await evaluatiesVanSpeler(spelerId);
  const vorige = alle
    .filter((x) => x.ronde.id !== voor.id && (x.ronde.verstuurd ?? x.ronde.aangemaakt) < (voor.verstuurd ?? voor.aangemaakt) && x.trainer?.antwoorden.werkpunten?.length)
    .at(-1);
  return vorige ? { ronde: vorige.ronde.naam, werkpunten: vorige.trainer!.antwoorden.werkpunten! } : null;
}

export function heeftIets(e: Evaluatie | undefined): boolean {
  if (!e) return false;
  const a = e.antwoorden ?? {};
  return Boolean(a.scores && Object.keys(a.scores).length) || Boolean(a.teksten && Object.keys(a.teksten).length);
}

export type Status = "leeg" | "bezig" | "ingediend" | "niet";
export function status(e: Evaluatie | undefined): Status {
  if (!e) return "leeg";
  if (e.ingediend) return "ingediend";
  if (e.niet_ingevuld_op) return "niet";
  return heeftIets(e) ? "bezig" : "leeg";
}
