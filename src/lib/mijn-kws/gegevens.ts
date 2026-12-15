import { aanwezigheid, periodes, procent, type Aanwezigheid } from "@/lib/jeugd/gegevens";
import { evaluatiesVanSpeler, isOpen, type Evaluatie, type Ronde } from "@/lib/jeugd/evaluatie";
import { linkToken, toestemmingenVanSpeler, type Toestemming } from "@/lib/jeugd/toestemming";
import type { MijnSpeler } from "./toegang";

/**
 * Wat Mijn KWS van een speler toont. Bewust beperkt: enkel aanwezigheden, de
 * verslagen die de trainer vrijgaf en de toestemming voor beeldmateriaal.
 * Notities en het vertrouwelijke vak voor de coördinator komen hier nooit. De
 * aandachtspunten ziet enkel een ouder, omdat die ze zelf invult (zie de pagina).
 */

export type Verslag = { ronde: Ronde; trainer: Evaluatie; eigen?: Evaluatie };
/**
 * voor: de evaluatie van de speler, of de vragen voor de ouders.
 * meekijken: een ouder bij de evaluatie van een speler die ze zelf invult (vanaf U15 met eigen adres).
 */
export type OpenEvaluatie = { ronde: Ronde; href: string; ingediend: boolean; voor: "speler" | "ouders"; meekijken: boolean };

export type Overzicht = {
  seizoen: Aanwezigheid | undefined;
  training: number | null;
  wedstrijd: number | null;
  verslagen: Verslag[];
  open: OpenEvaluatie[];
  /** Afgesloten evaluaties die je invulde: blijven te bekijken via dezelfde link. */
  ingevuld: OpenEvaluatie[];
  toestemming: Toestemming | null;
  toestemmingLink: string;
};

/**
 * Een verslag telt als nieuw als het de voorbije 30 dagen zichtbaar werd: bij het
 * vrijgeven, of later, toen de speler zijn eigen evaluatie doorstuurde.
 */
export function isNieuw(v: Verslag): boolean {
  if (!v.trainer.vrijgegeven) return false;
  const zichtbaar = Math.max(new Date(v.trainer.vrijgegeven).getTime(), v.eigen?.ingediend ? new Date(v.eigen.ingediend).getTime() : 0);
  return Date.now() - zichtbaar < 30 * 864e5;
}

/** adres: wie aangemeld is. Vullen de ouders apart in, dan ziet elke ouder enkel zijn eigen vragen. */
export async function overzicht(m: MijnSpeler, adres: string): Promise<Overzicht> {
  const ik = adres.trim().toLowerCase();
  const seizoen = periodes()[0];
  const [aanw, evals, toestemmingen] = await Promise.all([
    aanwezigheid(seizoen.van, seizoen.tot, [m.speler.id]).then((x) => x.get(m.speler.id)),
    evaluatiesVanSpeler(m.speler.id),
    toestemmingenVanSpeler(m.speler.id),
  ]);
  const verslagen: Verslag[] = [];
  const open: OpenEvaluatie[] = [];
  const ingevuld: OpenEvaluatie[] = [];
  for (const x of evals) {
    // Pas zichtbaar als de trainer het vrijgaf én de speler zijn eigen evaluatie doorstuurde.
    if (x.trainer?.ingediend && x.trainer.vrijgegeven && x.speler?.ingediend) verslagen.push({ ronde: x.ronde, trainer: x.trainer, eigen: x.speler });
    if (x.ronde.status !== "verstuurd") continue;
    // Een speler ziet enkel zijn eigen evaluatie. Een ouder ziet altijd beide: de vragen voor de
    // ouders en de evaluatie van de speler. Vult de speler die zelf in (vanaf U15 met eigen adres),
    // dan kijkt de ouder mee; anders vult de ouder ze samen met de speler in, net als in de mail.
    const eigenOuders = x.alleOuders.find((e) => e.ouder === ik) ?? x.alleOuders.find((e) => !e.ouder);
    const mijn: [OpenEvaluatie["voor"], Evaluatie | undefined][] = m.rol === "speler" ? [["speler", x.speler]] : [["speler", x.speler], ["ouders", eigenOuders]];
    for (const [voor, ev] of mijn) {
      if (!ev?.token) continue;
      const meekijken = m.rol === "ouder" && voor === "speler" && m.zelf;
      const e = { ronde: x.ronde, href: `/evaluatie/${ev.token}`, ingediend: Boolean(ev.ingediend), voor, meekijken };
      if (isOpen(x.ronde)) open.push(e);
      else if (e.ingediend) ingevuld.push(e);
    }
  }
  return {
    seizoen: aanw,
    training: procent(aanw?.training),
    wedstrijd: procent(aanw?.wedstrijd),
    verslagen: verslagen.reverse(),
    open,
    ingevuld: ingevuld.reverse(),
    toestemming: toestemmingen[0] ?? null,
    toestemmingLink: `/toestemming?voor=${linkToken(m.speler.id)}`,
  };
}
