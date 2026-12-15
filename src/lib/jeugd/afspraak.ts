import { randomUUID } from "node:crypto";
import { db } from "@/lib/supabase";
import { CLUB_ADRES, MAILS_PER_DAG, maakBevestigingMail, maakKeuzeMail, maakVoorstelMail } from "./clubmail";
import { oudersVanSpeler, ronde as leesRonde } from "./evaluatie";
import { speler as leesSpeler } from "./gegevens";
import { isDemo } from "./demo";
import { agenda, gekozenMoment, momentLang, type Moment } from "./afspraak-tekst";
import { MELDINGEN, meldOverSpeler } from "@/lib/mijn-kws/push";

/**
 * Een gesprek met de trainer inplannen.
 *
 * De trainer stelt een tot vier momenten voor. De ouders krijgen een mail met
 * een knop naar hun eigen evaluatielink (aanmelden is niet nodig) en een
 * melding in Mijn KWS. Daar kiezen ze een moment, of laten ze weten dat er
 * geen past. Na hun keuze krijgen de ouders een bevestiging en de trainer een
 * mail, allebei met een agenda-uitnodiging (.ics) in de bijlage. In het
 * overzicht van de trainer en de coördinator staat wat er afgesproken is.
 *
 * Mails gaan naar de adressen die de link van de ouders kregen; werd die link
 * anders gedeeld, naar de ouders uit Spond. Testen: met EVALUATIE_MAIL_TEST
 * gaat er per soort één mail naar dat adres, met de echte ontvangers in het
 * onderwerp.
 */

export type Afspraak = {
  id: string;
  ronde_id: string;
  speler_id: string;
  ploeg_id: string | null;
  momenten: Moment[];
  duur: number;
  uitleg: string | null;
  trainer_id: string | null;
  trainer_naam: string | null;
  versie: number;
  gekozen: number | null;
  gekozen_door: string | null;
  gekozen_op: string | null;
  antwoord: string | null;
  keuzes: number;
  aangemaakt: string;
  gewijzigd: string;
};

/** Hoe vaak de ouders mogen kiezen, en de trainer opnieuw voorstellen: een rem op mails. */
export const MAX_KEUZES = 6;
export const MAX_VOORSTELLEN = 6;

const VELDEN =
  "id, ronde_id, speler_id, ploeg_id, momenten, duur, uitleg, trainer_id, trainer_naam, versie, gekozen, gekozen_door, gekozen_op, antwoord, keuzes, aangemaakt, gewijzigd";

export async function afspraakVan(rondeId: string, spelerId: string): Promise<Afspraak | null> {
  const { data, error } = await db().from("jeugd_afspraken").select(VELDEN).eq("ronde_id", rondeId).eq("speler_id", spelerId).maybeSingle();
  if (error) throw new Error(`Afspraak: ${error.message}`);
  return (data as Afspraak | null) ?? null;
}

export async function afspraakMetId(id: string): Promise<Afspraak | null> {
  const { data } = await db().from("jeugd_afspraken").select(VELDEN).eq("id", id).maybeSingle();
  return (data as Afspraak | null) ?? null;
}

/** De afspraken van een of meer rondes, per "ronde|speler". */
export async function afsprakenVanRondes(rondeIds: string[]): Promise<Map<string, Afspraak>> {
  if (!rondeIds.length) return new Map();
  const { data, error } = await db().from("jeugd_afspraken").select(VELDEN).in("ronde_id", rondeIds).range(0, 4999);
  if (error) throw new Error(`Afspraken: ${error.message}`);
  return new Map(((data ?? []) as Afspraak[]).map((a) => [`${a.ronde_id}|${a.speler_id}`, a]));
}

/** De laatste afspraak voor een speler (voor Mijn KWS). */
export async function laatsteAfspraak(spelerId: string): Promise<Afspraak | null> {
  const { data } = await db().from("jeugd_afspraken").select(VELDEN).eq("speler_id", spelerId).order("gewijzigd", { ascending: false }).limit(1);
  return ((data ?? [])[0] as Afspraak | undefined) ?? null;
}

export type AfspraakStand = "wacht" | "gekozen" | "geen";

export function standVan(a: Pick<Afspraak, "gekozen">): AfspraakStand {
  return a.gekozen === null ? "wacht" : a.gekozen < 0 ? "geen" : "gekozen";
}

// ---------------------------------------------------------------------------
// Mails

const GELDIG = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOS = /^(ouder|mama|papa|moeder|vader|mams|paps)$/i;

function adres(e: string | null | undefined): string | null {
  const a = e?.trim().toLowerCase();
  return a && GELDIG.test(a) ? a : null;
}

type Bijlage = { filename: string; content: string; content_type: string };

/**
 * Eén mail per adres, via info@ en meegeteld voor het daglimiet. In testmodus
 * één mail naar het testadres, met de echte ontvangers in het onderwerp.
 */
async function stuur(o: {
  rondeId: string;
  spelerId: string;
  ploegId: string | null;
  naar: string[];
  soort: string;
  sleutel: string;
  mail: (adres: string) => { onderwerp: string; html: string; tekst: string };
  bijlage?: Bijlage;
}): Promise<{ naar: string[]; test: string | null }> {
  const sleutel = process.env.RESEND_API_KEY;
  if (!sleutel) throw new Error("geen RESEND_API_KEY");
  const test = process.env.EVALUATIE_MAIL_TEST?.trim() || null;
  if (isDemo(o.spelerId) && !test) return { naar: [], test };
  const lijst = [...new Set(o.naar)];
  if (!lijst.length) return { naar: [], test };
  const zendingen = test ? [{ echt: lijst, aan: test }] : lijst.map((a) => ({ echt: [a], aan: a }));

  for (const z of zendingen) {
    const id = randomUUID();
    const rij = {
      id,
      ronde_id: o.rondeId,
      speler_id: o.spelerId,
      ploeg_id: o.ploegId,
      adres: test ? `test:${z.echt.join(",")}` : z.aan,
      links: ["gesprek", o.soort, `afspraak:${o.sleutel}`],
      door: "automatisch",
    };
    const { data: res, error } = await db().rpc("jeugd_mail_reserveer", { p_rijen: [rij], p_max: MAILS_PER_DAG });
    if (error) throw new Error(`Reserveren: ${error.message}`);
    const r0 = (Array.isArray(res) ? res[0] : res) as { ok: boolean } | null;
    if (!r0?.ok) throw new Error(`daglimiet van ${MAILS_PER_DAG} mails bereikt`);
    const m = o.mail(z.echt[0]);
    try {
      const antwoord = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${sleutel}`, "Content-Type": "application/json", "Idempotency-Key": `gesprek-${id}` },
        body: JSON.stringify({
          from: process.env.EVALUATIE_MAIL_FROM ?? `KWS Linkhout <${CLUB_ADRES}>`,
          to: [z.aan],
          reply_to: CLUB_ADRES,
          subject: test ? `[TEST voor ${z.echt.join(", ")}] ${m.onderwerp}` : m.onderwerp,
          html: m.html,
          text: m.tekst,
          ...(o.bijlage ? { attachments: [o.bijlage] } : {}),
        }),
      });
      const json = (await antwoord.json().catch(() => null)) as { id?: string; message?: string } | null;
      if (!antwoord.ok || !json?.id) throw new Error(json?.message ?? `Resend antwoordde ${antwoord.status}`);
      await db().from("jeugd_mails").update({ status: "verstuurd", resend_id: json.id }).eq("id", id);
    } catch (e) {
      await db().from("jeugd_mails").update({ status: "fout", fout: e instanceof Error ? e.message : String(e) }).eq("id", id);
      throw e;
    }
  }
  return { naar: lijst, test };
}

/** Wie de mails voor de ouders krijgt, en hoe we hen aanspreken. */
async function oudersVan(rondeId: string, spelerId: string) {
  const [s, { data: mails }] = await Promise.all([
    leesSpeler(spelerId),
    db()
      .from("jeugd_mails")
      .select("adres, links, status")
      .eq("ronde_id", rondeId)
      .eq("speler_id", spelerId)
      .eq("status", "verstuurd")
      .not("adres", "like", "test:%")
      .range(0, 99),
  ]);
  if (!s) return null;
  const kregen = ((mails ?? []) as { adres: string; links: string[] | null }[])
    .filter((m) => m.links?.includes("ouders"))
    .map((m) => adres(m.adres))
    .filter((a): a is string => Boolean(a));
  const spond = s.ouders.map((o) => adres(o.email)).filter((a): a is string => Boolean(a));
  const naar = [...new Set(kregen.length ? kregen : spond)];
  const aanspreking = (a: string) => {
    const voornaam = (s.ouders.find((o) => adres(o.email) === a)?.naam ?? "").trim().split(/\s+/)[0] ?? "";
    return LOS.test(voornaam) ? "" : voornaam;
  };
  return { s, naar, aanspreking };
}

async function context(a: Afspraak) {
  const [r, ouders, oudersEval, { data: ploeg }] = await Promise.all([
    leesRonde(a.ronde_id),
    oudersVan(a.ronde_id, a.speler_id),
    oudersVanSpeler(a.ronde_id, a.speler_id),
    a.ploeg_id ? db().from("jeugd_ploegen").select("kort").eq("id", a.ploeg_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const gewoon = oudersEval.find((e) => !e.ouder && e.token) ?? oudersEval.find((e) => e.token);
  if (!r || !ouders || !gewoon?.token) return null;
  // Vullen de ouders apart in, dan opent elke ouder het gesprek via de eigen link.
  const token = (adr: string) => oudersEval.find((e) => e.ouder === adr && e.token)?.token ?? gewoon.token!;
  return { r, ...ouders, token, ploeg: (ploeg?.kort as string | undefined) ?? "jeugd" };
}

export type MailUitkomst = { ok: true; naar: string[]; test: string | null } | { ok: false; reden: string };

/** De mail met de voorgestelde momenten zoals ze zal vertrekken, per adres; er vertrekt niets. */
export async function voorbeeldVoorstel(
  a: Pick<Afspraak, "ronde_id" | "speler_id" | "ploeg_id" | "momenten" | "uitleg" | "trainer_naam">,
  basis: string,
): Promise<{ aan: string; onderwerp: string; html: string }[] | null> {
  const c = await context(a as Afspraak);
  if (!c) return null;
  return c.naar.map((adr) => {
    const m = maakVoorstelMail({
      voornaam: c.s.voornaam,
      aan: c.aanspreking(adr),
      ploeg: c.ploeg,
      ronde: c.r.naam,
      basis,
      link: "#voorbeeld",
      trainer: a.trainer_naam ?? "De trainer",
      momenten: a.momenten,
      uitleg: a.uitleg,
      lang: momentLang,
    });
    return { aan: adr, onderwerp: m.onderwerp, html: m.html };
  });
}

/** Na een nieuw voorstel: mail naar de ouders en een melding in Mijn KWS. */
export async function meldVoorstel(a: Afspraak, basis: string): Promise<MailUitkomst> {
  try {
    const c = await context(a);
    if (!c) return { ok: false, reden: "evaluatie van de ouders niet gevonden" };
    await meldOverSpeler(a.speler_id, `afspraak:${a.id}:${a.versie}`, MELDINGEN.afspraak(a.speler_id));
    const uit = await stuur({
      rondeId: a.ronde_id,
      spelerId: a.speler_id,
      ploegId: a.ploeg_id,
      naar: c.naar,
      soort: "voorstel",
      sleutel: `${a.id}:${a.versie}`,
      mail: (adr) =>
        maakVoorstelMail({
          voornaam: c.s.voornaam,
          aan: c.aanspreking(adr),
          ploeg: c.ploeg,
          ronde: c.r.naam,
          basis,
          link: `${basis}/evaluatie/${c.token(adr)}#gesprek`,
          trainer: a.trainer_naam ?? "De trainer",
          momenten: a.momenten,
          uitleg: a.uitleg,
          lang: momentLang,
        }),
    });
    if (!uit.naar.length) return { ok: false, reden: "geen mailadres van de ouders" };
    return { ok: true, ...uit };
  } catch (e) {
    const reden = e instanceof Error ? e.message : String(e);
    console.error("Voorstel gesprek:", reden);
    return { ok: false, reden };
  }
}

function agendaVoor(a: Afspraak, m: Moment, titel: string, beschrijving: string): Bijlage {
  const ics = agenda({ uid: `gesprek-${a.id}`, volgnummer: a.versie * 10 + a.keuzes, moment: m, duur: a.duur, titel, beschrijving });
  return { filename: "gesprek.ics", content: Buffer.from(ics, "utf8").toString("base64"), content_type: "text/calendar; charset=utf-8; method=PUBLISH" };
}

/** De agenda voor de ouders. */
export function agendaOuders(a: Afspraak, voornaam: string, ploeg: string): string | null {
  const m = gekozenMoment(a);
  if (!m) return null;
  return agenda({
    uid: `gesprek-${a.id}`,
    volgnummer: a.versie * 10 + a.keuzes,
    moment: m,
    duur: a.duur,
    titel: `Gesprek met de trainer over ${voornaam} (KWS Linkhout ${ploeg})`,
    beschrijving: `Gesprek met ${a.trainer_naam ?? "de trainer"} over de evaluatie van ${voornaam}.`,
  });
}

/** De agenda voor de trainer. */
export function agendaTrainer(a: Afspraak, naam: string, ploeg: string): string | null {
  const m = gekozenMoment(a);
  if (!m) return null;
  return agenda({
    uid: `gesprek-trainer-${a.id}`,
    volgnummer: a.versie * 10 + a.keuzes,
    moment: m,
    duur: a.duur,
    titel: `Gesprek met de ouders van ${naam} (${ploeg})`,
    beschrijving: `Evaluatiegesprek over ${naam}.${a.gekozen_door ? ` Gekozen door ${a.gekozen_door}.` : ""}`,
  });
}

/** Na de keuze van de ouders: bevestiging naar de ouders (bij een moment) en een mail naar de trainer. */
export async function meldKeuze(a: Afspraak, basis: string): Promise<{ ouders: MailUitkomst; trainer: MailUitkomst }> {
  const fout = (e: unknown): MailUitkomst => ({ ok: false, reden: e instanceof Error ? e.message : String(e) });
  const c = await context(a).catch(() => null);
  if (!c) return { ouders: { ok: false, reden: "geen context" }, trainer: { ok: false, reden: "geen context" } };
  const m = gekozenMoment(a);
  const naam = `${c.s.voornaam} ${c.s.achternaam}`;
  const sleutel = `${a.id}:${a.versie}:${a.keuzes}`;

  let ouders: MailUitkomst = { ok: false, reden: "geen moment gekozen" };
  if (m) {
    ouders = await stuur({
      rondeId: a.ronde_id,
      spelerId: a.speler_id,
      ploegId: a.ploeg_id,
      naar: c.naar,
      soort: "bevestiging",
      sleutel,
      mail: (adr) =>
        maakBevestigingMail({
          voornaam: c.s.voornaam,
          aan: c.aanspreking(adr),
          ploeg: c.ploeg,
          ronde: c.r.naam,
          basis,
          link: `${basis}/evaluatie/${c.token(adr)}#gesprek`,
          trainer: a.trainer_naam ?? "de trainer",
          moment: m,
          duur: a.duur,
          lang: momentLang,
        }),
      bijlage: agendaVoor(a, m, `Gesprek met de trainer over ${c.s.voornaam} (KWS Linkhout ${c.ploeg})`, `Gesprek met ${a.trainer_naam ?? "de trainer"} over de evaluatie van ${c.s.voornaam}.`),
    })
      .then((u): MailUitkomst => ({ ok: true, ...u }))
      .catch(fout);
  }

  let trainer: MailUitkomst = { ok: false, reden: "geen trainer" };
  if (a.trainer_id) {
    const { data: g } = await db().from("jeugd_gebruikers").select("naam, email").eq("id", a.trainer_id).maybeSingle();
    const naar = adres(g?.email as string | undefined);
    if (naar)
      trainer = await stuur({
        rondeId: a.ronde_id,
        spelerId: a.speler_id,
        ploegId: a.ploeg_id,
        naar: [naar],
        soort: "trainer",
        sleutel,
        mail: () =>
          maakKeuzeMail({
            voornaam: c.s.voornaam,
            naam,
            aan: ((g?.naam as string | undefined) ?? "").trim().split(/\s+/)[0] ?? "",
            ploeg: c.ploeg,
            ronde: c.r.naam,
            basis,
            link: `${basis}/spelers/evaluaties/${a.ronde_id}/speler/${a.speler_id}#gesprek`,
            moment: m,
            antwoord: a.antwoord,
            door: a.gekozen_door,
            duur: a.duur,
            lang: momentLang,
          }),
        bijlage: m ? agendaVoor({ ...a, id: `trainer-${a.id}` }, m, `Gesprek met de ouders van ${naam} (${c.ploeg})`, `Evaluatiegesprek over ${naam}.`) : undefined,
      })
        .then((u): MailUitkomst => ({ ok: true, ...u }))
        .catch(fout);
    else trainer = { ok: false, reden: "trainer heeft geen mailadres" };
  }
  if (!ouders.ok && m) console.error("Bevestiging gesprek:", ouders.reden);
  if (!trainer.ok) console.error("Mail trainer gesprek:", trainer.reden);
  return { ouders, trainer };
}
