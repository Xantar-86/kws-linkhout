/**
 * Beelden die we zelf al klein en als webp aanmaken (scripts/maak-spelerfotos.mjs)
 * hoeven niet nog eens door de beeldoptimalisatie van Vercel. Dat spaart de
 * maandelijkse hoeveelheid beeldbewerkingen, en een nieuwe of hernoemde foto
 * verschijnt ook als die hoeveelheid op is (dan antwoordt Vercel met 402).
 *
 * Gebruik: <Image src={x} unoptimized={alKlaar(x)} ... />
 */
export function alKlaar(src: string | null | undefined): boolean {
  return Boolean(src?.startsWith("/images/spelers/"));
}
