import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { db } from "@/lib/supabase";
import { TOON_DEMO, isDemo } from "@/lib/jeugd/demo";

/**
 * Aanmelden voor de stabiliteitstraining. Een speler komt binnen via Mijn KWS
 * (knop bij zijn kind) of met voornaam en pincode. Zonder eigen pincode is de
 * pincode de verjaardag als DDMM uit het dossier.
 *
 * De sessie is een ondertekend koekje op /stabiliteitstraining met het id van
 * de speler en zijn sessieversie; die verhogen meldt hem overal af.
 */

const KOEKJE = "kws_stab";
export const PAD = "/stabiliteitstraining";
const DUUR_DAGEN = 180;

/** Verhoog als de tekst van het akkoordscherm wezenlijk verandert. */
export const AKKOORD_VERSIE = 2; // 2: badges en klassement met de ploegmaats

export type StabSpeler = {
  id: string;
  voornaam: string;
  achternaam: string;
  geboortedatum: string | null;
  ploegen: string[];
  akkoord: boolean;
  /** Het eerder gegeven akkoord (0 = nog nooit). */
  akkoordVersie: number;
  /** Wil in het klassement van de ploeg staan. */
  klassement: boolean;
  /** De gekozen ploeg, als de speler in meer dan een ploeg staat. */
  keuze: string | null;
};

function geheim(): string {
  const g = process.env.JEUGD_GEHEIM;
  if (!g || g.length < 32) throw new Error("JEUGD_GEHEIM ontbreekt of is te kort.");
  return g;
}
const handtekening = (inhoud: string) => createHmac("sha256", geheim()).update(`stab:${inhoud}`).digest("base64url");
function zelfde(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Naam vergelijkbaar maken: kleine letters, zonder accenten, enkele spaties. */
export const norm = (s: string) =>
  String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/** De verjaardag als pincode (DDMM), of null zonder geboortedatum. */
export function verjaardagPin(geboortedatum: string | null): string | null {
  const m = geboortedatum?.match(/^\d{4}-(\d{2})-(\d{2})/);
  return m ? `${m[2]}${m[1]}` : null;
}

export function pinOpslag(pin: string): string {
  const zout = randomBytes(16);
  return `scrypt$${zout.toString("hex")}$${scryptSync(pin, zout, 32).toString("hex")}`;
}
function pinKlopt(opgeslagen: string, pin: string): boolean {
  const [soort, zout, hash] = opgeslagen.split("$");
  if (soort !== "scrypt" || !zout || !hash) return false;
  return timingSafeEqual(scryptSync(pin, Buffer.from(zout, "hex"), 32), Buffer.from(hash, "hex"));
}

// ---------------------------------------------------------------------------
// Sessie

export async function zetSessie(spelerId: string, versie: number) {
  const tot = Date.now() + DUUR_DAGEN * 864e5;
  const inhoud = `${spelerId}|${versie}|${tot}`;
  (await cookies()).set(KOEKJE, `${Buffer.from(inhoud).toString("base64url")}.${handtekening(inhoud)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: PAD,
    maxAge: DUUR_DAGEN * 86400,
  });
}

export async function wisSessie() {
  (await cookies()).delete({ name: KOEKJE, path: PAD });
}

/** De rij in stab_spelers (aangemaakt als ze er nog niet is). */
type StabRij = { sessie_versie: number; akkoord_versie: number; ploeg_id: string | null; pincode: string | null; klassement: boolean };
async function stabRij(spelerId: string): Promise<StabRij> {
  const { data } = await db().from("stab_spelers").select("sessie_versie, akkoord_versie, ploeg_id, pincode, klassement").eq("speler_id", spelerId).maybeSingle();
  if (data) return data as StabRij;
  await db().from("stab_spelers").upsert({ speler_id: spelerId }, { onConflict: "speler_id", ignoreDuplicates: true });
  return { sessie_versie: 1, akkoord_versie: 0, ploeg_id: null, pincode: null, klassement: true };
}

export async function huidigeSpeler(): Promise<StabSpeler | null> {
  const waarde = (await cookies()).get(KOEKJE)?.value;
  if (!waarde) return null;
  const [b64, sig] = waarde.split(".");
  if (!b64 || !sig) return null;
  const inhoud = Buffer.from(b64, "base64url").toString();
  if (!zelfde(sig, handtekening(inhoud))) return null;
  const [id, versie, tot] = inhoud.split("|");
  if (!id || Number(tot) < Date.now()) return null;
  const [{ data: s }, rij] = await Promise.all([
    db().from("jeugd_spelers").select("id, voornaam, achternaam, geboortedatum, ploegen, actief").eq("id", id).maybeSingle(),
    stabRij(id),
  ]);
  if (!s || !s.actief || rij.sessie_versie !== Number(versie)) return null;
  if (!TOON_DEMO && isDemo(s.id as string)) return null;
  return {
    id: s.id as string,
    voornaam: s.voornaam as string,
    achternaam: (s.achternaam as string) ?? "",
    geboortedatum: (s.geboortedatum as string | null) ?? null,
    ploegen: ((s.ploegen as string[]) ?? []).filter((p) => TOON_DEMO || !isDemo(p)),
    akkoord: rij.akkoord_versie >= AKKOORD_VERSIE,
    akkoordVersie: rij.akkoord_versie,
    klassement: rij.klassement !== false,
    keuze: rij.ploeg_id,
  };
}

// ---------------------------------------------------------------------------
// Timerbewijs: een oefening met een tijd mag pas afgevinkt worden als de timer
// helemaal gelopen heeft. Bij de start krijgt de gsm een ondertekend bewijs
// met het starttijdstip; bij het afvinken moet er genoeg tijd verstreken zijn.

export function timerBewijs(spelerId: string, oefeningId: string, ronde: number): string {
  const inhoud = `t|${spelerId}|${oefeningId}|${ronde}|${Date.now()}`;
  return `${Buffer.from(inhoud).toString("base64url")}.${handtekening(inhoud)}`;
}

/** Klopt het bewijs en liep de timer lang genoeg (1 seconde speling)? */
export function timerKlopt(bewijs: string | undefined, spelerId: string, oefeningId: string, ronde: number, seconden: number): boolean {
  if (!bewijs) return false;
  const [b64, sig] = bewijs.split(".");
  if (!b64 || !sig) return false;
  const inhoud = Buffer.from(b64, "base64url").toString();
  if (!zelfde(sig, handtekening(inhoud))) return false;
  const [soort, s, o, r, start] = inhoud.split("|");
  if (soort !== "t" || s !== spelerId || o !== oefeningId || Number(r) !== ronde) return false;
  const verstreken = Date.now() - Number(start);
  return verstreken >= (seconden - 1) * 1000 && verstreken < 6 * 3600 * 1000;
}

/** Aanmelden met de sessie van een speler (ook vanuit Mijn KWS). */
export async function meldAan(spelerId: string) {
  const rij = await stabRij(spelerId);
  await zetSessie(spelerId, rij.sessie_versie);
}

// ---------------------------------------------------------------------------
// Voornaam + pincode

async function ipAdres(): Promise<string> {
  const h = await headers();
  return (h.get("x-vercel-forwarded-for") || h.get("x-real-ip") || h.get("x-forwarded-for") || "?").split(",")[0].trim();
}

async function geremd(sleutel: string, max: number): Promise<boolean> {
  const { data } = await db().from("stab_pogingen").select("n, tot").eq("sleutel", sleutel).maybeSingle();
  return Boolean(data && new Date(data.tot as string) > new Date() && (data.n as number) >= max);
}
async function telFout(sleutel: string) {
  await db().rpc("stab_poging", { p_sleutel: sleutel });
}

export type Uitkomst = { ok: true; spelerId: string } | { ok: false; fout: string };

export async function controleerPincode(naamIn: string, pinIn: string): Promise<Uitkomst> {
  const naam = norm(naamIn);
  const pin = pinIn.trim();
  if (!naam || !/^\d{4}$/.test(pin)) return { ok: false, fout: "Vul je naam en je pincode van 4 cijfers in." };
  const ip = await ipAdres();
  if ((await geremd(`ip:${ip}`, 20)) || (await geremd(`naam:${naam}`, 6))) {
    return { ok: false, fout: "Te veel foute pogingen. Probeer het binnen een kwartier opnieuw of vraag het aan je trainer." };
  }
  const { data } = await db()
    .from("jeugd_spelers")
    .select("id, voornaam, achternaam, geboortedatum, ploegen")
    .eq("actief", true)
    .range(0, 4999);
  const spelers = ((data ?? []) as { id: string; voornaam: string; achternaam: string | null; geboortedatum: string | null; ploegen: string[] | null }[])
    .filter((s) => (TOON_DEMO || !isDemo(s.id)) && (s.ploegen ?? []).length > 0);
  const volledig = (s: (typeof spelers)[number]) => norm(`${s.voornaam} ${s.achternaam ?? ""}`);
  const kandidaten = spelers.filter((s) => volledig(s) === naam || norm(s.voornaam) === naam);
  const eigen = new Map<string, string | null>();
  if (kandidaten.length) {
    const { data: rijen } = await db().from("stab_spelers").select("speler_id, pincode").in("speler_id", kandidaten.map((k) => k.id));
    for (const r of (rijen ?? []) as { speler_id: string; pincode: string | null }[]) eigen.set(r.speler_id, r.pincode);
  }
  let juist = kandidaten.filter((s) => {
    const p = eigen.get(s.id);
    return p ? pinKlopt(p, pin) : verjaardagPin(s.geboortedatum) === pin;
  });
  if (juist.length > 1) {
    const precies = juist.filter((s) => volledig(s) === naam);
    if (precies.length !== 1) return { ok: false, fout: "Er is nog een speler met die voornaam. Typ je voornaam en achternaam." };
    juist = precies;
  }
  if (juist.length !== 1) {
    await Promise.all([telFout(`ip:${ip}`), telFout(`naam:${naam}`)]);
    const zonderPin = kandidaten.length > 0 && kandidaten.every((s) => !eigen.get(s.id) && !verjaardagPin(s.geboortedatum));
    return { ok: false, fout: zonderPin ? "Voor jou is er nog geen pincode. Vraag ze aan je trainer." : "Naam of pincode klopt niet." };
  }
  return { ok: true, spelerId: juist[0].id };
}
