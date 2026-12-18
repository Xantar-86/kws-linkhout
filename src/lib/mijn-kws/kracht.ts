/**
 * Koppeling met de stabiliteitstraining (/stabiliteitstraining). Sinds die in
 * de clubsite zelf zit, meldt Mijn KWS de speler rechtstreeks aan (zie
 * src/app/mijn-kws/stabiliteit/[id]/route.ts); er is geen geheim meer nodig.
 */
export function krachtGekoppeld(): boolean {
  return true;
}
