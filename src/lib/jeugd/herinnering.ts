import { db } from "@/lib/supabase";
import { SPELER_VELDEN, metContacten, type Speler } from "./gegevens";
import { evaluatiesVanRonde, type Evaluatie, type Ronde } from "./evaluatie";
import { groepVanPloeg } from "./vragen";
import { isDemo } from "./demo";
import { doetZelfMee, jongsteU } from "./zelf";
import { isApart, normaalAdres, ouderAdressen, voornaamVoorAanhef } from "./apart";
import { MAILS_PER_DAG, maakHerinneringMail, type Groep, type HerinneringPlan } from "./clubmail";
import { testAdres, verstuurReeks, type VerstuurResultaat } from "./clubmail-versturen";

/**
 * Herinneringen voor de evaluatie van de speler en de vragen voor de ouders.
 *
 * Enkel wie de evaluatiemail al kreeg en nog iets open heeft, krijgt er een,
 * op hetzelfde adres en met enkel de links die nog niet verstuurd zijn. Wie
 * de laatste 20 uur al een herinnering of de uitnodiging zelf kreeg, wordt
 * overgeslagen (zo vertrekt er bij twee keer drukken niets dubbel, en krijgt een
 * nieuw adres niet meteen na de uitnodiging al een herinnering).
 *
 * De herinnering voor de vragenlijst van de speler gaat altijd naar de ouders,
 * ook als de speler de uitnodiging zelf kreeg: veel spelers lezen hun mail
 * niet. Naar de ouders die al een mail over deze speler kregen, anders naar
 * de eerste ouder met een adres (apart invullend: elke ouder). Zonder
 * ouderadres blijft ze bij de speler.
 *
 * De rijen in jeugd_mails krijgen "herinnering" bij de links: zo tellen ze
 * mee voor het daglimiet, maar niet als uitnodiging (zie mailsVanRonde).
 * In testmodus (EVALUATIE_MAIL_TEST) gelden de testrijen als verstuurd.
 */

const RUST_UREN = 20;

export type HerinneringOverzicht = {
  mails: HerinneringPlan[];
  /** Hoeveel adressen de evaluatiemail kregen. */
  uitgenodigd: number;
  /** Adressen met iets open die de laatste 20 uur al een herinnering of de uitnodiging kregen. */
  netHerinnerd: number;
  /** Wanneer de laatste herinnering voor deze ploeg vertrok. */
  laatste: string | null;
};

type MailRij = { speler_id: string; adres: string; links: string[] | null; aangemaakt: string };

export async function herinneringPlan(r: Ronde, ploegId: string, ploegKort: string | undefined, basis: string): Promise<HerinneringOverzicht> {
  const test = testAdres();
  const evals = await evaluatiesVanRonde(r.id, ploegId);
  const spelerIds = [...new Set(evals.map((e) => e.speler_id))];
  if (!spelerIds.length) return { mails: [], uitgenodigd: 0, netHerinnerd: 0, laatste: null };

  const [{ data: mailData, error }, { data: spelersData, error: spelerFout }, { data: ploegRijen }] = await Promise.all([
    db()
      .from("jeugd_mails")
      .select("speler_id, adres, links, aangemaakt")
      .eq("ronde_id", r.id)
      .eq("status", "verstuurd")
      .in("speler_id", spelerIds)
      .order("aangemaakt")
      .range(0, 9999),
    db().from("jeugd_spelers").select(SPELER_VELDEN).in("id", spelerIds).range(0, 4999),
    db().from("jeugd_ploegen").select("id, volgorde").eq("actief", true),
  ]);
  if (error) throw new Error(`Mails: ${error.message}`);
  if (spelerFout) throw new Error(`Spelers: ${spelerFout.message}`);
  const spelers = new Map((spelersData ?? []).map((rij) => { const s = metContacten(rij); return [s.id, s] as const; }));
  const volgorde = new Map((ploegRijen ?? []).map((p) => [p.id as string, p.volgorde as number]));
  const zelf = (s: Speler) => doetZelfMee(jongsteU(s.ploegen.map((p) => volgorde.get(p)).filter((v): v is number => v !== undefined)));

  // In testmodus gelden de testrijen, anders de echte.
  const echtAdres = (a: string) => (test ? (a.startsWith("test:") ? a.slice(5) : null) : a.startsWith("test:") ? null : a);

  const uitnodigingen = new Map<string, { spelerId: string; adres: string; links: Set<string>; laatst: string }>();
  const herinnerd = new Map<string, string>();
  let laatste: string | null = null;
  for (const m of (mailData ?? []) as MailRij[]) {
    const a = echtAdres(m.adres)?.toLowerCase();
    if (!a) continue;
    const links = m.links ?? [];
    const sleutel = `${m.speler_id}|${a}`;
    if (links.includes("herinnering")) {
      herinnerd.set(sleutel, m.aangemaakt);
      if (!laatste || m.aangemaakt > laatste) laatste = m.aangemaakt;
      continue;
    }
    if (links.some((l) => l === "antwoord" || l === "verslag" || l === "gesprek")) continue;
    const u = uitnodigingen.get(sleutel) ?? { spelerId: m.speler_id, adres: a, links: new Set<string>(), laatst: m.aangemaakt };
    for (const l of links) if (l === "speler" || l === "ouders") u.links.add(l);
    if (m.aangemaakt > u.laatst) u.laatst = m.aangemaakt;
    uitnodigingen.set(sleutel, u);
  }

  const uitgenodigd = uitnodigingen.size;
  // De link van de speler naar de ouders in plaats van naar de speler zelf.
  for (const [sleutel, u] of [...uitnodigingen]) {
    if (!u.links.has("speler")) continue;
    const s = spelers.get(u.spelerId);
    if (!s) continue;
    const ouders = ouderAdressen(s);
    if (!ouders.length || ouders.some((o) => o.adres === u.adres)) continue;
    u.links.delete("speler");
    if (!u.links.size) uitnodigingen.delete(sleutel);
    const alGemaild = ouders.filter((o) => uitnodigingen.has(`${u.spelerId}|${o.adres}`));
    const naar = alGemaild.length ? alGemaild : isApart(s) ? ouders : ouders.slice(0, 1);
    for (const o of naar) {
      const k = `${u.spelerId}|${o.adres}`;
      const doel = uitnodigingen.get(k) ?? { spelerId: u.spelerId, adres: o.adres, links: new Set<string>(), laatst: u.laatst };
      doel.links.add("speler");
      uitnodigingen.set(k, doel);
    }
  }

  const perSpeler = new Map<string, Evaluatie[]>();
  for (const e of evals) perSpeler.set(e.speler_id, [...(perSpeler.get(e.speler_id) ?? []), e]);
  const open = (e: Evaluatie | undefined) => (e && !e.ingediend && e.token ? `${basis}/evaluatie/${e.token}` : undefined);
  const grens = new Date(Date.now() - RUST_UREN * 3600_000).toISOString();

  const mails: HerinneringPlan[] = [];
  let netHerinnerd = 0;
  for (const [sleutel, u] of uitnodigingen) {
    const s = spelers.get(u.spelerId);
    const lijst = perSpeler.get(u.spelerId);
    if (!s || !lijst) continue;
    // De trainer sloot de evaluatie af zonder invullen (bv. lange blessure): geen herinneringen meer.
    if (lijst.some((e) => e.rol === "trainer" && e.niet_ingevuld_op)) continue;
    const eigen = lijst.find((e) => e.rol === "speler");
    const oudersRijen = lijst.filter((e) => e.rol === "ouders");
    // Apart invullende ouders: de rij van deze ouder. Anders de gedeelde rij.
    const apart = oudersRijen.some((e) => e.ouder);
    const vanOuder = apart ? oudersRijen.find((e) => e.ouder === u.adres) : oudersRijen.find((e) => !e.ouder);
    const links = {
      speler: u.links.has("speler") ? open(eigen) : undefined,
      ouders: u.links.has("ouders") ? open(vanOuder) : undefined,
    };
    if (!links.speler && !links.ouders) continue;
    // Rust na de laatste herinnering, maar ook na de uitnodiging zelf.
    const net = herinnerd.get(sleutel);
    if ((net && net > grens) || u.laatst > grens) {
      netHerinnerd++;
      continue;
    }
    const ouder = ouderAdressen(s).find((o) => o.adres === u.adres);
    const naarSpeler = !ouder && zelf(s) && normaalAdres(s.email) === u.adres;
    mails.push({
      spelerId: s.id,
      voornaam: s.voornaam,
      adres: u.adres,
      aan: naarSpeler ? s.voornaam : voornaamVoorAanhef(ouder?.naam),
      naarSpeler,
      groep: ((eigen ?? vanOuder)?.groep as Groep | undefined) ?? groepVanPloeg(ploegKort),
      links,
      apart,
    });
  }
  mails.sort((a, b) => a.voornaam.localeCompare(b.voornaam, "nl") || a.adres.localeCompare(b.adres));
  return { mails, uitgenodigd, netHerinnerd, laatste };
}

/** De herinneringen zoals ze zouden vertrekken, voor het voorbeeld. */
export function herinneringMails(mails: HerinneringPlan[], c: { ploeg: string; ronde: string; tot: string; basis: string }) {
  return mails.map((m) => ({ m, ...maakHerinneringMail(m, c) }));
}

export async function verstuurHerinneringen(o: {
  r: Ronde;
  ploegId: string;
  ploegKort: string;
  basis: string;
  tot: string;
  door: string;
}): Promise<VerstuurResultaat> {
  const test = testAdres();
  if (isDemo(o.ploegId) && !test) return { ok: false, bericht: "Dit is een demoploeg: daar vertrekken geen echte mails." };
  const plan = await herinneringPlan(o.r, o.ploegId, o.ploegKort, o.basis);
  if (!plan.mails.length) return { ok: true, bericht: `Er moet niemand van ${o.ploegKort} herinnerd worden.` };
  if (plan.mails.length > MAILS_PER_DAG) {
    return { ok: false, bericht: `${o.ploegKort} heeft ${plan.mails.length} herinneringen nodig, meer dan de ${MAILS_PER_DAG} per dag. Vraag Jochen om dit op te lossen.` };
  }
  const c = { ploeg: o.ploegKort, ronde: o.r.naam, tot: o.tot, basis: o.basis };
  const uit = await verstuurReeks({
    rondeId: o.r.id,
    ploegId: o.ploegId,
    door: o.door,
    soort: "herinnering",
    stukken: herinneringMails(plan.mails, c).map(({ m, onderwerp, html, tekst }) => ({
      spelerId: m.spelerId,
      adres: m.adres,
      links: [...Object.keys(m.links).filter((k) => m.links[k as keyof typeof m.links]), "herinnering"],
      onderwerp,
      html,
      tekst,
    })),
    vol: (vrij) =>
      `Niets verstuurd: ${o.ploegKort} heeft ${plan.mails.length} herinneringen nodig en vandaag zijn er nog maar ${vrij} van de ${MAILS_PER_DAG} vrij. Probeer het morgen opnieuw.`,
    mislukt: (fout) => `Niets verstuurd voor ${o.ploegKort}: ${fout}`,
  });
  if (!uit.ok) return uit;
  return {
    ok: true,
    bericht: `${plan.mails.length} ${plan.mails.length === 1 ? "herinnering" : "herinneringen"} verstuurd voor ${o.ploegKort}${test ? ` (testmodus: alles naar ${test})` : ""}.`,
  };
}
