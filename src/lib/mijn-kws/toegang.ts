import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { SPELER_VELDEN, metContacten, type Speler } from "@/lib/jeugd/gegevens";
import { isDemo } from "@/lib/jeugd/demo";
import { wachtwoordKlopt, wachtwoordOpslag } from "@/lib/jeugd/toegang";
import { doetZelfMee, jongsteU } from "@/lib/jeugd/zelf";

/**
 * De spelersomgeving op /mijn-kws: voor ouders en (vanaf U15) de spelers zelf.
 *
 * Een account is niet meer dan een e-mailadres met een wachtwoord. Wie welke
 * speler ziet, staat nergens vast: bij elke pagina kijken we in de gegevens
 * uit Spond welke spelers dit adres hebben, als ouder of als speler. Haalt de
 * trainer een adres weg in Spond, dan ziet dat account de volgende dag (na de
 * synchronisatie) niets meer.
 *
 *   tot en met U13  enkel de ouders
 *   vanaf U15       de ouders en de speler zelf
 *
 * Een wachtwoord kiezen gaat altijd via een link per mail naar het adres uit
 * Spond. Zo bewijst iemand dat het adres van hem is.
 *
 * De sessie is een ondertekend koekje, enkel geldig op /profiel, met een
 * andere sleutel dan het spelersdossier van de trainers: het ene koekje werkt
 * nooit voor het andere.
 */

export const PRIVACY_VERSIE = "2026-12-11";
const KOEKJE = "kws_profiel";
const PAD = "/mijn-kws";
const DUUR_DAGEN = 90;
const LINK_UREN = 48;
/** Spelers vanaf deze U melden ook zelf aan (zie lib/jeugd/zelf). */
export { ZELF_VANAF_U } from "@/lib/jeugd/zelf";
const MAX_MISLUKT = 5;
const BLOK_MINUTEN = 15;

export type Account = { id: string; email: string; sessie_versie: number; akkoord: boolean };
export type Rol = "ouder" | "speler";
export type MijnSpeler = {
  speler: Speler;
  rol: Rol;
  ploegen: { id: string; kort: string; naam: string; volgorde: number }[];
  /** Doet de speler zelf mee (vanaf U15 en met een eigen adres)? Anders krijgen de ouders ook zijn evaluatie. */
  zelf: boolean;
};

function sleutel(): string {
  const g = process.env.JEUGD_GEHEIM;
  if (!g || g.length < 32) throw new Error("JEUGD_GEHEIM ontbreekt of is te kort.");
  // Een eigen sleutel voor /profiel, afgeleid van het geheim van de jeugd.
  return createHash("sha256").update(`profiel|${g}`).digest("hex");
}

function handtekening(inhoud: string): string {
  return createHmac("sha256", sleutel()).update(inhoud).digest("base64url");
}

function zelfde(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function normaal(email: string): string {
  return email.trim().toLowerCase();
}

export function geldigAdres(email: string): boolean {
  return email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ---------------------------------------------------------------------------
// Sessie

export async function zetSessie(a: { id: string; sessie_versie: number }) {
  const tot = Date.now() + DUUR_DAGEN * 864e5;
  const inhoud = `${a.id}.${a.sessie_versie}.${tot}`;
  (await cookies()).set(KOEKJE, `${inhoud}.${handtekening(inhoud)}`, {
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

export async function huidigAccount(): Promise<Account | null> {
  const waarde = (await cookies()).get(KOEKJE)?.value;
  if (!waarde) return null;
  const delen = waarde.split(".");
  if (delen.length !== 4) return null;
  const [id, versie, tot, sig] = delen;
  if (!zelfde(sig, handtekening(`${id}.${versie}.${tot}`))) return null;
  if (Number(tot) < Date.now()) return null;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [{ data }, { data: akkoord }] = await Promise.all([
    db().from("profiel_accounts").select("id, email, sessie_versie").eq("id", id).maybeSingle(),
    db().from("profiel_akkoorden").select("id").eq("account_id", id).eq("versie", PRIVACY_VERSIE).maybeSingle(),
  ]);
  if (!data || data.sessie_versie !== Number(versie)) return null;
  return { id: data.id as string, email: data.email as string, sessie_versie: data.sessie_versie as number, akkoord: Boolean(akkoord) };
}

/** Voor elke pagina achter de aanmelding: aangemeld en akkoord met de privacyverklaring. */
export async function vereisAccount(): Promise<Account> {
  const a = await huidigAccount();
  if (!a) redirect("/mijn-kws");
  if (!a.akkoord) redirect("/mijn-kws/akkoord");
  return a;
}

// ---------------------------------------------------------------------------
// Welke spelers bij een adres horen

export type PloegInfo = { id: string; kort: string; naam: string; volgorde: number };

async function actievePloegen(): Promise<Map<string, PloegInfo>> {
  const { data, error } = await db().from("jeugd_ploegen").select("id, kort, naam, volgorde").eq("actief", true);
  if (error) throw new Error(`Ploegen: ${error.message}`);
  return new Map(((data ?? []) as PloegInfo[]).filter((p) => !isDemo(p.id)).map((p) => [p.id, p]));
}

/** De adressen van één speler: als ouder altijd, als speler enkel vanaf U15. */
function adressenVan(s: Speler, zijn: PloegInfo[]): { ouder: string[]; speler: string[] } {
  const ouder = s.ouders.map((o) => o.email).filter((e): e is string => Boolean(e)).map(normaal);
  const eigen = [s.email, ...s.contacten.filter((c) => c.wie === "speler").map((c) => c.email)].filter((e): e is string => Boolean(e)).map(normaal);
  return { ouder, speler: doetZelfMee(jongsteU(zijn.map((p) => p.volgorde))) ? eigen : [] };
}

/** Wie zelf speelt eerst, daarna de kinderen van jong naar oud. */
function sorteer(lijst: MijnSpeler[]): MijnSpeler[] {
  return lijst.sort((a, b) => (a.rol === b.rol ? a.ploegen[0].volgorde - b.ploegen[0].volgorde : a.rol === "speler" ? -1 : 1));
}

/** Alle actieve spelers met hun ploegen, gesorteerd van jong naar oud. */
async function actieveSpelers(): Promise<{ speler: Speler; ploegen: PloegInfo[] }[]> {
  const [ploegen, { data, error }] = await Promise.all([
    actievePloegen(),
    db().from("jeugd_spelers").select(SPELER_VELDEN).eq("actief", true).range(0, 4999),
  ]);
  if (error) throw new Error(`Spelers: ${error.message}`);
  const uit: { speler: Speler; ploegen: PloegInfo[] }[] = [];
  for (const rij of data ?? []) {
    const s = metContacten(rij);
    const zijn = s.ploegen.map((p) => ploegen.get(p)).filter((p): p is PloegInfo => Boolean(p)).sort((a, b) => a.volgorde - b.volgorde);
    if (zijn.length) uit.push({ speler: s, ploegen: zijn });
  }
  return uit;
}

/**
 * Alle actieve spelers waarbij dit adres hoort. Als ouder altijd; als speler
 * enkel wanneer de jongste ploeg van de speler U15 of ouder is.
 */
export async function spelersVanAdres(email: string): Promise<MijnSpeler[]> {
  const adres = normaal(email);
  if (!geldigAdres(adres)) return [];
  const uit: MijnSpeler[] = [];
  for (const { speler, ploegen } of await actieveSpelers()) {
    const a = adressenVan(speler, ploegen);
    const zelf = a.speler.some(geldigAdres);
    if (a.ouder.includes(adres)) uit.push({ speler, rol: "ouder", ploegen, zelf });
    else if (a.speler.includes(adres)) uit.push({ speler, rol: "speler", ploegen, zelf });
  }
  return sorteer(uit);
}

/**
 * Voor de beheerpagina: elk adres uit Spond met de spelers die het ziet, met
 * dezelfde regels als spelersVanAdres. Daarnaast alle actieve spelers, ook die
 * zonder adres.
 */
export async function alleAdressen(): Promise<{ adressen: Map<string, MijnSpeler[]>; spelers: { speler: Speler; ploegen: PloegInfo[] }[] }> {
  const uit = new Map<string, MijnSpeler[]>();
  const spelers = await actieveSpelers();
  for (const { speler, ploegen } of spelers) {
    const a = adressenVan(speler, ploegen);
    const ouders = new Set(a.ouder.filter(geldigAdres));
    const rollen: [string, Rol][] = [
      ...[...ouders].map((e): [string, Rol] => [e, "ouder"]),
      ...[...new Set(a.speler.filter(geldigAdres))].filter((e) => !ouders.has(e)).map((e): [string, Rol] => [e, "speler"]),
    ];
    const zelf = a.speler.some(geldigAdres);
    for (const [e, rol] of rollen) {
      const lijst = uit.get(e) ?? [];
      lijst.push({ speler, rol, ploegen, zelf });
      uit.set(e, lijst);
    }
  }
  for (const lijst of uit.values()) sorteer(lijst);
  return { adressen: uit, spelers };
}

/** Eén speler van dit account, of null als het account die speler niet mag zien. */
export async function mijnSpeler(a: Account, spelerId: string): Promise<MijnSpeler | null> {
  return (await spelersVanAdres(a.email)).find((m) => m.speler.id === spelerId) ?? null;
}

// ---------------------------------------------------------------------------
// Aanmelden

export type AanmeldUitkomst = { ok: true; account: { id: string; sessie_versie: number } } | { ok: false; fout: string };

export async function controleerAanmelding(emailIn: string, wachtwoord: string): Promise<AanmeldUitkomst> {
  const email = normaal(emailIn);
  const algemeen = "E-mailadres of wachtwoord klopt niet.";
  const { data } = await db()
    .from("profiel_accounts")
    .select("id, wachtwoord, sessie_versie, mislukt, geblokkeerd_tot")
    .eq("email", email)
    .maybeSingle();
  if (data?.geblokkeerd_tot && new Date(data.geblokkeerd_tot as string) > new Date()) {
    return { ok: false, fout: `Te veel pogingen. Probeer het over ${BLOK_MINUTEN} minuten opnieuw, of kies een nieuw wachtwoord.` };
  }
  // Ook bij een onbekend adres rekenen we door, zodat de tijd niets verraadt.
  const klopt = wachtwoordKlopt(data?.wachtwoord as string | undefined, wachtwoord);
  if (!data || !klopt) {
    if (data) {
      const mislukt = (data.mislukt as number) + 1;
      await db()
        .from("profiel_accounts")
        .update(
          mislukt >= MAX_MISLUKT
            ? { mislukt: 0, geblokkeerd_tot: new Date(Date.now() + BLOK_MINUTEN * 6e4).toISOString() }
            : { mislukt },
        )
        .eq("id", data.id);
    }
    await new Promise((r) => setTimeout(r, 600));
    return { ok: false, fout: algemeen };
  }
  // Wie niet meer in Spond staat, komt er niet meer in, ook met een juist wachtwoord.
  if (!(await spelersVanAdres(email)).length) {
    return { ok: false, fout: "Dit adres staat niet (meer) bij een speler in Spond. Vraag je trainer of afgevaardigde om het na te kijken." };
  }
  await db()
    .from("profiel_accounts")
    .update({ mislukt: 0, geblokkeerd_tot: null, laatst_aangemeld: new Date().toISOString() })
    .eq("id", data.id);
  return { ok: true, account: { id: data.id as string, sessie_versie: data.sessie_versie as number } };
}

// ---------------------------------------------------------------------------
// Links om een wachtwoord te kiezen

function hash(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

/** Hoeveel links dit adres de voorbije 24 uur kreeg. */
export async function linksVandaag(email: string): Promise<number> {
  const { count } = await db()
    .from("profiel_links")
    .select("hash", { count: "exact", head: true })
    .eq("email", normaal(email))
    .gte("aangemaakt", new Date(Date.now() - 864e5).toISOString());
  return count ?? 0;
}

/** Maakt een nieuwe link en geeft de code terug. Enkel de hash wordt bewaard. */
export async function nieuweLink(email: string): Promise<string> {
  const code = randomBytes(24).toString("base64url");
  const { error } = await db()
    .from("profiel_links")
    .insert({ hash: hash(code), email: normaal(email), geldig_tot: new Date(Date.now() + LINK_UREN * 36e5).toISOString() });
  if (error) throw new Error(`Link: ${error.message}`);
  return code;
}

/** Het adres van een geldige, ongebruikte link, of null. */
export async function adresVanLink(code: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(code)) return null;
  const { data } = await db().from("profiel_links").select("email, geldig_tot, gebruikt").eq("hash", hash(code)).maybeSingle();
  if (!data || data.gebruikt || new Date(data.geldig_tot as string) < new Date()) return null;
  return data.email as string;
}

/**
 * Bewaart het nieuwe wachtwoord via een link. Maakt het account aan als het nog
 * niet bestaat. Een nieuw wachtwoord meldt het account overal anders af.
 */
export async function wachtwoordViaLink(code: string, wachtwoord: string): Promise<{ id: string; sessie_versie: number } | null> {
  const email = await adresVanLink(code);
  if (!email) return null;
  // Eerst de link opgebruiken: zo werkt dezelfde link nooit twee keer.
  const { data: gebruikt } = await db()
    .from("profiel_links")
    .update({ gebruikt: new Date().toISOString() })
    .eq("hash", hash(code))
    .is("gebruikt", null)
    .select("hash");
  if (!gebruikt?.length) return null;

  const opslag = wachtwoordOpslag(wachtwoord);
  const nu = new Date().toISOString();
  const { data: bestaand } = await db().from("profiel_accounts").select("id, sessie_versie").eq("email", email).maybeSingle();
  if (bestaand) {
    const versie = (bestaand.sessie_versie as number) + 1;
    const { error } = await db()
      .from("profiel_accounts")
      .update({ wachtwoord: opslag, sessie_versie: versie, mislukt: 0, geblokkeerd_tot: null, laatst_aangemeld: nu })
      .eq("id", bestaand.id);
    if (error) throw new Error(error.message);
    return { id: bestaand.id as string, sessie_versie: versie };
  }
  const { data, error } = await db()
    .from("profiel_accounts")
    .insert({ email, wachtwoord: opslag, laatst_aangemeld: nu })
    .select("id, sessie_versie")
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id as string, sessie_versie: data.sessie_versie as number };
}

/** Akkoord met de huidige privacyverklaring bewaren (één keer per versie). */
export async function bewaarAkkoord(a: { id: string; email: string }): Promise<void> {
  const { error } = await db()
    .from("profiel_akkoorden")
    .upsert({ account_id: a.id, email: a.email, versie: PRIVACY_VERSIE }, { onConflict: "account_id,versie", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}

export async function emailVanAccount(id: string): Promise<string | null> {
  const { data } = await db().from("profiel_accounts").select("email").eq("id", id).maybeSingle();
  return (data?.email as string | undefined) ?? null;
}
