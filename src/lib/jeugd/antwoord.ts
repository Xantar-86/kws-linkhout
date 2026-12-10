import { randomUUID } from "node:crypto";
import { db } from "@/lib/supabase";
import { speler as leesSpeler } from "./gegevens";
import { CLUB_ADRES, MAILS_PER_DAG } from "./clubmail";
import type { Gebruiker } from "./toegang";

/**
 * Antwoorden op een vertrouwelijke opmerking van de ouders, vanaf de
 * coördinatorpagina. De mail vertrekt vanuit KWS Linkhout en is ondertekend
 * met de naam van wie antwoordt; een reactie van de ouders komt bij die
 * persoon terecht.
 *
 * Het antwoord staat in jeugd_mails (links: "antwoord" en "evaluatie:<id>"),
 * zodat het meetelt voor het daglimiet en de coördinatorpagina kan tonen wie
 * wanneer antwoordde. De tekst zelf bewaren we niet: die staat in de mail.
 */

const GELDIG = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROOD = "#b91c1c";
const INKT = "#120c0d";
const ZAND = "#f4f1ec";
const GRIJS = "#6b7280";
const TEKST = "#334155";

function ontsnap(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function afzender(): string {
  return process.env.EVALUATIE_MAIL_FROM ?? `KWS Linkhout <${CLUB_ADRES}>`;
}

function testAdres(): string | null {
  return process.env.EVALUATIE_MAIL_TEST?.trim() || null;
}

export type Ontvanger = { adres: string; naam: string; kreegLink: boolean };

/**
 * Naar wie het antwoord kan: de ouders van de speler (en de speler zelf als
 * hij een eigen adres heeft). Wie de link van de ouders kreeg, staat eerst.
 */
export async function ontvangers(e: { ronde_id: string; speler_id: string }): Promise<Ontvanger[]> {
  const [s, { data }] = await Promise.all([
    leesSpeler(e.speler_id),
    db()
      .from("jeugd_mails")
      .select("adres, links, status")
      .eq("ronde_id", e.ronde_id)
      .eq("speler_id", e.speler_id)
      .eq("status", "verstuurd")
      .range(0, 99),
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
  return [...uit.values()];
}

export type Antwoord = { adres: string; door: string | null; aangemaakt: string; status: string };

/** De verstuurde antwoorden per evaluatie. */
export async function antwoordenVoor(evaluatieIds: string[]): Promise<Map<string, Antwoord[]>> {
  const uit = new Map<string, Antwoord[]>();
  if (!evaluatieIds.length) return uit;
  const { data, error } = await db()
    .from("jeugd_mails")
    .select("adres, links, door, aangemaakt, status")
    .contains("links", ["antwoord"])
    .neq("status", "fout")
    .order("aangemaakt")
    .range(0, 1999);
  if (error) throw new Error(`Antwoorden: ${error.message}`);
  const gezocht = new Set(evaluatieIds);
  for (const m of (data ?? []) as (Antwoord & { links: string[] })[]) {
    const id = m.links.find((l) => l.startsWith("evaluatie:"))?.slice("evaluatie:".length);
    if (!id || !gezocht.has(id)) continue;
    uit.set(id, [...(uit.get(id) ?? []), { adres: m.adres.replace(/^test:/, ""), door: m.door, aangemaakt: m.aangemaakt, status: m.status }]);
  }
  return uit;
}

export function functieVan(ik: Pick<Gebruiker, "rol">): string {
  return ik.rol === "coordinator" ? "Jeugdcoördinator K.W.S. Linkhout" : "K.W.S. Linkhout";
}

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
}) {
  const onderwerp = `Antwoord op je opmerking over ${m.voornaam}`;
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
    `Je schreef bij de evaluatie (${m.ronde}):`,
    ...m.opmerking.split("\n").map((r) => `> ${r}`),
    "",
    "Wil je reageren? Antwoord gewoon op deze mail.",
  ].join("\n");
  const p = (s: string) => `<p style="margin:0 0 12px 0;font-size:15px;line-height:1.65;color:${TEKST};white-space:pre-wrap">${ontsnap(s)}</p>`;
  const html = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${ZAND}" style="width:100%;border-collapse:collapse;background:${ZAND};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td style="padding:20px 10px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse;background:#ffffff;border-radius:14px;overflow:hidden">
  <tr><td bgcolor="${INKT}" style="background:${INKT};padding:18px 24px">
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
      <td style="padding-right:12px;vertical-align:middle"><img src="${m.basis}/images/kwslinkhout-logo.png" width="44" height="44" alt="KWS Linkhout" style="display:block;width:44px;height:44px"></td>
      <td style="vertical-align:middle"><div style="color:#ffffff;font-size:15px;font-weight:700;letter-spacing:0.02em">K.W.S. LINKHOUT</div><div style="color:#c9c2c0;font-size:12px">Spelersevaluatie &middot; ${ontsnap(m.ploeg)}</div></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:26px 24px 8px 24px">
    <h1 style="margin:0 0 2px 0;font-size:22px;line-height:1.3;color:${ROOD}">Antwoord op je opmerking</h1>
    <p style="margin:0 0 18px 0;font-size:14px;color:${GRIJS}">${ontsnap(m.voornaam)} &middot; ${ontsnap(m.ronde)}</p>
    ${p(groet)}
    ${alineas.map(p).join("\n    ")}
    <p style="margin:18px 0 18px 0;font-size:15px;line-height:1.65;color:${TEKST}">Vriendelijke groeten,<br><strong style="color:${INKT}">${ontsnap(m.naam)}</strong><br><span style="color:${GRIJS}">${ontsnap(m.functie)}</span></p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${ZAND}" style="width:100%;border-collapse:collapse;background:${ZAND};border-radius:12px;margin:0 0 16px 0">
      <tr><td style="padding:14px 16px">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:${GRIJS};margin-bottom:6px">Je schreef bij de evaluatie</div>
        <div style="font-size:14px;line-height:1.6;color:${TEKST};white-space:pre-wrap">${ontsnap(m.opmerking)}</div>
      </td></tr>
    </table>
    <p style="margin:0 0 18px 0;font-size:13px;line-height:1.6;color:${GRIJS}">Wil je reageren? Antwoord gewoon op deze mail.</p>
  </td></tr>
</table>
</td></tr>
</table>`;
  return { onderwerp, html, tekst };
}

export type AntwoordResultaat = { ok: boolean; bericht: string };

/** Verstuurt het antwoord; telt mee voor het daglimiet van de jeugdmails. */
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
  if (error) return { ok: false, bericht: `Versturen mislukt: ${error.message}` };
  const r0 = (Array.isArray(res) ? res[0] : res) as { ok: boolean } | null;
  if (!r0?.ok) return { ok: false, bericht: `Vandaag zijn de ${MAILS_PER_DAG} mails van de jeugd op. Probeer het morgen opnieuw.` };

  // Een voornaam in de aanhef enkel als er maar één ouder is met een echte voornaam.
  const een = o.naar.length === 1 ? o.naar[0] : null;
  let aan = "";
  if (een?.naam.endsWith(" zelf")) aan = s?.voornaam ?? "";
  else if (een) {
    const v = een.naam.trim().split(/\s+/)[0] ?? "";
    if (!/^(ouder|mama|papa|moeder|vader|mams|paps)$/i.test(v)) aan = v;
  }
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
    await db().from("jeugd_mails").update({ status: "fout", fout }).in("id", ids);
    return { ok: false, bericht: `Niet verstuurd: ${fout}` };
  }
  return { ok: true, bericht: `Verstuurd naar ${o.naar.map((n) => n.adres).join(", ")}${test ? ` (testmodus: naar ${test})` : ""}.` };
}
