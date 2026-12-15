import { db } from "@/lib/supabase";
import { isOpen, rondes, zorgVoorEvaluaties } from "./evaluatie";
import { speler as leesSpeler } from "./gegevens";
import { ouderAdressen } from "./apart";
import { verstuurPloeg } from "./clubmail-versturen";

/**
 * De schakelaar "ouders vullen apart in" zetten (zie lib/jeugd/apart).
 *
 * Aanzetten kan door de coördinator (op de fiche) en door een ouder zelf in
 * Mijn KWS, zonder uitleg. Uitzetten kan enkel de coördinator: zo kan de ene
 * ouder het niet ongedaan maken voor de andere.
 *
 * Loopt er een evaluatie, dan krijgt elke ouder meteen een eigen evaluatie.
 * Kwamen de mails van die ploeg al toe, dan:
 * - zet een ouder de schakelaar zelf, dan vertrekt de mail naar de andere
 *   ouder meteen (er is niemand van de club om ze eerst te bekijken);
 * - zet de coördinator hem, dan staat de mail klaar bij de evaluatie van de
 *   ploeg, waar hij ze eerst bekijkt en dan verstuurt.
 */

export type ApartUitkomst = { ok: boolean; bericht: string };

function datumLang(iso: string): string {
  return new Date(iso).toLocaleDateString("nl-BE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Brussels" });
}

export async function zetOudersApart(o: { spelerId: string; aan: boolean; door: string; basis: string; meteenMailen: boolean }): Promise<ApartUitkomst> {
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
  const verstuurd: string[] = [];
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
    if (!count) continue;
    if (!o.meteenMailen) {
      klaar.push(r.naam);
      continue;
    }
    const ploegId = r.ploegen.find((p) => s.ploegen.includes(p))!;
    const { data: p } = await db().from("jeugd_ploegen").select("kort").eq("id", ploegId).maybeSingle();
    const uit = await verstuurPloeg({
      r,
      ploegId,
      ploegKort: (p?.kort as string | undefined) ?? "Ploeg",
      basis: o.basis,
      tot: datumLang(r.open_tot),
      door: o.door,
      enkelSpeler: s.id,
    });
    if (!uit.ok) console.error("Apart invullen, mail naar de andere ouder:", uit.bericht);
    else verstuurd.push(r.naam);
  }
  if (verstuurd.length) return { ok: true, bericht: "Aangezet. De andere ouder kreeg meteen een eigen mail met een eigen link." };
  if (klaar.length) {
    return {
      ok: true,
      bericht: `Aangezet. De mail naar de andere ouder staat klaar bij "${klaar.join('", "')}": bekijk en verstuur ze daar bij de ploeg.`,
    };
  }
  return { ok: true, bericht: "Aangezet. Bij de volgende evaluatie krijgt elke ouder een eigen mail." };
}
