import { db } from "@/lib/supabase";
import { isOpen, rondes, zorgVoorEvaluaties } from "./evaluatie";
import { speler as leesSpeler } from "./gegevens";
import { ouderAdressen } from "./apart";

/**
 * De schakelaar "ouders vullen apart in" zetten (zie lib/jeugd/apart). Enkel
 * de jeugdcoördinator of het bestuur doet dat, op de fiche (beslist door
 * Jochen: niet de ouders zelf).
 *
 * Loopt er een evaluatie, dan krijgt elke ouder meteen een eigen evaluatie.
 * Kwamen de mails van die ploeg al toe, dan staat de mail naar de andere
 * ouder klaar bij de evaluatie van de ploeg, waar de coördinator ze eerst
 * bekijkt en dan verstuurt.
 */

export type ApartUitkomst = { ok: boolean; bericht: string };

export async function zetOudersApart(o: { spelerId: string; aan: boolean; door: string }): Promise<ApartUitkomst> {
  const s = await leesSpeler(o.spelerId);
  if (!s) return { ok: false, bericht: "Speler niet gevonden." };
  if (o.aan && ouderAdressen(s).length < 2) {
    return { ok: false, bericht: "Er staat maar één ouder met een mailadres bij deze speler. Voeg eerst het adres van de andere ouder toe." };
  }
  if (Boolean(s.ouders_apart) === o.aan) return { ok: true, bericht: o.aan ? "De ouders vullen al apart in." : "De ouders vullen al samen in." };

  const { error } = await db()
    .from("jeugd_spelers")
    .update({ ouders_apart: o.aan ? { door: o.door, op: new Date().toISOString() } : null })
    .eq("id", s.id);
  if (error) return { ok: false, bericht: `Bewaren mislukt: ${error.message}` };
  if (!o.aan) {
    return { ok: true, bericht: "Uitgezet. Wat al apart klaarstond, blijft apart; vanaf de volgende evaluatie vullen de ouders weer samen in." };
  }

  // Lopende evaluaties van zijn ploegen: elke ouder meteen een eigen evaluatie.
  const open = (await rondes()).filter((r) => isOpen(r) && r.ploegen.some((p) => s.ploegen.includes(p)));
  const klaar: string[] = [];
  for (const r of open) {
    await zorgVoorEvaluaties(r, undefined, s.id);
    // Kreeg deze speler voor deze ronde al een evaluatiemail? Anders vertrekt alles samen met de ploeg.
    const { count } = await db()
      .from("jeugd_mails")
      .select("id", { count: "exact", head: true })
      .eq("ronde_id", r.id)
      .eq("speler_id", s.id)
      .eq("status", "verstuurd")
      .not("adres", "like", "test:%")
      .contains("links", ["ouders"]);
    if (count) klaar.push(r.naam);
  }
  if (klaar.length) {
    return {
      ok: true,
      bericht: `Aangezet. De mail naar de andere ouder staat klaar bij "${klaar.join('", "')}": bekijk en verstuur ze daar bij de ploeg.`,
    };
  }
  return { ok: true, bericht: "Aangezet. Bij de volgende evaluatie krijgt elke ouder een eigen mail." };
}
