import { createHash, randomBytes, randomUUID } from "node:crypto";
import { db } from "@/lib/supabase";
import { speler as leesSpeler } from "./gegevens";
import { CLUB_ADRES, MAILS_PER_DAG } from "./clubmail";
import { coordinatorOntvangers, vertrouwelijkeTekst } from "./vertrouwelijk";
import type { Gebruiker } from "./toegang";
import type { Antwoorden } from "./vragen";

/**
 * Het gesprek over een vertrouwelijke opmerking van de ouders.
 *
 * De coördinator antwoordt vanaf de coördinatorpagina. De mail vertrekt
 * vanuit KWS Linkhout, is ondertekend met de naam van wie antwoordt en heeft
 * een knop "Reageer". Via die knop zien de ouders het hele gesprek op de site
 * en kunnen ze reageren; hun reactie staat dan bij de opmerking, de opmerking
 * gaat weer open en de coördinatoren en het bestuur krijgen een melding.
 *
 * Alles staat in jeugd_berichten. De antwoorden van de club staan daarnaast
 * in jeugd_mails, zodat ze meetellen voor het daglimiet van de jeugdmails.
 */

const GELDIG = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Zo lang werkt de knop "Reageer" na een antwoord van de club. */
export const CODE_DAGEN = 90;
/** Zo veel reacties per evaluatie per dag, tegen misbruik van een link. */
const REACTIES_PER_DAG = 5;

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
// Berichten

export type Bericht = {
  id: string;
  /** Bij een opmerking uit een evaluatie; anders hangt het gesprek aan de speler (Mijn KWS). */
  evaluatie_id: string | null;
  speler_id: string | null;
  van: "club" | "ouders";
  tekst: string;
  door: string | null;
  naar: string[];
  /** Bij een bericht van thuis vanuit Mijn KWS: het adres van wie het schreef. */
  adres: string | null;
  aangemaakt: string;
  afgehandeld: string | null;
  afgehandeld_door: string | null;
};
const VELDEN = "id, evaluatie_id, speler_id, van, tekst, door, naar, adres, aangemaakt, afgehandeld, afgehandeld_door";

/** Alle berichten per evaluatie, oudste eerst. */
export async function berichtenVoor(evaluatieIds: string[]): Promise<Map<string, Bericht[]>> {
  const uit = new Map<string, Bericht[]>();
  if (!evaluatieIds.length) return uit;
  const { data, error } = await db().from("jeugd_berichten").select(VELDEN).in("evaluatie_id", evaluatieIds).order("aangemaakt").range(0, 4999);
  if (error) throw new Error(`Berichten: ${error.message}`);
  for (const b of (data ?? []) as Bericht[]) uit.set(b.evaluatie_id!, [...(uit.get(b.evaluatie_id!) ?? []), b]);
  return uit;
}

/** De gesprekken die ouders in Mijn KWS begonnen, per speler, oudste bericht eerst. */
export async function berichtenVanSpelers(spelerIds: string[] | "alle"): Promise<Map<string, Bericht[]>> {
  const uit = new Map<string, Bericht[]>();
  if (spelerIds !== "alle" && !spelerIds.length) return uit;
  let q = db().from("jeugd_berichten").select(VELDEN).not("speler_id", "is", null);
  if (spelerIds !== "alle") q = q.in("speler_id", spelerIds);
  const { data, error } = await q.order("aangemaakt").range(0, 4999);
  if (error) throw new Error(`Berichten: ${error.message}`);
  for (const b of (data ?? []) as Bericht[]) uit.set(b.speler_id!, [...(uit.get(b.speler_id!) ?? []), b]);
  return uit;
}

/** Staat een gesprek uit Mijn KWS open: het laatste bericht van de ouders is nog niet afgehandeld. */
export function gesprekOpen(berichten: Bericht[]): boolean {
  const laatste = [...berichten].reverse().find((b) => b.van === "ouders");
  return Boolean(laatste && !laatste.afgehandeld);
}

// ---------------------------------------------------------------------------
// Ontvangers

export type Ontvanger = { adres: string; naam: string; kreegLink: boolean };

/**
 * Naar wie het antwoord kan: de ouders van de speler (en de speler zelf als
 * hij een eigen adres heeft). Wie de link van de ouders kreeg, staat eerst.
 * Vulde een ouder apart in (gescheiden ouders), dan enkel die ouder: het
 * antwoord op zijn opmerking gaat niet naar de andere.
 */
export async function ontvangers(e: { ronde_id: string | null; speler_id: string; ouder?: string | null }): Promise<Ontvanger[]> {
  const [s, { data }] = await Promise.all([
    leesSpeler(e.speler_id),
    e.ronde_id
      ? db()
          .from("jeugd_mails")
          .select("adres, links, status")
          .eq("ronde_id", e.ronde_id)
          .eq("speler_id", e.speler_id)
          .eq("status", "verstuurd")
          .range(0, 99)
      : Promise.resolve({ data: [] }),
  ]);
  const kreeg = new Set(
    ((data ?? []) as { adres: string; links: string[] }[]).filter((m) => m.links?.includes("ouders") && !m.adres.startsWith("test:")).map((m) => m.adres.toLowerCase()),
  );
  const uit = new Map<string, Ontvanger>();
  const voeg = (a: string | null | undefined, naam: string) => {
    const adres = a?.trim().toLowerCase();
    if (adres && GELDIG.test(adres) && !uit.has(adres)) uit.set(adres, { adres, naam, kreegLink: kreeg.has(adres) });
  };
  for (const a of kreeg) voeg(a, s?.ouders.find((o) => o.email?.trim().toLowerCase() === a)?.naam || "ouder");
  for (const o of s?.ouders ?? []) voeg(o.email, o.naam || "ouder");
  if (s?.email) voeg(s.email, `${s.voornaam} zelf`);
  if (e.ouder) return [...uit.values()].filter((o) => o.adres === e.ouder);
  return [...uit.values()];
}

export function functieVan(ik: Pick<Gebruiker, "rol">): string {
  return ik.rol === "coordinator" ? "Jeugdcoördinator K.W.S. Linkhout" : "K.W.S. Linkhout";
}

// ---------------------------------------------------------------------------
// De mail naar de ouders

export function antwoordMail(m: {
  voornaam: string;
  ploeg: string;
  ronde: string;
  aan: string;
  tekst: string;
  opmerking: string;
  naam: string;
  functie: string;
  basis: string;
  link: string;
  /** Gesprek uit Mijn KWS in plaats van een opmerking bij een evaluatie. */
  mijnKws?: boolean;
}) {
  const mk = Boolean(m.mijnKws);
  const onderwerp = mk ? `Antwoord van KWS Linkhout over ${m.voornaam}` : `Antwoord op je opmerking over ${m.voornaam}`;
  const kopRegel = mk ? "Mijn KWS" : "Spelersevaluatie";
  const titel = mk ? "Antwoord op je bericht" : "Antwoord op je opmerking";
  const knop = mk ? "Bekijk in Mijn KWS" : "Reageer";
  const uitleg = mk
    ? "Via de knop zie je het hele gesprek in Mijn KWS en kun je reageren. Nog geen account? Kies daar &quot;Eerste keer?&quot; met dit e-mailadres."
    : "Via de knop zie je het hele gesprek en zien ook de andere jeugdco&ouml;rdinatoren je reactie.";
  const citaatKop = mk ? "Je schreef" : "Je schreef bij de evaluatie";
  const groet = m.aan ? `Dag ${m.aan},` : "Dag,";
  const alineas = m.tekst.split(/\n\s*\n/).map((a) => a.trim()).filter(Boolean);
  const tekst = [
    groet,
    "",
    m.tekst.trim(),
    "",
    "Vriendelijke groeten,",
    m.naam,
    m.functie,
    "",
    mk ? "Het hele gesprek staat in Mijn KWS, waar je ook kunt reageren:" : "Reageren kan via deze link. Dan zien ook de andere jeugdcoördinatoren je reactie:",
    m.link,
    "",
    mk ? "Je schreef:" : `Je schreef bij de evaluatie (${m.ronde}):`,
    ...m.opmerking.split("\n").map((r) => `> ${r}`),
  ].join("\n");
  const p = (s: string) => `<p style="margin:0 0 12px 0;font-size:15px;line-height:1.65;color:${TEKST};white-space:pre-wrap">${ontsnap(s)}</p>`;
  const html = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${ZAND}" style="width:100%;border-collapse:collapse;background:${ZAND};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td style="padding:20px 10px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse;background:#ffffff;border-radius:14px;overflow:hidden">
  <tr><td bgcolor="${INKT}" style="background:${INKT};padding:18px 24px">
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
      <td style="padding-right:12px;vertical-align:middle"><img src="${m.basis}/images/kwslinkhout-logo.png" width="44" height="44" alt="KWS Linkhout" style="display:block;width:44px;height:44px"></td>
      <td style="vertical-align:middle"><div style="color:#ffffff;font-size:15px;font-weight:700;letter-spacing:0.02em">K.W.S. LINKHOUT</div><div style="color:#c9c2c0;font-size:12px">${kopRegel} &middot; ${ontsnap(m.ploeg)}</div></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:26px 24px 8px 24px">
    <h1 style="margin:0 0 2px 0;font-size:22px;line-height:1.3;color:${ROOD}">${titel}</h1>
    <p style="margin:0 0 18px 0;font-size:14px;color:${GRIJS}">${ontsnap(m.voornaam)}${m.ronde ? ` &middot; ${ontsnap(m.ronde)}` : ""}</p>
    ${p(groet)}
    ${alineas.map(p).join("\n    ")}
    <p style="margin:18px 0 18px 0;font-size:15px;line-height:1.65;color:${TEKST}">Vriendelijke groeten,<br><strong style="color:${INKT}">${ontsnap(m.naam)}</strong><br><span style="color:${GRIJS}">${ontsnap(m.functie)}</span></p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 6px 0"><tr>
      <td bgcolor="${ROOD}" style="background:${ROOD};border-radius:10px"><a href="${ontsnap(m.link)}" style="display:inline-block;padding:13px 22px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none">${knop} &rarr;</a></td>
    </tr></table>
    <p style="margin:0 0 18px 0;font-size:13px;line-height:1.6;color:${GRIJS}">${uitleg}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${ZAND}" style="width:100%;border-collapse:collapse;background:${ZAND};border-radius:12px;margin:0 0 18px 0">
      <tr><td style="padding:14px 16px">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:${GRIJS};margin-bottom:6px">${citaatKop}</div>
        <div style="font-size:14px;line-height:1.6;color:${TEKST};white-space:pre-wrap">${ontsnap(m.opmerking)}</div>
      </td></tr>
    </table>
  </td></tr>
</table>
</td></tr>
</table>`;
  return { onderwerp, html, tekst };
}

export type AntwoordResultaat = { ok: boolean; bericht: string };

/** Een voornaam in de aanhef enkel als er maar één ontvanger is met een echte voornaam. */
function aanhef(naar: Ontvanger[], voornaam: string): string {
  const een = naar.length === 1 ? naar[0] : null;
  if (een?.naam.endsWith(" zelf")) return voornaam;
  if (!een) return "";
  const v = een.naam.trim().split(/\s+/)[0] ?? "";
  return /^(ouder|mama|papa|moeder|vader|mams|paps)$/i.test(v) ? "" : v;
}

/** Een mail zoals ze zal vertrekken, om eerst te bekijken. */
export type MailVoorbeeld = { aan: string; onderwerp: string; html: string };

function aanLijn(naar: Ontvanger[]): string {
  return naar.map((n) => `${n.naam} (${n.adres})`).join(", ");
}

/** Het antwoord op een vertrouwelijke opmerking, zoals het zal vertrekken; de knop wijst nergens naartoe. */
export async function antwoordVoorbeeld(o: {
  ik: Gebruiker;
  evaluatie: { speler_id: string; ploeg_id: string | null };
  naar: Ontvanger[];
  tekst: string;
  opmerking: string;
  ronde: string;
  basis: string;
}): Promise<MailVoorbeeld> {
  const [s, { data: p }] = await Promise.all([
    leesSpeler(o.evaluatie.speler_id),
    o.evaluatie.ploeg_id ? db().from("jeugd_ploegen").select("kort").eq("id", o.evaluatie.ploeg_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const m = antwoordMail({
    voornaam: s?.voornaam ?? "je kind",
    ploeg: (p?.kort as string | undefined) ?? "jeugd",
    ronde: o.ronde,
    aan: aanhef(o.naar, s?.voornaam ?? ""),
    tekst: o.tekst,
    opmerking: o.opmerking,
    naam: o.ik.naam,
    functie: functieVan(o.ik),
    basis: o.basis,
    link: "#voorbeeld",
  });
  return { aan: aanLijn(o.naar), onderwerp: m.onderwerp, html: m.html };
}

/** Het antwoord op een gesprek uit Mijn KWS, zoals het zal vertrekken. */
export async function clubBerichtVoorbeeld(o: { ik: Gebruiker; spelerId: string; naar: Ontvanger[]; tekst: string; basis: string }): Promise<MailVoorbeeld | null> {
  const s = await leesSpeler(o.spelerId);
  if (!s) return null;
  const [{ data: p }, eerder] = await Promise.all([
    s.ploegen?.[0] ? db().from("jeugd_ploegen").select("kort").eq("id", s.ploegen[0]).maybeSingle() : Promise.resolve({ data: null }),
    berichtenVanSpelers([o.spelerId]).then((m) => m.get(o.spelerId) ?? []),
  ]);
  const laatste = [...eerder].reverse().find((b) => b.van === "ouders");
  const m = antwoordMail({
    voornaam: s.voornaam,
    ploeg: (p?.kort as string | undefined) ?? "jeugd",
    ronde: "",
    aan: aanhef(o.naar, s.voornaam),
    tekst: o.tekst,
    opmerking: laatste?.tekst ?? "",
    naam: o.ik.naam,
    functie: functieVan(o.ik),
    basis: o.basis,
    link: "#voorbeeld",
    mijnKws: true,
  });
  return { aan: aanLijn(o.naar), onderwerp: m.onderwerp, html: m.html };
}

/** Verstuurt het antwoord en bewaart het; telt mee voor het daglimiet van de jeugdmails. */
export async function verstuurAntwoord(o: {
  ik: Gebruiker;
  evaluatie: { id: string; ronde_id: string; speler_id: string; ploeg_id: string | null };
  naar: Ontvanger[];
  tekst: string;
  opmerking: string;
  ronde: string;
  basis: string;
}): Promise<AntwoordResultaat> {
  const sleutel = process.env.RESEND_API_KEY;
  if (!sleutel) return { ok: false, bericht: "RESEND_API_KEY ontbreekt: er kan niets verstuurd worden." };
  const test = testAdres();

  const [s, { data: p }] = await Promise.all([
    leesSpeler(o.evaluatie.speler_id),
    o.evaluatie.ploeg_id ? db().from("jeugd_ploegen").select("kort").eq("id", o.evaluatie.ploeg_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  // Eerst bewaren, zodat de tekst nooit verloren gaat; mislukt de mail, dan halen we het weg.
  const code = randomBytes(24).toString("base64url");
  const berichtId = randomUUID();
  const { error: fb } = await db().from("jeugd_berichten").insert({
    id: berichtId,
    evaluatie_id: o.evaluatie.id,
    van: "club",
    tekst: o.tekst,
    door: o.ik.naam,
    naar: o.naar.map((n) => n.adres),
    code_hash: hash(code),
  });
  if (fb) return { ok: false, bericht: `Bewaren mislukt: ${fb.message}` };
  const weg = () => db().from("jeugd_berichten").delete().eq("id", berichtId);

  const rijen = o.naar.map((n) => ({
    id: randomUUID(),
    ronde_id: o.evaluatie.ronde_id,
    speler_id: o.evaluatie.speler_id,
    ploeg_id: o.evaluatie.ploeg_id,
    adres: test ? `test:${n.adres}` : n.adres,
    links: ["antwoord", `evaluatie:${o.evaluatie.id}`],
    door: o.ik.naam,
  }));
  const { data: res, error } = await db().rpc("jeugd_mail_reserveer", { p_rijen: rijen, p_max: MAILS_PER_DAG });
  const r0 = (Array.isArray(res) ? res[0] : res) as { ok: boolean } | null;
  if (error || !r0?.ok) {
    await weg();
    return { ok: false, bericht: error ? `Versturen mislukt: ${error.message}` : `Vandaag zijn de ${MAILS_PER_DAG} mails van de jeugd op. Probeer het morgen opnieuw.` };
  }

  const aan = aanhef(o.naar, s?.voornaam ?? "");
  const m = antwoordMail({
    voornaam: s?.voornaam ?? "je kind",
    ploeg: (p?.kort as string | undefined) ?? "jeugd",
    ronde: o.ronde,
    aan,
    tekst: o.tekst,
    opmerking: o.opmerking,
    naam: o.ik.naam,
    functie: functieVan(o.ik),
    basis: o.basis,
    link: `${o.basis}/evaluatie/reactie/${code}`,
  });
  const ids = rijen.map((r) => r.id);
  try {
    const antwoord = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${sleutel}`, "Content-Type": "application/json", "Idempotency-Key": `antwoord-${ids[0]}` },
      body: JSON.stringify({
        from: afzender(),
        to: test ? [test] : o.naar.map((n) => n.adres),
        reply_to: GELDIG.test(o.ik.email) ? o.ik.email : CLUB_ADRES,
        subject: test ? `[TEST voor ${o.naar.map((n) => n.adres).join(", ")}] ${m.onderwerp}` : m.onderwerp,
        html: m.html,
        text: m.tekst,
      }),
    });
    const json = (await antwoord.json().catch(() => null)) as { id?: string; message?: string } | null;
    if (!antwoord.ok || !json?.id) throw new Error(json?.message ?? `Resend antwoordde ${antwoord.status}`);
    await db().from("jeugd_mails").update({ status: "verstuurd", resend_id: json.id }).in("id", ids);
  } catch (e) {
    const fout = e instanceof Error ? e.message : String(e);
    await Promise.all([db().from("jeugd_mails").update({ status: "fout", fout }).in("id", ids), weg()]);
    return { ok: false, bericht: `Niet verstuurd: ${fout}` };
  }
  return { ok: true, bericht: `Verstuurd naar ${o.naar.map((n) => n.adres).join(", ")}${test ? ` (testmodus: naar ${test})` : ""}.` };
}

// ---------------------------------------------------------------------------
// De pagina voor de ouders: /evaluatie/reactie/<code>

export type GesprekVoorOuders = {
  evaluatieId: string;
  spelerId: string;
  ploegId: string | null;
  voornaam: string;
  ploeg: string;
  ronde: string;
  opmerking: string;
  ingediend: string;
  ingevuldDoor: string | null;
  berichten: Bericht[];
  /** Mag er nog gereageerd worden (code niet te oud). */
  open: boolean;
};

async function berichtVanCode(code: string): Promise<Bericht | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(code)) return null;
  const { data } = await db().from("jeugd_berichten").select(VELDEN).eq("code_hash", hash(code)).maybeSingle();
  return (data as Bericht | null) ?? null;
}

export async function gesprekVanCode(code: string): Promise<GesprekVoorOuders | null> {
  const b = await berichtVanCode(code);
  if (!b?.evaluatie_id) return null;
  const evaluatieId = b.evaluatie_id;
  const { data: e } = await db()
    .from("jeugd_evaluaties")
    .select("id, ronde_id, speler_id, ploeg_id, rol, antwoorden, ingevuld_door, ingediend")
    .eq("id", evaluatieId)
    .maybeSingle();
  if (!e || e.rol !== "ouders") return null;
  const [s, { data: r }, { data: p }, berichten] = await Promise.all([
    leesSpeler(e.speler_id as string),
    db().from("jeugd_rondes").select("naam").eq("id", e.ronde_id).maybeSingle(),
    e.ploeg_id ? db().from("jeugd_ploegen").select("kort").eq("id", e.ploeg_id).maybeSingle() : Promise.resolve({ data: null }),
    berichtenVoor([evaluatieId]),
  ]);
  return {
    evaluatieId,
    spelerId: e.speler_id as string,
    ploegId: (e.ploeg_id as string | null) ?? null,
    voornaam: s?.voornaam ?? "je kind",
    ploeg: (p?.kort as string | undefined) ?? "",
    ronde: (r?.naam as string | undefined) ?? "evaluatie",
    opmerking: vertrouwelijkeTekst(e.antwoorden as Antwoorden),
    ingediend: (e.ingediend as string | null) ?? b.aangemaakt,
    ingevuldDoor: (e.ingevuld_door as string | null) ?? null,
    berichten: berichten.get(evaluatieId) ?? [],
    open: Date.now() - new Date(b.aangemaakt).getTime() < CODE_DAGEN * 86_400_000,
  };
}

/** Bewaart een reactie van de ouders, zet de opmerking weer open en meldt het. */
export async function reageer(o: { code: string; tekst: string; naam: string | null; basis: string }): Promise<AntwoordResultaat> {
  const g = await gesprekVanCode(o.code);
  if (!g) return { ok: false, bericht: "Deze link werkt niet (meer)." };
  if (!g.open) return { ok: false, bericht: `Deze link is ouder dan ${CODE_DAGEN} dagen. Mail gerust naar ${CLUB_ADRES}.` };
  const sinds = new Date(Date.now() - 86_400_000).toISOString();
  const recent = g.berichten.filter((b) => b.van === "ouders" && b.aangemaakt >= sinds).length;
  if (recent >= REACTIES_PER_DAG) return { ok: false, bericht: "Je stuurde vandaag al meerdere reacties. Probeer het morgen opnieuw of mail naar " + CLUB_ADRES + "." };

  const { error } = await db().from("jeugd_berichten").insert({ evaluatie_id: g.evaluatieId, van: "ouders", tekst: o.tekst, door: o.naam });
  if (error) return { ok: false, bericht: "Bewaren mislukt. Probeer het later opnieuw." };
  await db().from("jeugd_evaluaties").update({ vertrouwelijk_afgehandeld: null, vertrouwelijk_afgehandeld_door: null }).eq("id", g.evaluatieId);
  await meldReactie({ ...g, tekst: o.tekst, naam: o.naam, basis: o.basis, ploegIds: g.ploegId ? [g.ploegId] : [] });
  return { ok: true, bericht: "Bedankt, je reactie is goed aangekomen bij de jeugdcoördinatoren." };
}

/** Mail naar de coördinatoren en het bestuur (zoals bij een nieuwe opmerking). Faalt nooit naar de ouders toe. */
export async function meldReactie(m: {
  spelerId: string;
  voornaam: string;
  ploeg: string;
  ronde: string;
  tekst: string;
  naam: string | null;
  basis: string;
  /** Een nieuw bericht uit Mijn KWS in plaats van een reactie op een antwoord. */
  nieuw?: boolean;
  /** Voor welke ploegen: de coördinatoren daarvan krijgen de mail (het bestuur altijd). */
  ploegIds: string[];
}): Promise<void> {
  try {
    // In testmodus naar het testadres; bij een demospeler nooit naar de echte coördinatoren.
    const naar = await coordinatorOntvangers(m.spelerId, m.ploegIds);
    const key = process.env.RESEND_API_KEY;
    if (!naar.length || !key) return;
    const link = `${m.basis}/spelers/coordinator#${m.nieuw ? "berichten" : "opmerkingen"}`;
    const onderwerp = `${m.nieuw ? "Bericht via Mijn KWS" : "Reactie van de ouders"}: ${m.voornaam}${m.ploeg ? ` (${m.ploeg})` : ""}`;
    const html = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${ZAND}" style="width:100%;border-collapse:collapse;background:${ZAND};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td style="padding:20px 10px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse;background:#ffffff;border-radius:14px;overflow:hidden">
  <tr><td bgcolor="${INKT}" style="background:${INKT};padding:18px 24px">
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
      <td style="padding-right:12px;vertical-align:middle"><img src="${m.basis}/images/kwslinkhout-logo.png" width="44" height="44" alt="KWS Linkhout" style="display:block;width:44px;height:44px"></td>
      <td style="vertical-align:middle"><div style="color:#ffffff;font-size:15px;font-weight:700;letter-spacing:0.02em">K.W.S. LINKHOUT</div><div style="color:#c9c2c0;font-size:12px">Spelersdossier &middot; enkel voor de jeugdco&ouml;rdinator</div></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:26px 24px 8px 24px">
    <h1 style="margin:0 0 2px 0;font-size:22px;line-height:1.3;color:${ROOD}">${m.nieuw ? "Bericht via Mijn KWS" : "Reactie van de ouders"}</h1>
    <p style="margin:0 0 18px 0;font-size:14px;color:${GRIJS}">${ontsnap(m.voornaam)}${m.ploeg ? ` &middot; ${ontsnap(m.ploeg)}` : ""} &middot; ${ontsnap(m.ronde)}</p>
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.65;color:${TEKST}">${m.nieuw ? `${m.naam ? ontsnap(m.naam) : "De ouders"} stuurde${m.naam ? "" : "n"} een bericht via Mijn KWS.` : `De ouders${m.naam ? ` (${ontsnap(m.naam)})` : ""} reageerden op een antwoord van de club.`}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border-left:4px solid ${ROOD};margin:6px 0 18px 0">
      <tr><td style="padding:4px 0 4px 14px;font-size:15px;line-height:1.65;color:${INKT};white-space:pre-wrap">${ontsnap(m.tekst)}</td></tr>
    </table>
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 18px 0"><tr>
      <td bgcolor="${ROOD}" style="background:${ROOD};border-radius:10px"><a href="${ontsnap(link)}" style="display:inline-block;padding:12px 20px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none">Bekijk het gesprek &rarr;</a></td>
    </tr></table>
    <p style="margin:0 0 18px 0;font-size:13px;line-height:1.6;color:${GRIJS}">Deze mail bevat gegevens over een minderjarige: stuur hem niet door.</p>
  </td></tr>
</table>
</td></tr>
</table>`;
    const tekst = `${onderwerp}\n\n${m.ronde}\nVan: ${m.naam ?? "de ouders"}\n\n${m.tekst}\n\nBekijk het gesprek: ${link}`;
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ from: process.env.SOCIAL_MAIL_FROM ?? afzender(), to: naar, subject: onderwerp, html, text: tekst }),
    });
    if (!r.ok) console.error("[spelersdossier] melding reactie: Resend", r.status, await r.text());
  } catch (e) {
    console.error("[spelersdossier] melding reactie mislukt", e);
  }
}

// ---------------------------------------------------------------------------
// Gesprekken uit Mijn KWS: hangen aan de speler, niet aan een evaluatie

/** Hoeveel berichten ouders per speler per dag sturen via Mijn KWS. */
export const BERICHTEN_PER_DAG = 5;

/**
 * Antwoord van de club op een gesprek uit Mijn KWS. Bewaart het bericht en
 * mailt het, met een knop naar de spelerspagina in Mijn KWS. De mails gaan
 * via profiel_mails en tellen mee voor het gedeelde daglimiet.
 */
export async function verstuurClubBericht(o: {
  ik: Gebruiker;
  spelerId: string;
  naar: Ontvanger[];
  tekst: string;
  basis: string;
}): Promise<AntwoordResultaat> {
  const sleutel = process.env.RESEND_API_KEY;
  if (!sleutel) return { ok: false, bericht: "RESEND_API_KEY ontbreekt: er kan niets verstuurd worden." };
  const test = testAdres();
  const s = await leesSpeler(o.spelerId);
  if (!s) return { ok: false, bericht: "Speler niet gevonden." };
  const [{ data: p }, eerder] = await Promise.all([
    s.ploegen?.[0] ? db().from("jeugd_ploegen").select("kort").eq("id", s.ploegen[0]).maybeSingle() : Promise.resolve({ data: null }),
    berichtenVanSpelers([o.spelerId]).then((m) => m.get(o.spelerId) ?? []),
  ]);

  const berichtId = randomUUID();
  const { error: fb } = await db().from("jeugd_berichten").insert({
    id: berichtId,
    speler_id: o.spelerId,
    van: "club",
    tekst: o.tekst,
    door: o.ik.naam,
    naar: o.naar.map((n) => n.adres),
  });
  if (fb) return { ok: false, bericht: `Bewaren mislukt: ${fb.message}` };
  const weg = () => db().from("jeugd_berichten").delete().eq("id", berichtId);

  const ids: string[] = [];
  for (const n of o.naar) {
    const { data: id, error } = await db().rpc("profiel_mail_reserveer", { p_email: test ? `test:${n.adres}` : n.adres, p_max: MAILS_PER_DAG });
    if (error || !id) {
      if (ids.length) await db().from("profiel_mails").delete().in("id", ids);
      await weg();
      return { ok: false, bericht: error ? `Versturen mislukt: ${error.message}` : `Vandaag zijn de ${MAILS_PER_DAG} mails van de jeugd op. Probeer het morgen opnieuw.` };
    }
    ids.push(id as string);
  }

  const aan = aanhef(o.naar, s.voornaam);
  const laatste = [...eerder].reverse().find((b) => b.van === "ouders");
  const m = antwoordMail({
    voornaam: s.voornaam,
    ploeg: (p?.kort as string | undefined) ?? "jeugd",
    ronde: "",
    aan,
    tekst: o.tekst,
    opmerking: laatste?.tekst ?? "",
    naam: o.ik.naam,
    functie: functieVan(o.ik),
    basis: o.basis,
    link: `${o.basis}/mijn-kws/speler/${o.spelerId}#gesprek`,
    mijnKws: true,
  });
  try {
    const antwoord = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${sleutel}`, "Content-Type": "application/json", "Idempotency-Key": `gesprek-${berichtId}` },
      body: JSON.stringify({
        from: afzender(),
        to: test ? [test] : o.naar.map((n) => n.adres),
        reply_to: GELDIG.test(o.ik.email) ? o.ik.email : CLUB_ADRES,
        subject: test ? `[TEST voor ${o.naar.map((n) => n.adres).join(", ")}] ${m.onderwerp}` : m.onderwerp,
        html: m.html,
        text: m.tekst,
      }),
    });
    const json = (await antwoord.json().catch(() => null)) as { id?: string; message?: string } | null;
    if (!antwoord.ok || !json?.id) throw new Error(json?.message ?? `Resend antwoordde ${antwoord.status}`);
    await db().from("profiel_mails").update({ status: "verstuurd", resend_id: json.id }).in("id", ids);
  } catch (e) {
    const fout = e instanceof Error ? e.message : String(e);
    await Promise.all([db().from("profiel_mails").update({ status: "fout", fout }).in("id", ids), weg()]);
    return { ok: false, bericht: `Niet verstuurd: ${fout}` };
  }
  // Een antwoord van de club handelt het openstaande bericht af.
  await db()
    .from("jeugd_berichten")
    .update({ afgehandeld: new Date().toISOString(), afgehandeld_door: o.ik.naam })
    .eq("speler_id", o.spelerId)
    .eq("van", "ouders")
    .is("afgehandeld", null);
  return { ok: true, bericht: `Verstuurd naar ${o.naar.map((n) => n.adres).join(", ")}${test ? ` (testmodus: naar ${test})` : ""}.` };
}
