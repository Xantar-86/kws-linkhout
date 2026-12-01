/**
 * De demoploegen (ids "DEMO-...") met verzonnen spelers voor de handleiding.
 * Ze staan in dezelfde database als de echte gegevens, maar zijn enkel
 * zichtbaar waar TOON_DEMO=1 staat (lokaal). Op de live site zie je ze niet.
 */
export const TOON_DEMO = process.env.TOON_DEMO === "1";

export function isDemo(id: string | null | undefined): boolean {
  return Boolean(id?.startsWith("DEMO-"));
}

/** Een evaluatieronde die enkel over demoploegen gaat. */
export function isDemoRonde(r: { ploegen: string[] }): boolean {
  return r.ploegen.length > 0 && r.ploegen.every(isDemo);
}

/** Het account van de demotrainer. */
export function isDemoGebruiker(g: { email?: string | null }): boolean {
  return Boolean(g.email?.endsWith("@voorbeeld.invalid"));
}
