import { db, databaseBeschikbaar } from "@/lib/supabase";
import { RBFA_STANDAARD_ADRESSEN } from "@/lib/rbfa";

/**
 * De wachter op de API van de voetbalbond.
 *
 * De bond laat enkel echte browsers toe, dus onze server kan zelf niet
 * nakijken of de API nog werkt. Dat doen de browsers van de bezoekers (en het
 * tv-scherm in de kantine): lukt geen enkel adres uit de lijst, dan melden ze
 * dat via /api/rbfa. Komen er binnen een uur minstens twee meldingen binnen,
 * dan gaat er een bericht naar ntfy, hoogstens één keer per zes uur. Werkt
 * het daarna weer, dan volgt een herstelbericht.
 *
 * Het adres wijzigen kan zonder nieuwe uitrol: pas de rij rbfa_adressen in de
 * tabel site_instellingen aan (een lijst, het eerste adres gaat voor).
 *
 * ntfy: NTFY_TOKEN (publicatietoken, verplicht), NTFY_URL (standaard
 * https://ntfy.fam-thoelen.be) en NTFY_TOPIC (standaard kws-site).
 */

const VENSTER_MS = 60 * 60e3;
const DREMPEL = 2;
const STIL_MS = 6 * 60 * 60e3;

type Storing = { meldingen: string[]; gemeld: string | null; paginas: string[] };

function geldig(lijst: unknown): string[] {
  if (!Array.isArray(lijst)) return [];
  return lijst.filter((x): x is string => typeof x === "string" && /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[\w\-./]*)?$/i.test(x)).slice(0, 5);
}

async function lees<T>(sleutel: string): Promise<T | null> {
  if (!databaseBeschikbaar()) return null;
  const { data } = await db().from("site_instellingen").select("waarde").eq("sleutel", sleutel).maybeSingle();
  return (data?.waarde as T) ?? null;
}

async function schrijf(sleutel: string, waarde: unknown) {
  await db().from("site_instellingen").upsert({ sleutel, waarde, bijgewerkt: new Date().toISOString() });
}

export async function rbfaAdressen(): Promise<string[]> {
  try {
    const lijst = geldig(await lees<unknown>("rbfa_adressen"));
    return lijst.length ? lijst : RBFA_STANDAARD_ADRESSEN;
  } catch {
    return RBFA_STANDAARD_ADRESSEN;
  }
}

export async function rbfaStoring(): Promise<boolean> {
  try {
    return Boolean((await lees<Storing>("rbfa_storing"))?.gemeld);
  } catch {
    return false;
  }
}

async function ntfy(titel: string, tekst: string, hoog: boolean): Promise<boolean> {
  const token = process.env.NTFY_TOKEN;
  if (!token) {
    console.error(`[rbfa-wachter] geen NTFY_TOKEN, bericht niet verstuurd: ${titel}`);
    return false;
  }
  const basis = (process.env.NTFY_URL || "https://ntfy.fam-thoelen.be").replace(/\/$/, "");
  const topic = process.env.NTFY_TOPIC || "kws-site";
  const r = await fetch(`${basis}/${encodeURIComponent(topic)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Title: titel,
      Tags: hoog ? "warning,soccer" : "white_check_mark,soccer",
      Priority: hoog ? "high" : "default",
    },
    body: tekst,
  });
  return r.ok;
}

/** Een browser kreeg bij geen enkel adres een antwoord. */
export async function meldRbfaFout(pagina: string): Promise<void> {
  const nu = Date.now();
  const s: Storing = (await lees<Storing>("rbfa_storing")) ?? { meldingen: [], gemeld: null, paginas: [] };
  s.meldingen = [...(s.meldingen ?? []).filter((t) => nu - Date.parse(t) < VENSTER_MS), new Date(nu).toISOString()].slice(-20);
  s.paginas = [...new Set([...(s.paginas ?? []), pagina.slice(0, 80)])].slice(-5);
  const stil = s.gemeld && nu - Date.parse(s.gemeld) < STIL_MS;
  if (s.meldingen.length >= DREMPEL && !stil) {
    const adressen = await rbfaAdressen();
    const ok = await ntfy(
      "KWS-site: geen gegevens van de voetbalbond",
      `Uitslagen, kalenders en klassementen laden niet meer (${s.meldingen.length} meldingen het voorbije uur, o.a. ${s.paginas.join(", ")}).\n` +
        `Geprobeerde adressen: ${adressen.join(", ")}.\n` +
        `Zoek op www.rbfa.be (ontwikkelaarstools, tabblad Netwerk) het nieuwe graphql-adres en zet het in site_instellingen, sleutel rbfa_adressen.`,
      true,
    ).catch(() => false);
    if (ok) s.gemeld = new Date(nu).toISOString();
  }
  await schrijf("rbfa_storing", s);
}

/** Een browser kreeg weer antwoord terwijl er een storing gemeld was. */
export async function meldRbfaHersteld(adres: string): Promise<void> {
  const s = await lees<Storing>("rbfa_storing");
  if (!s?.gemeld) return;
  await ntfy("KWS-site: gegevens van de voetbalbond werken weer", `Antwoord ontvangen van ${adres.slice(0, 120)}.`, false).catch(() => false);
  await schrijf("rbfa_storing", { meldingen: [], gemeld: null, paginas: [] } satisfies Storing);
}
