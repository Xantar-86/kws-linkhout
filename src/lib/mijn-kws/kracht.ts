import { createHmac, randomBytes } from "node:crypto";
import type { MijnSpeler } from "./toegang";

/**
 * Koppeling met de stabiliteitstraining (apps/kracht-app, op
 * /stabiliteitstraining). Wie in Mijn KWS is aangemeld, krijgt een kort geldig,
 * ondertekend bewijs mee: "dit is speler X uit Spond". De stabiliteitstraining
 * controleert het met hetzelfde geheim en meldt die speler aan zonder naam en
 * pincode. Elk bewijs werkt één keer en twee minuten lang.
 *
 * KRACHT_KOPPEL_GEHEIM: hetzelfde geheim bij beide apps (minstens 32 tekens).
 * KRACHT_KOPPEL_URL: waar de stabiliteitstraining staat; standaard
 * /stabiliteitstraining op deze site (lokaal bv. http://localhost:3011/stabiliteitstraining).
 */

const GELDIG_SEC = 120;

export function krachtGekoppeld(): boolean {
  return (process.env.KRACHT_KOPPEL_GEHEIM ?? "").length >= 32;
}

/** De ploegnamen zoals de stabiliteitstraining ze kan kennen: "U05" en "U5". */
function ploegNamen(m: MijnSpeler): string[] {
  const namen = new Set<string>();
  for (const p of m.ploegen) {
    namen.add(p.kort);
    namen.add(p.kort.replace(/^U0(\d)/i, "U$1"));
  }
  return [...namen];
}

/** Het adres dat de speler aangemeld in de stabiliteitstraining binnenbrengt. */
export function krachtKoppelAdres(m: MijnSpeler): string | null {
  const geheim = process.env.KRACHT_KOPPEL_GEHEIM;
  if (!geheim || geheim.length < 32) return null;
  const inhoud = Buffer.from(
    JSON.stringify({
      v: 1,
      s: m.speler.id,
      n: `${m.speler.voornaam} ${m.speler.achternaam}`.trim(),
      p: ploegNamen(m),
      exp: Math.floor(Date.now() / 1000) + GELDIG_SEC,
      j: randomBytes(16).toString("base64url"),
    }),
  ).toString("base64url");
  const handtekening = createHmac("sha256", geheim).update(inhoud).digest("base64url");
  const basis = (process.env.KRACHT_KOPPEL_URL || "/stabiliteitstraining").replace(/\/$/, "");
  return `${basis}/api/koppel?t=${inhoud}.${handtekening}`;
}
