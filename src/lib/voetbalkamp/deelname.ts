import { databaseBeschikbaar, db } from "@/lib/supabase";
import type { KampInschrijving } from "./kamp";

/**
 * Wie deed mee aan een kamp? Nodig voor het attest van de mutualiteit: dat
 * krijgt enkel wie ingeschreven was en betaalde.
 *
 * De inschrijving komt van een publiek formulier, zonder koppeling aan het
 * spelersbestand. We zoeken de speler dus op naam: voornaam en familienaam,
 * of voornaam en geboortedatum (een familienaam wordt al eens anders
 * geschreven). Hoofdletters, accenten, spaties en streepjes tellen niet mee.
 */

const TABEL = "voetbalkamp_inschrijvingen";

const gelijk = (t: string | null | undefined) =>
  (t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");

type Wie = { voornaam: string; achternaam: string; geboortedatum: string | null };

export function zelfdeSpeler(i: Pick<KampInschrijving, "voornaam" | "naam" | "geboortedatum">, s: Wie): boolean {
  const voornaam = gelijk(i.voornaam);
  if (!voornaam || voornaam !== gelijk(s.voornaam)) return false;
  if (gelijk(i.naam) && gelijk(i.naam) === gelijk(s.achternaam)) return true;
  return Boolean(s.geboortedatum && i.geboortedatum && s.geboortedatum.slice(0, 10) === i.geboortedatum);
}

/** De betaalde inschrijvingen van een kamp. */
export async function deelnemers(kamp: string): Promise<KampInschrijving[]> {
  if (!databaseBeschikbaar() || !kamp) return [];
  const { data, error } = await db().from(TABEL).select("gegevens").eq("kamp", kamp).range(0, 4999);
  if (error) {
    console.error("[voetbalkamp] deelnemers lezen mislukt:", error.message);
    return [];
  }
  return (data ?? []).map((r) => r.gegevens as KampInschrijving).filter((i) => i.betaald);
}

/** De kampen (ids) uit de lijst waaraan deze speler deelnam. */
export async function kampenVan(kampen: string[], s: Wie): Promise<Set<string>> {
  const uniek = [...new Set(kampen.filter(Boolean))];
  const lijsten = await Promise.all(uniek.map((k) => deelnemers(k)));
  return new Set(uniek.filter((_, n) => lijsten[n].some((i) => zelfdeSpeler(i, s))));
}
