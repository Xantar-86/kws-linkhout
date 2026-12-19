import { db } from "@/lib/supabase";
import { evaluatiesVanSpeler } from "@/lib/jeugd/evaluatie";
import { vertrouwelijkeTekst } from "@/lib/jeugd/vertrouwelijk";
import { BERICHTEN_PER_DAG, berichtenVanSpelers, berichtenVoor, meldReactie, type Bericht } from "@/lib/jeugd/antwoord";
import { CLUB_ADRES } from "@/lib/jeugd/clubmail";
import type { MijnSpeler } from "./toegang";
import { isApart } from "@/lib/jeugd/apart";

/**
 * Het gesprek met de jeugdcoördinator in Mijn KWS.
 *
 * Twee soorten: de vertrouwelijke opmerkingen die ouders bij een evaluatie
 * schreven (met de antwoorden van de club), en het gesprek dat ze zelf in
 * Mijn KWS beginnen. Enkel de coördinatoren en het bestuur lezen mee, de
 * trainer niet. Spelers vanaf U15 kunnen ook zelf een bericht sturen.
 */

export type Opmerkingsgesprek = { evaluatieId: string; ronde: string; opmerking: string; ingediend: string | null; berichten: Bericht[] };
export type Gesprekken = { opmerkingen: Opmerkingsgesprek[]; eigen: Bericht[] };

/**
 * adres: het mailadres van wie aangemeld is. Vullen de ouders apart in
 * (gescheiden ouders), dan ziet een ouder enkel zijn eigen opmerkingen en de
 * berichten die hij schreef of kreeg, niet die van de andere ouder.
 */
export async function gesprekkenVan(m: MijnSpeler, adres: string): Promise<Gesprekken> {
  const ik = adres.trim().toLowerCase();
  const apart = m.rol === "ouder" && isApart(m.speler);
  const [evals, alle] = await Promise.all([
    m.rol === "ouder" ? evaluatiesVanSpeler(m.speler.id) : Promise.resolve([]),
    berichtenVanSpelers([m.speler.id]).then((x) => x.get(m.speler.id) ?? []),
  ]);
  const eigen = apart
    ? alle.filter((b) => (b.van === "club" ? !b.naar?.length || b.naar.includes(ik) : !b.adres || b.adres === ik))
    : alle;
  const metOpmerking = evals
    .flatMap((x) => x.alleOuders.filter((e) => !e.ouder || e.ouder === ik).map((e) => ({ ronde: x.ronde, e })))
    .filter((x) => x.e.ingediend && vertrouwelijkeTekst(x.e.antwoorden));
  const berichten = await berichtenVoor(metOpmerking.map((x) => x.e!.id));
  return {
    opmerkingen: metOpmerking
      .map((x) => ({
        evaluatieId: x.e!.id,
        ronde: x.ronde.naam,
        opmerking: vertrouwelijkeTekst(x.e!.antwoorden),
        ingediend: x.e!.ingediend ?? null,
        berichten: berichten.get(x.e!.id) ?? [],
      }))
      .reverse(),
    eigen,
  };
}

/** Is er een antwoord van de club dat nieuwer is dan het laatste bericht van de ouders (de voorbije 30 dagen)? */
export function nieuwAntwoord(g: Gesprekken): boolean {
  const alle = [...g.eigen, ...g.opmerkingen.flatMap((o) => o.berichten)].sort((a, b) => a.aangemaakt.localeCompare(b.aangemaakt));
  const laatste = alle.at(-1);
  return Boolean(laatste && laatste.van === "club" && Date.now() - Date.parse(laatste.aangemaakt) < 30 * 864e5);
}

export type Resultaat = { ok: boolean; bericht: string };

/**
 * Een bericht van ouders (of de speler zelf) naar de club. Met evaluatieId is
 * het een reactie op een opmerking; die gaat dan weer open. De coördinatoren
 * krijgen een melding.
 */
export async function stuurNaarClub(o: { m: MijnSpeler; adres: string; tekst: string; naam: string | null; evaluatieId?: string; basis: string }): Promise<Resultaat> {
  const sinds = new Date(Date.now() - 864e5).toISOString();
  const g = await gesprekkenVan(o.m, o.adres);
  const recent = [...g.eigen, ...g.opmerkingen.flatMap((x) => x.berichten)].filter((b) => b.van === "ouders" && b.aangemaakt >= sinds).length;
  if (recent >= BERICHTEN_PER_DAG)
    return { ok: false, bericht: `Je stuurde vandaag al ${BERICHTEN_PER_DAG} berichten. Probeer het morgen opnieuw of mail naar ${CLUB_ADRES}.` };

  let ronde = "Mijn KWS";
  if (o.evaluatieId) {
    const opm = g.opmerkingen.find((x) => x.evaluatieId === o.evaluatieId);
    if (!opm) return { ok: false, bericht: "Dit gesprek hoort niet bij deze speler." };
    ronde = opm.ronde;
  }
  const { error } = await db()
    .from("jeugd_berichten")
    .insert(
      o.evaluatieId
        ? { evaluatie_id: o.evaluatieId, van: "ouders", tekst: o.tekst, door: o.naam, adres: o.adres.trim().toLowerCase() }
        : { speler_id: o.m.speler.id, van: "ouders", tekst: o.tekst, door: o.naam, adres: o.adres.trim().toLowerCase() },
    );
  if (error) return { ok: false, bericht: "Bewaren mislukt. Probeer het later opnieuw." };
  if (o.evaluatieId)
    await db().from("jeugd_evaluaties").update({ vertrouwelijk_afgehandeld: null, vertrouwelijk_afgehandeld_door: null }).eq("id", o.evaluatieId);
  await meldReactie({
    spelerId: o.m.speler.id,
    voornaam: o.m.speler.voornaam,
    ploeg: o.m.ploegen.map((p) => p.kort).join(", "),
    ronde,
    tekst: o.tekst,
    naam: o.naam,
    basis: o.basis,
    nieuw: !o.evaluatieId,
    ploegIds: o.m.ploegen.map((p) => p.id),
  });
  return { ok: true, bericht: "Verstuurd. De jeugdcoördinatoren krijgen een melding en antwoorden zo snel mogelijk." };
}
