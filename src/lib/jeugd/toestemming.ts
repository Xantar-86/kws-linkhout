import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/supabase";
import { KANALEN, type Inzending, type Keuze } from "@/lib/toestemming/velden";
import { seizoenNaam } from "./spond";
import { magPloeg, type Gebruiker } from "./toegang";
import { TOON_DEMO, isDemo } from "./demo";

/**
 * Toestemming beeldmateriaal in het spelersdossier.
 *
 * Twee bronnen komen in dezelfde tabel (jeugd_toestemmingen):
 *  - online: het formulier op /toestemming. De ingevulde pdf komt mee in de
 *    opslag en de inzending wordt aan de speler gekoppeld via de persoonlijke
 *    link, of anders op naam en geboortedatum;
 *  - papier: een scan of foto van het ondertekende blad, opgeladen vanuit de
 *    fiche. De keuzes neemt wie oplaadt over, meteen of later.
 *
 * De bestanden staan in de private bucket "toestemmingen" en zijn enkel via
 * /spelers/toestemmingen/bestand te openen, na aanmelden.
 *
 * Wat geldt is de laatste toestemming van een speler: een nieuw formulier
 * vervangt het vorige, zo kan een ouder ook iets intrekken.
 */

export const BUCKET = "toestemmingen";
export const MAX_BESTANDEN = 4;
export const MAX_GROOTTE = 25 * 1024 * 1024;
export const TYPES = ["application/pdf", "image/jpeg", "image/png", "image/heic", "image/heif", "image/webp"];

export type Bestand = { pad: string; naam: string; type: string; grootte: number };
export type Keuzes = Record<string, Keuze>;

export type Toestemming = {
  id: string;
  speler_id: string | null;
  seizoen: string;
  bron: "online" | "papier";
  keuzes: Keuzes | null;
  speler_naam: string;
  geboortedatum: string | null;
  ploeg: string | null;
  ondertekend_door: string[];
  email: string | null;
  kenmerk: string | null;
  bestanden: Bestand[];
  ondertekend: string | null;
  aangemaakt: string;
  toegevoegd_door: string | null;
  gekoppeld_door: string | null;
  opmerking: string | null;
};

const VELDEN =
  "id, speler_id, seizoen, bron, keuzes, speler_naam, geboortedatum, ploeg, ondertekend_door, email, kenmerk, bestanden, ondertekend, aangemaakt, toegevoegd_door, gekoppeld_door, opmerking";

function fout(error: { message: string } | null, wat: string) {
  if (error) throw new Error(`${wat}: ${error.message}`);
}

/** Wie mag de vrije, nog niet gekoppelde formulieren zien en koppelen. */
export function magKoppelen(ik: Gebruiker): boolean {
  // Niet gekoppelde formulieren hangen aan geen ploeg, dus enkel wie alles ziet.
  return ik.rol === "bestuur" || ik.beheerder;
}

// ---------------------------------------------------------------------------
// Persoonlijke link: /toestemming?voor=<token>

function geheim(): string {
  const g = process.env.JEUGD_GEHEIM;
  if (!g || g.length < 32) throw new Error("JEUGD_GEHEIM ontbreekt of is te kort.");
  return g;
}

function teken(id: string): string {
  return createHmac("sha256", geheim()).update(`toestemming|${id}`).digest("base64url").slice(0, 22);
}

export function linkToken(spelerId: string): string {
  return `${Buffer.from(spelerId).toString("base64url")}.${teken(spelerId)}`;
}

/** Het speler-id uit een persoonlijke link, of null als de link niet klopt. */
export function spelerUitToken(token: string | null | undefined): string | null {
  if (!token || token.length > 200) return null;
  const [deel, sig] = token.split(".");
  if (!deel || !sig) return null;
  let id: string;
  try {
    id = Buffer.from(deel, "base64url").toString("utf8");
  } catch {
    return null;
  }
  if (!id) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(teken(id));
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}

// ---------------------------------------------------------------------------
// Koppelen op naam

function woorden(naam: string): string {
  return naam
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(" ");
}

/**
 * De speler die bij een ingevulde naam hoort. Naam en voornaam mogen in elke
 * volgorde staan. Klopt ook de geboortedatum, dan volstaat dat; anders moet
 * de naam uniek zijn onder de actieve spelers. Twijfel: niet koppelen.
 */
export async function zoekSpeler(naam: string, geboortedatum?: string | null): Promise<string | null> {
  const doel = woorden(naam);
  if (!doel) return null;
  if (geboortedatum) {
    const { data } = await db().from("jeugd_spelers").select("id, voornaam, achternaam").eq("geboortedatum", geboortedatum);
    const raak = (data ?? []).filter((s) => woorden(`${s.voornaam} ${s.achternaam}`) === doel);
    if (raak.length === 1) return raak[0].id as string;
  }
  const { data } = await db().from("jeugd_spelers").select("id, voornaam, achternaam").eq("actief", true).range(0, 4999);
  const raak = (data ?? []).filter((s) => (TOON_DEMO || !isDemo(s.id as string)) && woorden(`${s.voornaam} ${s.achternaam}`) === doel);
  return raak.length === 1 ? (raak[0].id as string) : null;
}

// ---------------------------------------------------------------------------
// Bewaren

function veilig(naam: string): string {
  return (
    naam
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .slice(-80) || "bestand"
  );
}

export function nieuwPad(spelerId: string | null, naam: string): string {
  const stempel = new Date().toISOString().replace(/[:.]/g, "-");
  return `${seizoenNaam()}/${spelerId ?? "vrij"}/${stempel}-${Math.random().toString(36).slice(2, 8)}-${veilig(naam)}`;
}

/** Een online ingevuld formulier bijhouden. Faalt nooit naar de ouder toe. */
export async function bewaarOnline(opts: {
  inzending: Inzending;
  pdf: Uint8Array;
  bestandsnaam: string;
  kenmerk: string;
  op: Date;
  token?: string | null;
}): Promise<{ ok: boolean; gekoppeld?: boolean; fout?: string }> {
  try {
    const i = opts.inzending;
    const uitLink = spelerUitToken(opts.token);
    let spelerId: string | null = null;
    let door: string | null = null;
    if (uitLink) {
      const { data } = await db().from("jeugd_spelers").select("id").eq("id", uitLink).maybeSingle();
      if (data) {
        spelerId = uitLink;
        door = "persoonlijke link";
      }
    }
    if (!spelerId) {
      spelerId = await zoekSpeler(i.speler, i.geboortedatum);
      if (spelerId) door = "automatisch op naam";
    }
    const pad = nieuwPad(spelerId, opts.bestandsnaam);
    const { error: e1 } = await db().storage.from(BUCKET).upload(pad, opts.pdf, { contentType: "application/pdf", upsert: false });
    if (e1) return { ok: false, fout: e1.message };
    const { error: e2 } = await db()
      .from("jeugd_toestemmingen")
      .insert({
        speler_id: spelerId,
        seizoen: seizoenNaam(opts.op),
        bron: "online",
        keuzes: i.keuzes,
        speler_naam: i.speler.trim(),
        geboortedatum: i.geboortedatum || null,
        ploeg: i.ploeg.trim() || null,
        ondertekend_door: [i.ouder1?.naam, i.ouder2?.naam, i.spelerZelf?.naam].filter((n): n is string => Boolean(n?.trim())).map((n) => n.trim()),
        email: i.email?.trim() || null,
        kenmerk: opts.kenmerk,
        bestanden: [{ pad, naam: opts.bestandsnaam, type: "application/pdf", grootte: opts.pdf.byteLength }],
        ondertekend: opts.op.toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" }),
        gekoppeld_door: door,
        gekoppeld: spelerId ? opts.op.toISOString() : null,
      });
    if (e2) {
      await db().storage.from(BUCKET).remove([pad]);
      return { ok: false, fout: e2.message };
    }
    return { ok: true, gekoppeld: Boolean(spelerId) };
  } catch (e) {
    return { ok: false, fout: e instanceof Error ? e.message : String(e) };
  }
}

// ---------------------------------------------------------------------------
// Lezen

export async function toestemming(id: string): Promise<Toestemming | null> {
  const { data, error } = await db().from("jeugd_toestemmingen").select(VELDEN).eq("id", id).maybeSingle();
  fout(error, "Toestemming");
  return data as Toestemming | null;
}

export async function toestemmingenVanSpeler(spelerId: string): Promise<Toestemming[]> {
  const { data, error } = await db().from("jeugd_toestemmingen").select(VELDEN).eq("speler_id", spelerId).order("aangemaakt", { ascending: false });
  fout(error, "Toestemmingen");
  return (data ?? []) as Toestemming[];
}

/** De geldende (laatste) toestemming per speler. */
export async function laatstePerSpeler(): Promise<Map<string, Toestemming & { aantal: number }>> {
  const { data, error } = await db()
    .from("jeugd_toestemmingen")
    .select(VELDEN)
    .not("speler_id", "is", null)
    .order("aangemaakt", { ascending: false })
    .range(0, 4999);
  fout(error, "Toestemmingen");
  const m = new Map<string, Toestemming & { aantal: number }>();
  for (const t of (data ?? []) as Toestemming[]) {
    if (!TOON_DEMO && isDemo(t.speler_id)) continue;
    const al = m.get(t.speler_id!);
    if (al) al.aantal += 1;
    else m.set(t.speler_id!, { ...t, aantal: 1 });
  }
  return m;
}

export async function nietGekoppeld(): Promise<Toestemming[]> {
  const { data, error } = await db().from("jeugd_toestemmingen").select(VELDEN).is("speler_id", null).order("aangemaakt", { ascending: false });
  fout(error, "Niet gekoppeld");
  return (data ?? []) as Toestemming[];
}

/** Mag deze gebruiker dit formulier (en zijn bestanden) zien? */
export async function magToestemming(ik: Gebruiker, t: Pick<Toestemming, "speler_id">): Promise<boolean> {
  if (!t.speler_id) return magKoppelen(ik);
  if (ik.rol === "bestuur" || ik.beheerder) return true;
  const { data } = await db().from("jeugd_spelers").select("ploegen").eq("id", t.speler_id).maybeSingle();
  return ((data?.ploegen as string[] | undefined) ?? []).some((p) => magPloeg(ik, p));
}

// ---------------------------------------------------------------------------
// Weergave

export type Stand = "ja" | "nee" | "open" | "niet_gevraagd";

/** Per kanaal wat er geldt. "open": keuzes van een scan nog niet overgenomen. */
export function standPerKanaal(t: Pick<Toestemming, "keuzes"> | null | undefined): Record<string, Stand> {
  const uit: Record<string, Stand> = {};
  for (const k of KANALEN) {
    if (!t?.keuzes) uit[k.id] = "open";
    else if (t.keuzes[k.id] === "Ja") uit[k.id] = "ja";
    else if (t.keuzes[k.id] === "Nee") uit[k.id] = "nee";
    else uit[k.id] = "niet_gevraagd";
  }
  return uit;
}

/** Korte koppen voor de tabel, in de volgorde van KANALEN. */
export const KORT: Record<string, { kop: string; titel: string }> = {
  "website-sfeer": { kop: "Site", titel: "Website: sfeerbeelden, wedstrijd- en ploegfoto’s" },
  "website-profielfoto": { kop: "Profiel", titel: "Website: profielfoto op de ploegpagina" },
  "naam-bij-profielfoto": { kop: "Naam", titel: "Naam bij de profielfoto" },
  "facebook-instagram": { kop: "FB/IG", titel: "Facebook en Instagram" },
  clubblad: { kop: "Drukwerk", titel: "Clubblad, affiches, kalender en flyers" },
  kantine: { kop: "Kantine", titel: "Ploegfoto in de kantine of op een spelersbord" },
  pers: { kop: "Pers", titel: "Foto’s voor de lokale pers" },
  ploeggroep: { kop: "Groep", titel: "Besloten ploeggroep (Spond, WhatsApp)" },
  "tv-kantine": { kop: "Tv", titel: "Ploegfoto op het tv-scherm in de kantine" },
};

/** Keuzes uit een formulier lezen (velden k_<kanaal-id> = Ja/Nee). Leeg overal: null. */
export function keuzesUitForm(form: FormData): { keuzes: Keuzes | null; onvolledig: boolean } {
  const keuzes: Keuzes = {};
  for (const k of KANALEN) {
    const v = form.get(`k_${k.id}`);
    if (v === "Ja" || v === "Nee") keuzes[k.id] = v;
  }
  const aantal = Object.keys(keuzes).length;
  return { keuzes: aantal ? keuzes : null, onvolledig: aantal > 0 && aantal < KANALEN.length };
}
