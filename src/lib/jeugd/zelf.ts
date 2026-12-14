/**
 * Vanaf welke leeftijd een speler zelf meedoet: een eigen aanmelding in Mijn KWS
 * en een eigen mail voor de evaluatie. Jonger, of zonder eigen adres in Spond,
 * loopt alles via de ouders: zij krijgen dan ook de link voor de evaluatie van
 * de speler.
 *
 * De leeftijd is die van de jongste ploeg van de speler, zodat Mijn KWS en de
 * evaluatiemails altijd dezelfde regel volgen.
 */
export const ZELF_VANAF_U = 15;

/** De U van de jongste ploeg, uit de volgorde van de ploegen. Een ploeg zonder U (volgorde 90 of meer) telt als oud. */
export function jongsteU(volgordes: number[]): number | null {
  if (!volgordes.length) return null;
  const v = Math.min(...volgordes);
  return v >= 90 ? 99 : v;
}

export function doetZelfMee(u: number | null): boolean {
  return u !== null && u >= ZELF_VANAF_U;
}
