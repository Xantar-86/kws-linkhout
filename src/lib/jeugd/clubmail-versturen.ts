import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { MELDINGEN, meldOverSpeler } from "@/lib/mijn-kws/push";
import { db } from "@/lib/supabase";
import { SPELER_VELDEN, metContacten, type Speler } from "./gegevens";
import { evaluatiesVanRonde, gesprekVoor, zorgVoorEvaluaties, type Ronde } from "./evaluatie";
import { groepVanPloeg } from "./vragen";
import { isDemo } from "./demo";
import { doetZelfMee, jongsteU } from "./zelf";
import { CLUB_ADRES, MAILS_PER_DAG, maakClubMail, planVoorSpeler, type ClubMailContext, type ClubMailPlan } from "./clubmail";

/**
 * Versturen van de evaluatiemails per ploeg via Resend, vanaf info@kwslinkhout.be.
 *
 * Een ploeg gaat altijd in één keer: past ze vandaag niet meer volledig binnen
 * het daglimiet, dan vertrekt er voor die ploeg niets. De teller zit in de
 * database (jeugd_mail_reserveer), zodat twee mensen die tegelijk drukken het
 * limiet samen ook niet kunnen overschrijden.
 *
 * Testen: met EVALUATIE_MAIL_TEST=<adres> gaat elke mail naar dat adres, met de
 * echte ontvanger in het onderwerp. Die mails tellen mee voor het daglimiet,
 * maar gelden niet als verstuurd naar de echte ontvanger.
 */

export type MailRij = { speler_id: string; adres: string; status: "wacht" | "verstuurd" | "fout"; aangemaakt: string; fout: string | null };

export function testAdres(): string | null {
  return process.env.EVALUATIE_MAIL_TEST?.trim() || null;
}

export function afzender(): string {
  return process.env.EVALUATIE_MAIL_FROM ?? `KWS Linkhout <${CLUB_ADRES}>`;
}

/** De mails van een ronde (zonder de testmails). */
export async function mailsVanRonde(rondeId: string): Promise<MailRij[]> {
  const { data, error } = await db()
    .from("jeugd_mails")
    .select("speler_id, adres, status, aangemaakt, fout")
    .eq("ronde_id", rondeId)
    .not("adres", "like", "test:%")
    // Antwoorden van de coördinator horen niet bij de evaluatiemails.
    .not("links", "cs", "{antwoord}")
    // De mail met het verslag ook niet: die is geen uitnodiging.
    .not("links", "cs", "{verslag}")
    // De mails over een gesprek met de trainer ook niet.
    .not("links", "cs", "{gesprek}")
    // En de herinneringen ook niet: die gaan naar wie de uitnodiging al kreeg.
    .not("links", "cs", "{herinnering}")
    .order("aangemaakt")
    .range(0, 9999);
  if (error) throw new Error(`Mails: ${error.message}`);
  return (data ?? []) as MailRij[];
}

export async function mailsVandaag(): Promise<number> {
  const { data, error } = await db().rpc("jeugd_mails_vandaag");
  if (error) throw new Error(`Mails vandaag: ${error.message}`);
  return Number(data ?? 0);
}

export type PloegPlan = { mails: ClubMailPlan[]; zonderAdres: string[]; spelers: number };

/** Welke mails een ploeg nog nodig heeft. */
export async function planVoorPloeg(
  r: Ronde,
  ploegId: string,
  ploegKort: string | undefined,
  basis: string,
  al: MailRij[],
  enkelSpeler?: string,
): Promise<PloegPlan> {
  const [evals, { data, error }, { data: ploegRijen, error: ploegFout }] = await Promise.all([
    evaluatiesVanRonde(r.id, ploegId),
    db().from("jeugd_spelers").select(SPELER_VELDEN).contains("ploegen", [ploegId]).range(0, 4999),
    db().from("jeugd_ploegen").select("id, volgorde").eq("actief", true),
  ]);
  if (error) throw new Error(`Spelers: ${error.message}`);
  if (ploegFout) throw new Error(`Ploegen: ${ploegFout.message}`);
  const volgorde = new Map((ploegRijen ?? []).map((p) => [p.id as string, p.volgorde as number]));
  // Zelfde regel als Mijn KWS: de jongste actieve ploeg van de speler bepaalt of hij zelf meedoet.
  const zelf = (s: Speler) => doetZelfMee(jongsteU(s.ploegen.map((p) => volgorde.get(p)).filter((v): v is number => v !== undefined)));
  const spelers = new Map((data ?? []).map((rij) => { const s = metContacten(rij); return [s.id, s] as const; }));
  const verstuurd = new Set(al.filter((m) => m.status !== "fout").map((m) => `${m.speler_id}|${m.adres}`));
  const perSpeler = new Map<string, { speler?: string; ouders?: string; perOuder?: Map<string, string>; groep?: string }>();
  for (const e of evals) {
    if ((e.rol !== "speler" && e.rol !== "ouders") || !e.token) continue;
    if (enkelSpeler && e.speler_id !== enkelSpeler) continue;
    const x = perSpeler.get(e.speler_id) ?? {};
    const link = `${basis}/evaluatie/${e.token}`;
    // Apart invullen: elke ouder zijn eigen link.
    if (e.rol === "ouders" && e.ouder) x.perOuder = (x.perOuder ?? new Map()).set(e.ouder, link);
    else x[e.rol] = link;
    x.groep = e.groep;
    perSpeler.set(e.speler_id, x);
  }
  const mails: ClubMailPlan[] = [];
  const zonderAdres: string[] = [];
  for (const [sid, l] of perSpeler) {
    const s: Speler | undefined = spelers.get(sid);
    if (!s) continue;
    const plan = planVoorSpeler({
      spelerId: sid,
      voornaam: s.voornaam,
      email: s.email,
      zelf: zelf(s),
      ouders: s.ouders.map((o) => ({ naam: o.naam || "ouder", email: o.email })),
      groep: (l.groep as ClubMailPlan["groep"]) ?? groepVanPloeg(ploegKort),
      gesprek: gesprekVoor(r, sid),
      spelerLink: l.speler,
      oudersLink: l.perOuder?.size ? undefined : l.ouders,
      oudersLinks: l.perOuder,
      al: verstuurd,
    });
    mails.push(...plan.mails);
    if (plan.zonderAdres) zonderAdres.push(`${s.voornaam} ${s.achternaam}`);
  }
  mails.sort((a, b) => a.voornaam.localeCompare(b.voornaam, "nl"));
  zonderAdres.sort((a, b) => a.localeCompare(b, "nl"));
  return { mails, zonderAdres, spelers: perSpeler.size };
}

export type VerstuurResultaat = { ok: boolean; bericht: string };

/**
 * Verstuurt alle openstaande mails van één ploeg in één keer, of niets. Met
 * enkelSpeler enkel die van één speler (bv. de tweede ouder die een eigen link
 * krijgt nadat de ouders apart zijn gaan invullen).
 */
export async function verstuurPloeg(o: {
  r: Ronde;
  ploegId: string;
  ploegKort: string;
  basis: string;
  tot: string;
  door: string;
  enkelSpeler?: string;
}): Promise<VerstuurResultaat> {
  const sleutel = process.env.RESEND_API_KEY;
  if (!sleutel) return { ok: false, bericht: "RESEND_API_KEY ontbreekt: er kan niets verstuurd worden." };
  const test = testAdres();
  if (isDemo(o.ploegId) && !test) return { ok: false, bericht: "Dit is een demoploeg: daar vertrekken geen echte mails." };

  await zorgVoorEvaluaties(o.r, o.ploegId, o.enkelSpeler);
  const al = await mailsVanRonde(o.r.id);
  const plan = await planVoorPloeg(o.r, o.ploegId, o.ploegKort, o.basis, al, o.enkelSpeler);
  if (!plan.mails.length) {
    return {
      ok: true,
      bericht: plan.zonderAdres.length
        ? `Niets meer te versturen voor ${o.ploegKort}. Zonder mailadres: ${plan.zonderAdres.join(", ")}.`
        : `Iedereen van ${o.ploegKort} kreeg zijn mail al.`,
    };
  }
  if (plan.mails.length > MAILS_PER_DAG) {
    return { ok: false, bericht: `${o.ploegKort} heeft ${plan.mails.length} mails nodig, meer dan de ${MAILS_PER_DAG} per dag. Vraag Jochen om dit op te lossen.` };
  }

  const c: ClubMailContext = { ploeg: o.ploegKort, ronde: o.r.naam, tot: o.tot, basis: o.basis, vertrouwelijk: true };
  const uit = await verstuurReeks({
    rondeId: o.r.id,
    ploegId: o.ploegId,
    door: o.door,
    soort: "evaluatie",
    stukken: plan.mails.map((m) => ({ spelerId: m.spelerId, adres: m.adres, links: Object.keys(m.links), ...maakClubMail(m, c) })),
    vol: (vrij) =>
      `Niets verstuurd voor ${o.ploegKort}: deze ploeg heeft ${plan.mails.length} mails nodig en vandaag zijn er nog maar ${vrij} van de ${MAILS_PER_DAG} vrij. Alle mails van een ploeg vertrekken samen, dus probeer het morgen opnieuw. De teller begint elke nacht opnieuw (om 1 u, in de zomer om 2 u).`,
    mislukt: (fout) => `Niets verstuurd voor ${o.ploegKort}: ${fout}`,
  });
  if (!uit.ok) return uit;

  // Ook een melding op de gsm voor wie die in Mijn KWS aanzette.
  if (!test) {
    const spelers = [...new Set(plan.mails.map((m) => m.spelerId))];
    after(async () => {
      for (const id of spelers) await meldOverSpeler(id, `evaluatie:${o.r.id}:${id}`, MELDINGEN.evaluatie(id, o.r.naam));
    });
  }
  const extra = plan.zonderAdres.length ? ` Zonder mailadres: ${plan.zonderAdres.join(", ")}.` : "";
  return {
    ok: true,
    bericht: `${plan.mails.length} ${plan.mails.length === 1 ? "mail" : "mails"} verstuurd voor ${o.ploegKort}${test ? ` (testmodus: alles naar ${test})` : ""}.${extra}`,
  };
}

/**
 * Een reeks mails in één keer: eerst plaats reserveren binnen het daglimiet
 * (jeugd_mail_reserveer, ook als twee mensen tegelijk drukken), dan alles
 * samen via Resend. Lukt het versturen niet, dan staan de rijen op "fout".
 * In testmodus gaat alles naar het testadres en krijgen de rijen "test:".
 */
export async function verstuurReeks(o: {
  rondeId: string;
  ploegId: string;
  door: string;
  /** Voor de Idempotency-Key van Resend. */
  soort: string;
  stukken: { spelerId: string; adres: string; links: string[]; onderwerp: string; html: string; tekst: string }[];
  vol: (vrij: number) => string;
  mislukt: (fout: string) => string;
}): Promise<VerstuurResultaat> {
  const sleutel = process.env.RESEND_API_KEY;
  if (!sleutel) return { ok: false, bericht: "RESEND_API_KEY ontbreekt: er kan niets verstuurd worden." };
  const test = testAdres();
  const rijen = o.stukken.map((m) => ({
    id: randomUUID(),
    ronde_id: o.rondeId,
    speler_id: m.spelerId,
    ploeg_id: o.ploegId,
    adres: test ? `test:${m.adres}` : m.adres,
    links: m.links,
    door: o.door,
  }));
  const { data: res, error } = await db().rpc("jeugd_mail_reserveer", { p_rijen: rijen, p_max: MAILS_PER_DAG });
  if (error) return { ok: false, bericht: `Versturen mislukt: ${error.message}` };
  const r0 = (Array.isArray(res) ? res[0] : res) as { ok: boolean; vandaag: number } | null;
  if (!r0?.ok) return { ok: false, bericht: o.vol(Math.max(0, MAILS_PER_DAG - (r0?.vandaag ?? MAILS_PER_DAG))) };

  const mails = o.stukken.map((m) => ({
    from: afzender(),
    to: [test ?? m.adres],
    reply_to: CLUB_ADRES,
    subject: test ? `[TEST voor ${m.adres}] ${m.onderwerp}` : m.onderwerp,
    html: m.html,
    text: m.tekst,
  }));
  const ids = rijen.map((r) => r.id);
  try {
    const antwoord = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${sleutel}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `${o.soort}-${ids[0]}`,
      },
      body: JSON.stringify(mails),
    });
    const json = (await antwoord.json().catch(() => null)) as { data?: { id: string }[]; message?: string } | null;
    if (!antwoord.ok || !json?.data) throw new Error(json?.message ?? `Resend antwoordde ${antwoord.status}`);
    await Promise.all(ids.map((id, i) => db().from("jeugd_mails").update({ status: "verstuurd", resend_id: json.data![i]?.id ?? null }).eq("id", id)));
  } catch (e) {
    const fout = e instanceof Error ? e.message : String(e);
    await db().from("jeugd_mails").update({ status: "fout", fout }).in("id", ids);
    return { ok: false, bericht: o.mislukt(fout) };
  }
  return { ok: true, bericht: "" };
}
