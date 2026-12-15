import type { Speler } from "./gegevens";

/**
 * Gescheiden ouders: elke ouder vult de vragen voor de ouders apart in.
 *
 * Staat de schakelaar aan (jeugd_spelers.ouders_apart) en zijn er minstens
 * twee ouders met een mailadres, dan krijgt elke ouder een eigen evaluatie
 * (jeugd_evaluaties.ouder = zijn adres), een eigen mail en een eigen link.
 * De ouders zien elkaars antwoorden niet, ook niet in Mijn KWS, en ook de
 * berichten van de trainer en de coördinator blijven per ouder. Trainer en
 * coördinator zien alles, met de naam van de ouder erbij.
 *
 * De evaluatie van de speler zelf blijft er één: bij de jongsten gaat die
 * link naar beide ouders ("vul dit één keer samen in").
 */

const GELDIG = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOS = /^(ouder|ouders|mama|papa|moeder|vader|mams|paps)$/i;

export function normaalAdres(e: string | null | undefined): string | null {
  const a = e?.trim().toLowerCase();
  return a && GELDIG.test(a) ? a : null;
}

export type OuderAdres = { adres: string; naam: string };

/** De ouders met een geldig mailadres, elk adres één keer, in de volgorde van de fiche (eerst Spond). */
export function ouderAdressen(s: Pick<Speler, "ouders">): OuderAdres[] {
  const uit = new Map<string, OuderAdres>();
  for (const o of s.ouders) {
    const a = normaalAdres(o.email);
    if (a && !uit.has(a)) uit.set(a, { adres: a, naam: o.naam?.trim() || "Ouder" });
  }
  return [...uit.values()];
}

/** Vullen de ouders van deze speler apart in? Pas met twee ouders met een eigen adres. */
export function isApart(s: Pick<Speler, "ouders" | "ouders_apart">): boolean {
  return Boolean(s.ouders_apart) && ouderAdressen(s).length >= 2;
}

/** De naam van de ouder bij dit adres, zoals op de fiche; anders het adres zelf. */
export function naamVanOuder(s: Pick<Speler, "ouders"> | null | undefined, adres: string | null | undefined): string {
  if (!adres) return "Ouders";
  return ouderAdressen(s ?? { ouders: [] }).find((o) => o.adres === adres)?.naam ?? adres;
}

/** Voornaam voor een aanhef ("Dag Ann,"); leeg bij "Mama", "Ouder", ... */
export function voornaamVoorAanhef(naam: string | null | undefined): string {
  const v = (naam ?? "").trim().split(/\s+/)[0] ?? "";
  return LOS.test(v) ? "" : v;
}
