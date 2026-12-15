import { createHash, randomBytes, randomUUID } from "node:crypto";
import { db } from "@/lib/supabase";
import { ploegen as allePloegen, speler as leesSpeler, type Ploeg, type Speler } from "./gegevens";
import { CLUB_ADRES, MAILS_PER_DAG } from "./clubmail";
import { doetZelfMee, jongsteU } from "./zelf";
import { magSpeler, type Gebruiker } from "./toegang";
import { isDemo } from "./demo";
import { meldGebruikers, trainersVan } from "./meldingen";
import { isApart } from "./apart";

/**
 * Berichten tussen de trainers en de ouders (en spelers vanaf U15).
 *
 * Eén gesprek per speler, in jeugd_trainerberichten. Wie de speler in het
 * spelersdossier ziet (trainers van zijn ploeg, de jeugdcoördinator, het
 * bestuur), ziet ook het gesprek. Los daarvan blijft het vertrouwelijke
 * gesprek met de jeugdcoördinator (jeugd_berichten): dat leest de trainer niet.
 *
 * - De trainer schrijft vanuit het dossier en kiest naar wie: de ouders en/of
 *   de speler zelf (enkel vanaf U15, met een eigen adres). Hij ziet eerst hoe
 *   de mail eruitziet; versturen kan enkel vanuit dat voorbeeld.
 * - Elke ontvanger krijgt een eigen mail met een knop "Antwoorden" (eigen
 *   code, 90 dagen geldig): die opent het gesprek op /bericht/<code>, zonder
 *   aanmelden. Wie Mijn KWS heeft, ziet en beantwoordt het daar ook.
 * - De ouders zien altijd het hele gesprek. De speler ziet enkel wat naar hem
 *   gestuurd werd en wat hij zelf schreef.
 * - Vullen de ouders apart in (gescheiden ouders, zie lib/jeugd/apart), dan
 *   ziet elke ouder enkel wat naar hem ging en wat hij zelf schreef, plus wat
 *   tussen trainer en speler gezegd werd. De trainer ziet alles.
 * - Een antwoord geeft een melding aan de trainer die laatst schreef (of aan
 *   de trainers van de ploeg); zonder meldingen op zijn gsm krijgt hij een mail.
 *
 * De mails aan ouders en spelers tellen mee voor het gedeelde daglimiet.
 * Het mailadres van de trainer komt nooit bij de ouders.
 */

export const CODE_DAGEN = 90;
const REACTIES_PER_DAG = 5;
const GELDIG = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ROOD = "#b91c1c";
const INKT = "#120c0d";
const ZAND = "#f4f1ec";
const GRIJS = "#6b7280";
const TEKST = "#334155";

function ontsnap(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function hash(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

function afzender(): string {
  return process.env.EVALUATIE_MAIL_FROM ?? `KWS Linkhout <${CLUB_ADRES}>`;
}

function testAdres(): string | null {
  return process.env.EVALUATIE_MAIL_TEST?.trim() || null;
}

// ---------------------------------------------------------------------------
// Gegevens

export type TrainerBericht = {
  id: string;
  speler_id: string;
  van: "trainer" | "ouders" | "speler";
  tekst: string;
  door: string | null;
  functie: string | null;
  gebruiker_id: string | null;
  naar: string[];
  naar_speler: boolean;
  /** Bij een bericht van thuis: het adres waarvan het kwam (link of Mijn KWS). */
  adres: string | null;
  gelezen: string | null;
  gelezen_door: string | null;
  aangemaakt: string;
};
const VELDEN = "id, speler_id, van, tekst, door, functie, gebruiker_id, naar, naar_speler, adres, gelezen, gelezen_door, aangemaakt";

/** Het hele gesprek over een speler, oudste eerst. */
export async function gesprekVan(spelerId: string): Promise<TrainerBericht[]> {
  const { data, error } = await db().from("jeugd_trainerberichten").select(VELDEN).eq("speler_id", spelerId).order("aangemaakt").range(0, 999);
  if (error) throw new Error(`Berichten: ${error.message}`);
  return (data ?? []) as TrainerBericht[];
}

/**
 * Wat de speler zelf mag zien: wat naar hem ging en wat hij zelf schreef. De
 * ouders zien alles, tenzij ze apart invullen: dan ziet een ouder niets van wat
 * enkel naar of van de andere ouder ging.
 */
export function zichtbaarVoor(rol: "ouders" | "speler", lijst: TrainerBericht[], apartVoor?: string | null): TrainerBericht[] {
  if (rol === "speler") return lijst.filter((b) => b.van === "speler" || (b.van === "trainer" && b.naar_speler));
  if (!apartVoor) return lijst;
  const ik = apartVoor.toLowerCase();
  return lijst.filter((b) =>
    b.van === "trainer" ? b.naar_speler || b.naar.includes(ik) : b.van === "speler" || !b.adres || b.adres === ik,
  );
}

export type GesprekStand = { spelerId: string; laatste: TrainerBericht; ongelezen: number };

/** Per speler het laatste bericht en hoeveel berichten van thuis nog niemand van de trainers las. */
export async function gesprekkenVanSpelers(spelerIds: string[]): Promise<GesprekStand[]> {
  if (!spelerIds.length) return [];
  const { data, error } = await db()
    .from("jeugd_trainerberichten")
    .select(VELDEN)
    .in("speler_id", spelerIds)
    .order("aangemaakt", { ascending: false })
    .range(0, 1999);
  if (error) throw new Error(`Berichten: ${error.message}`);
  const per = new Map<string, GesprekStand>();
  for (const b of (data ?? []) as TrainerBericht[]) {
    const g = per.get(b.speler_id) ?? { spelerId: b.speler_id, laatste: b, ongelezen: 0 };
    if (b.van !== "trainer" && !b.gelezen) g.ongelezen++;
    per.set(b.speler_id, g);
  }
  return [...per.values()].sort((a, b) => b.laatste.aangemaakt.localeCompare(a.laatste.aangemaakt));
}

/** Een trainer van de speler opent het dossier: de berichten van thuis zijn gelezen. Bestuur en coördinator lezen mee zonder dat te veranderen. */
export async function markeerGelezen(ik: Gebruiker, s: Pick<Speler, "id" | "ploegen">): Promise<void> {
  if (ik.rol !== "trainer" || !s.ploegen.some((p) => ik.ploegen.includes(p))) return;
  await db()
    .from("jeugd_trainerberichten")
    .update({ gelezen: new Date().toISOString(), gelezen_door: ik.naam })
    .eq("speler_id", s.id)
    .neq("van", "trainer")
    .is("gelezen", null);
}

// ---------------------------------------------------------------------------
// Naar wie, en met welke functie

export type Ontvanger = { adres: string; naam: string; rol: "ouders" | "speler" };

/** De ouders met een adres, en de speler zelf als hij vanaf U15 speelt en een eigen adres heeft. Een gedeeld adres telt een keer, als ouder. */
export function ontvangersVan(s: Speler, zijn: Pick<Ploeg, "volgorde">[]): Ontvanger[] {
  const uit = new Map<string, Ontvanger>();
  const voeg = (e: string | null | undefined, naam: string, rol: Ontvanger["rol"]) => {
    const adres = e?.trim().toLowerCase();
    if (adres && GELDIG.test(adres) && !uit.has(adres)) uit.set(adres, { adres, naam, rol });
  };
  for (const o of s.ouders) voeg(o.email, o.naam?.trim() || "Ouder", "ouders");
  if (doetZelfMee(jongsteU(zijn.map((p) => p.volgorde)))) {
    const naam = `${s.voornaam} ${s.achternaam}`.trim();
    voeg(s.email, naam, "speler");
    for (const c of s.contacten.filter((x) => x.wie === "speler")) voeg(c.email, naam, "speler");
  }
  return [...uit.values()];
}

/** Hoe de afzender ondertekent: "Trainer U11", "Jeugdcoördinator", ... */
export function functieVan(ik: Pick<Gebruiker, "rol" | "ploegen" | "keeperstrainer">, zijn: Pick<Ploeg, "id" | "kort">[]): string {
  if (ik.rol === "trainer") {
    const mijn = zijn.filter((p) => ik.ploegen.includes(p.id)).map((p) => p.kort);
    if (mijn.length) return `Trainer ${mijn.join(" en ")}`;
    return ik.keeperstrainer ? "Keeperstrainer" : "Trainer";
  }
  return ik.rol === "coordinator" ? "Jeugdcoördinator" : "Bestuur";
}

function klein(functie: string): string {
  return functie.charAt(0).toLowerCase() + functie.slice(1);
}

function voornaamVan(naam: string): string {
  return naam.trim().split(/\s+/)[0] ?? naam;
}

/** "Dag Ann," als er een echte voornaam is; anders gewoon "Dag,". */
function aanhefVoor(o: Ontvanger, s: Pick<Speler, "voornaam">): string {
  if (o.rol === "speler") return s.voornaam;
  const v = voornaamVan(o.naam);
  return /^(ouder|ouders|mama|papa|moeder|vader|mams|paps)$/i.test(v) ? "" : v;
}

// ---------------------------------------------------------------------------
// De mail

export type TrainerMail = { onderwerp: string; html: string; tekst: string };

export function trainerMail(m: {
  naam: string;
  functie: string;
  voornaam: string;
  ploeg: string;
  aan: string;
  tekst: string;
  basis: string;
  link: string;
  naarSpeler: boolean;
}): TrainerMail {
  const wie = voornaamVan(m.naam);
  const onderwerp = m.naarSpeler
    ? `${m.naam} (${klein(m.functie)}) heeft je een bericht gestuurd`
    : `${m.naam} (${klein(m.functie)}) heeft je een bericht gestuurd over ${m.voornaam}`;
  const groet = m.aan ? `Dag ${m.aan},` : "Dag,";
  const alineas = m.tekst.split(/\n\s*\n/).map((a) => a.trim()).filter(Boolean);
  const meelezen = m.naarSpeler
    ? "Je ouders kunnen dit gesprek ook lezen in Mijn KWS."
    : `Heb je Mijn KWS? Daar vind je dit gesprek ook, bij ${m.voornaam}.`;
  const tekst = [
    groet,
    "",
    m.tekst.trim(),
    "",
    "Sportieve groeten,",
    m.naam,
    `${m.functie}, K.W.S. Linkhout`,
    "",
    `Antwoorden kan via deze link. ${wie} krijgt dan meteen een melding:`,
    m.link,
    "",
    meelezen,
    `Antwoorden via je mailprogramma komt niet bij ${wie} aan. Deze link is persoonlijk: stuur deze mail niet door.`,
  ].join("\n");
  const p = (s: string) => `<p style="margin:0 0 12px 0;font-size:15px;line-height:1.65;color:${TEKST};white-space:pre-wrap">${ontsnap(s)}</p>`;
  const html = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${ZAND}" style="width:100%;border-collapse:collapse;background:${ZAND};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td style="padding:20px 10px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse;background:#ffffff;border-radius:14px;overflow:hidden">
  <tr><td bgcolor="${INKT}" style="background:${INKT};padding:18px 24px">
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
      <td style="padding-right:12px;vertical-align:middle"><img src="${m.basis}/images/kwslinkhout-logo.png" width="44" height="44" alt="KWS Linkhout" style="display:block;width:44px;height:44px"></td>
      <td style="vertical-align:middle"><div style="color:#ffffff;font-size:15px;font-weight:700;letter-spacing:0.02em">K.W.S. LINKHOUT</div><div style="color:#c9c2c0;font-size:12px">Jeugdwerking &middot; ${ontsnap(m.ploeg)}</div></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:26px 24px 8px 24px">
    <div style="margin:0 0 6px 0;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:${GRIJS}">${ontsnap(m.functie)}</div>
    <h1 style="margin:0 0 2px 0;font-size:22px;line-height:1.3;color:${ROOD}">${ontsnap(m.naam)} heeft je een bericht gestuurd</h1>
    <p style="margin:0 0 20px 0;font-size:14px;color:${GRIJS}">${m.naarSpeler ? "Een bericht voor jou" : `Over ${ontsnap(m.voornaam)}`}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border-left:4px solid ${ROOD};margin:0 0 18px 0">
      <tr><td style="padding:2px 0 2px 16px">
        ${p(groet)}
        ${alineas.map(p).join("\n        ")}
        <p style="margin:14px 0 0 0;font-size:15px;line-height:1.65;color:${TEKST}">Sportieve groeten,<br><strong style="color:${INKT}">${ontsnap(m.naam)}</strong><br><span style="color:${GRIJS}">${ontsnap(m.functie)}, K.W.S. Linkhout</span></p>
      </td></tr>
    </table>
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:4px 0 8px 0"><tr>
      <td bgcolor="${ROOD}" style="background:${ROOD};border-radius:10px"><a href="${ontsnap(m.link)}" style="display:inline-block;padding:13px 24px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none">Antwoorden &rarr;</a></td>
    </tr></table>
    <p style="margin:0 0 6px 0;font-size:13px;line-height:1.6;color:${GRIJS}">Via de knop zie je het hele gesprek en kun je antwoorden. ${ontsnap(wie)} krijgt dan meteen een melding.</p>
    <p style="margin:0 0 20px 0;font-size:13px;line-height:1.6;color:${GRIJS}">${ontsnap(meelezen)}</p>
  </td></tr>
  <tr><td bgcolor="${ZAND}" style="background:${ZAND};padding:14px 24px">
    <p style="margin:0;font-size:12px;line-height:1.6;color:${GRIJS}">Antwoorden via je mailprogramma komt niet bij ${ontsnap(wie)} aan: gebruik de knop. Deze link is persoonlijk, stuur deze mail niet door.</p>
  </td></tr>
</table>
</td></tr>
</table>`;
  return { onderwerp, html, tekst };
}

// ---------------------------------------------------------------------------
// Voorbeeld en versturen (door de trainer)

type Context = { s: Speler; zijn: Ploeg[]; lijst: Ontvanger[]; functie: string; ploeg: string };

async function context(ik: Gebruiker, spelerId: string): Promise<Context | null> {
  const s = await leesSpeler(spelerId);
  if (!s || !magSpeler(ik, s.ploegen)) return null;
  const zijn = (await allePloegen()).filter((p) => s.ploegen.includes(p.id)).sort((a, b) => a.volgorde - b.volgorde);
  const eigen = zijn.find((p) => ik.ploegen.includes(p.id)) ?? zijn[0];
  return { s, zijn, lijst: ontvangersVan(s, zijn), functie: functieVan(ik, zijn), ploeg: eigen?.kort ?? "jeugd" };
}

/** Naar wie een trainer kan schrijven over deze speler (voor het formulier). */
export async function ontvangersVoor(ik: Gebruiker, spelerId: string): Promise<Ontvanger[]> {
  return (await context(ik, spelerId))?.lijst ?? [];
}

export async function mailsOverVandaag(): Promise<number> {
  const { data } = await db().rpc("profiel_mails_vandaag_samen");
  return Math.max(0, MAILS_PER_DAG - Number(data ?? 0));
}

export type Voorbeeld = { adres: string; naam: string; rol: Ontvanger["rol"]; onderwerp: string; html: string };
export type VoorbeeldUitkomst = { ok: true; mails: Voorbeeld[]; over: number } | { ok: false; bericht: string };

function controleer(c: Context | null, naar: string[], tekst: string): { ok: true; kies: Ontvanger[] } | { ok: false; bericht: string } {
  if (!c) return { ok: false, bericht: "Geen toegang tot deze speler." };
  if (tekst.trim().length < 2) return { ok: false, bericht: "Schrijf eerst je bericht." };
  if (tekst.length > 4000) return { ok: false, bericht: "Je bericht is te lang (meer dan 4000 tekens)." };
  const gekozen = new Set(naar.map((a) => a.trim().toLowerCase()));
  const kies = c.lijst.filter((o) => gekozen.has(o.adres));
  if (!kies.length) return { ok: false, bericht: "Duid aan naar wie het bericht moet." };
  return { ok: true, kies };
}

/** De mails zoals ze zullen vertrekken, per ontvanger; de knop wijst in het voorbeeld nergens naartoe. */
export async function voorbeeld(o: { ik: Gebruiker; spelerId: string; naar: string[]; tekst: string; basis: string }): Promise<VoorbeeldUitkomst> {
  const c = await context(o.ik, o.spelerId);
  const k = controleer(c, o.naar, o.tekst);
  if (!k.ok || !c) return { ok: false, bericht: k.ok ? "Geen toegang tot deze speler." : k.bericht };
  const mails = k.kies.map((n) => {
    const m = trainerMail({
      naam: o.ik.naam,
      functie: c.functie,
      voornaam: c.s.voornaam,
      ploeg: c.ploeg,
      aan: aanhefVoor(n, c.s),
      tekst: o.tekst.trim(),
      basis: o.basis,
      link: "#voorbeeld",
      naarSpeler: n.rol === "speler",
    });
    return { adres: n.adres, naam: n.naam, rol: n.rol, onderwerp: m.onderwerp, html: m.html };
  });
  return { ok: true, mails, over: await mailsOverVandaag() };
}

export type Uitkomst = { ok: boolean; bericht: string; berichtId?: string; naarSpeler?: boolean; naar?: string[]; apart?: boolean };

export async function verstuur(o: { ik: Gebruiker; spelerId: string; naar: string[]; tekst: string; basis: string }): Promise<Uitkomst> {
  const c = await context(o.ik, o.spelerId);
  const k = controleer(c, o.naar, o.tekst);
  if (!k.ok || !c) return { ok: false, bericht: k.ok ? "Geen toegang tot deze speler." : k.bericht };
  const sleutel = process.env.RESEND_API_KEY;
  const test = testAdres();
  // Een demospeler (handleiding) krijgt nooit een echte mail; met een testadres gaat ze daarheen.
  const echt = !isDemo(c.s.id) || Boolean(test);
  if (echt && !sleutel) return { ok: false, bericht: "RESEND_API_KEY ontbreekt: er kan niets verstuurd worden." };
  const tekst = o.tekst.trim();
  const naarSpeler = k.kies.some((n) => n.rol === "speler");

  // Eerst bewaren, zodat de tekst nooit verloren gaat; vertrekt er geen enkele mail, dan halen we het weg.
  const berichtId = randomUUID();
  const { error: fb } = await db().from("jeugd_trainerberichten").insert({
    id: berichtId,
    speler_id: c.s.id,
    van: "trainer",
    tekst,
    door: o.ik.naam,
    functie: c.functie,
    gebruiker_id: o.ik.id,
    naar: k.kies.map((n) => n.adres),
    naar_speler: naarSpeler,
  });
  if (fb) return { ok: false, bericht: `Bewaren mislukt: ${fb.message}` };
  const weg = () => db().from("jeugd_trainerberichten").delete().eq("id", berichtId);

  if (!echt) {
    await afgehandeld(o.ik, c.s.id);
    return {
      ok: true,
      bericht: "Demospeler: het bericht is bewaard, er is geen mail vertrokken.",
      berichtId,
      naarSpeler,
      naar: k.kies.map((n) => n.adres),
      apart: isApart(c.s),
    };
  }

  // Alle mails samen reserveren tegen het daglimiet, of geen enkele.
  const ids: string[] = [];
  for (const n of k.kies) {
    const { data: id, error } = await db().rpc("profiel_mail_reserveer", { p_email: test ? `test:${n.adres}` : n.adres, p_max: MAILS_PER_DAG });
    if (error || !id) {
      if (ids.length) await db().from("profiel_mails").delete().in("id", ids);
      await weg();
      return { ok: false, bericht: error ? `Versturen mislukt: ${error.message}` : `Vandaag zijn de ${MAILS_PER_DAG} mails van de jeugd op. Probeer het morgen opnieuw.` };
    }
    ids.push(id as string);
  }

  const gelukt: string[] = [];
  const mislukt: string[] = [];
  for (const [i, n] of k.kies.entries()) {
    const code = randomBytes(24).toString("base64url");
    const { error: fl } = await db()
      .from("jeugd_trainerlinks")
      .insert({ code_hash: hash(code), bericht_id: berichtId, speler_id: c.s.id, adres: n.adres, naam: n.naam, rol: n.rol });
    const m = trainerMail({
      naam: o.ik.naam,
      functie: c.functie,
      voornaam: c.s.voornaam,
      ploeg: c.ploeg,
      aan: aanhefVoor(n, c.s),
      tekst,
      basis: o.basis,
      link: `${o.basis}/bericht/${code}`,
      naarSpeler: n.rol === "speler",
    });
    try {
      if (fl) throw new Error(`link bewaren: ${fl.message}`);
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${sleutel}`, "Content-Type": "application/json", "Idempotency-Key": `trainer-${berichtId}-${i}` },
        body: JSON.stringify({
          from: afzender(),
          to: test ? [test] : [n.adres],
          reply_to: CLUB_ADRES,
          subject: test ? `[TEST voor ${n.adres}] ${m.onderwerp}` : m.onderwerp,
          html: m.html,
          text: m.tekst,
        }),
      });
      const json = (await r.json().catch(() => null)) as { id?: string; message?: string } | null;
      if (!r.ok || !json?.id) throw new Error(json?.message ?? `Resend antwoordde ${r.status}`);
      await db().from("profiel_mails").update({ status: "verstuurd", resend_id: json.id }).eq("id", ids[i]);
      gelukt.push(n.adres);
    } catch (e) {
      const fout = e instanceof Error ? e.message : String(e);
      await db().from("profiel_mails").update({ status: "fout", fout }).eq("id", ids[i]);
      mislukt.push(n.adres);
    }
  }
  if (!gelukt.length) {
    await weg();
    return { ok: false, bericht: "Er kon geen enkele mail vertrekken. Probeer het later opnieuw." };
  }
  if (mislukt.length) await db().from("jeugd_trainerberichten").update({ naar: gelukt }).eq("id", berichtId);
  await afgehandeld(o.ik, c.s.id);
  const extra = test ? ` (testmodus: naar ${test})` : "";
  return {
    ok: true,
    bericht: mislukt.length
      ? `Verstuurd naar ${gelukt.join(", ")}${extra}. Niet gelukt naar ${mislukt.join(", ")}.`
      : `Verstuurd naar ${gelukt.join(", ")}${extra}.`,
    berichtId,
    naarSpeler,
    naar: gelukt,
    apart: isApart(c.s),
  };
}

/** Wie antwoordt, heeft de berichten van thuis gelezen. */
async function afgehandeld(ik: Gebruiker, spelerId: string): Promise<void> {
  await db()
    .from("jeugd_trainerberichten")
    .update({ gelezen: new Date().toISOString(), gelezen_door: ik.naam })
    .eq("speler_id", spelerId)
    .neq("van", "trainer")
    .is("gelezen", null);
}

// ---------------------------------------------------------------------------
// Antwoorden van thuis: via de knop in de mail of via Mijn KWS

export type Link = { spelerId: string; voornaam: string; ploeg: string; naam: string | null; rol: Ontvanger["rol"]; adres: string; open: boolean };

async function linkVanCode(code: string): Promise<(Link & { s: Speler }) | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(code)) return null;
  const { data } = await db().from("jeugd_trainerlinks").select("speler_id, naam, rol, adres, aangemaakt").eq("code_hash", hash(code)).maybeSingle();
  if (!data) return null;
  const s = await leesSpeler(data.speler_id as string);
  if (!s) return null;
  const zijn = (await allePloegen()).filter((p) => s.ploegen.includes(p.id)).sort((a, b) => a.volgorde - b.volgorde);
  return {
    s,
    spelerId: s.id,
    voornaam: s.voornaam,
    ploeg: zijn[0]?.kort ?? "",
    naam: (data.naam as string | null) ?? null,
    rol: data.rol as Ontvanger["rol"],
    adres: (data.adres as string).toLowerCase(),
    open: Date.now() - Date.parse(data.aangemaakt as string) < CODE_DAGEN * 864e5,
  };
}

export async function gesprekVanCode(code: string): Promise<(Link & { berichten: TrainerBericht[] }) | null> {
  const l = await linkVanCode(code);
  if (!l) return null;
  const { s, ...rest } = l;
  return { ...rest, berichten: zichtbaarVoor(l.rol, await gesprekVan(l.spelerId), isApart(s) ? l.adres : null) };
}

export async function antwoordViaCode(o: { code: string; tekst: string; naam: string | null; basis: string }): Promise<Uitkomst> {
  const l = await linkVanCode(o.code);
  if (!l) return { ok: false, bericht: "Deze link werkt niet (meer)." };
  if (!l.open) return { ok: false, bericht: `Deze link is ouder dan ${CODE_DAGEN} dagen. Gebruik Mijn KWS of mail naar ${CLUB_ADRES}.` };
  return nieuwVanThuis({ s: l.s, van: l.rol, adres: l.adres, tekst: o.tekst, door: o.naam ?? l.naam, basis: o.basis });
}

/** Een bericht van een ouder of de speler (vanaf U15) vanuit Mijn KWS. */
export async function antwoordViaMijnKws(o: { s: Speler; rol: "ouder" | "speler"; adres: string; tekst: string; naam: string | null; basis: string }): Promise<Uitkomst> {
  return nieuwVanThuis({ s: o.s, van: o.rol === "speler" ? "speler" : "ouders", adres: o.adres, tekst: o.tekst, door: o.naam, basis: o.basis });
}

async function nieuwVanThuis(o: { s: Speler; van: "ouders" | "speler"; adres: string; tekst: string; door: string | null; basis: string }): Promise<Uitkomst> {
  const tekst = o.tekst.trim();
  if (tekst.length < 2) return { ok: false, bericht: "Schrijf eerst je bericht." };
  const sinds = new Date(Date.now() - 864e5).toISOString();
  const { count } = await db()
    .from("jeugd_trainerberichten")
    .select("id", { count: "exact", head: true })
    .eq("speler_id", o.s.id)
    .neq("van", "trainer")
    .gte("aangemaakt", sinds);
  if ((count ?? 0) >= REACTIES_PER_DAG) return { ok: false, bericht: "Er kwamen vandaag al meerdere berichten over deze speler binnen. Probeer het morgen opnieuw." };
  const berichtId = randomUUID();
  const { error } = await db()
    .from("jeugd_trainerberichten")
    .insert({
      id: berichtId,
      speler_id: o.s.id,
      van: o.van,
      tekst,
      door: o.door?.slice(0, 120) || null,
      naar_speler: o.van === "speler",
      adres: o.adres.trim().toLowerCase(),
    });
  if (error) return { ok: false, bericht: "Bewaren lukte niet. Probeer het later opnieuw." };
  const wie = await meldAanTrainers({ s: o.s, berichtId, van: o.van, door: o.door, tekst, basis: o.basis });
  return { ok: true, bericht: `Verstuurd. ${wie} krijgt een melding.`, berichtId };
}

/**
 * Melding aan de trainer die laatst schreef (als hij de speler nog ziet), of
 * anders aan de trainers van de ploeg. Wie geen meldingen op de gsm heeft,
 * krijgt een korte mail. Geeft terug wie verwittigd werd, voor de bevestiging.
 */
async function meldAanTrainers(o: { s: Speler; berichtId: string; van: "ouders" | "speler"; door: string | null; tekst: string; basis: string }): Promise<string> {
  try {
    const lijst = await gesprekVan(o.s.id);
    const laatste = [...lijst].reverse().find((b) => b.van === "trainer" && b.gebruiker_id);
    let wie: { id: string; naam: string; email: string }[] = [];
    if (laatste?.gebruiker_id) {
      const { data } = await db().from("jeugd_gebruikers").select("id, naam, email, rol, ploegen, beheerder").eq("id", laatste.gebruiker_id).maybeSingle();
      if (data && magSpeler(data as unknown as Gebruiker, o.s.ploegen)) wie = [data as { id: string; naam: string; email: string }];
    }
    if (!wie.length) wie = await trainersVan(o.s.ploegen);
    if (!wie.length) return "De jeugdcoördinator";
    const afzender = o.van === "speler" ? o.s.voornaam : o.door || `de ouders van ${o.s.voornaam}`;
    const bereikt = await meldGebruikers(
      wie.map((w) => w.id),
      `bericht:${o.berichtId}`,
      { titel: `Bericht van ${afzender}`, tekst: `Over ${o.s.voornaam}. Lees en antwoord in het spelersdossier.`, pad: `/spelers/speler/${o.s.id}#berichten` },
    );
    for (const w of wie) if (!bereikt.get(w.id)) await mailAanTrainer({ aan: w, s: o.s, afzender, tekst: o.tekst, basis: o.basis });
    return wie.length === 1 ? voornaamVan(wie[0].naam) : "De trainer";
  } catch (e) {
    console.error("Melding aan trainer mislukt:", e instanceof Error ? e.message : e);
    return "De trainer";
  }
}

/** Korte mail aan een trainer zonder meldingen op zijn gsm. Telt niet mee voor het daglimiet (gaat naar de club zelf). */
async function mailAanTrainer(o: { aan: { naam: string; email: string }; s: Speler; afzender: string; tekst: string; basis: string }): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const test = testAdres();
  if (!key || !GELDIG.test(o.aan.email)) return;
  if (isDemo(o.s.id) && !test) return;
  const link = `${o.basis}/spelers/speler/${o.s.id}#berichten`;
  const onderwerp = `Bericht van ${o.afzender} over ${o.s.voornaam}`;
  const html = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${ZAND}" style="width:100%;border-collapse:collapse;background:${ZAND};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td style="padding:20px 10px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse;background:#ffffff;border-radius:14px;overflow:hidden">
  <tr><td bgcolor="${INKT}" style="background:${INKT};padding:18px 24px">
    <div style="color:#ffffff;font-size:15px;font-weight:700;letter-spacing:0.02em">K.W.S. LINKHOUT</div><div style="color:#c9c2c0;font-size:12px">Spelersdossier &middot; enkel voor de trainer</div>
  </td></tr>
  <tr><td style="padding:24px 24px 8px 24px">
    <h1 style="margin:0 0 4px 0;font-size:20px;line-height:1.3;color:${ROOD}">Bericht van ${ontsnap(o.afzender)}</h1>
    <p style="margin:0 0 16px 0;font-size:14px;color:${GRIJS}">Over ${ontsnap(o.s.voornaam)} ${ontsnap(o.s.achternaam)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border-left:4px solid ${ROOD};margin:0 0 18px 0">
      <tr><td style="padding:4px 0 4px 14px;font-size:15px;line-height:1.65;color:${INKT};white-space:pre-wrap">${ontsnap(o.tekst)}</td></tr>
    </table>
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 16px 0"><tr>
      <td bgcolor="${ROOD}" style="background:${ROOD};border-radius:10px"><a href="${ontsnap(link)}" style="display:inline-block;padding:12px 20px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none">Antwoord in het spelersdossier &rarr;</a></td>
    </tr></table>
    <p style="margin:0 0 18px 0;font-size:13px;line-height:1.6;color:${GRIJS}">Zet de meldingen aan in het spelersdossier (het belletje bovenaan), dan krijg je dit voortaan op je gsm in plaats van per mail. Deze mail bevat gegevens over een minderjarige: stuur hem niet door.</p>
  </td></tr>
</table>
</td></tr>
</table>`;
  const tekst = `${onderwerp}\n\n${o.tekst}\n\nAntwoord in het spelersdossier: ${link}`;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ from: afzender(), to: [test ?? o.aan.email], subject: test ? `[TEST voor ${o.aan.email}] ${onderwerp}` : onderwerp, html, text: tekst }),
    });
    if (!r.ok) console.error("[trainerbericht] mail aan trainer: Resend", r.status, await r.text());
  } catch (e) {
    console.error("[trainerbericht] mail aan trainer mislukt", e);
  }
}
