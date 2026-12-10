import { db } from "@/lib/supabase";
import { CLUB_ADRES } from "@/lib/jeugd/clubmail";
import { clubMail } from "./clubmail";

/**
 * Vrijwilligers: ouders (en spelers) bieden zich aan om te helpen, voor een
 * evenement uit de clubagenda of gewoon "als er iets is". Elke aanmelding
 * gaat per mail naar info@ en komt in profiel_vrijwilligers, zodat het
 * bestuur een lijst heeft.
 */

/** Algemene taken; de club verdeelt zelf. */
export const TAKEN = ["Opbouw", "Bar of kantine", "Keuken", "Kassa of inschrijvingen", "Afbraak en opruimen", "Waar nodig"] as const;
export const PER_DAG = 5;

export async function aanmeldingenVandaag(accountId: string): Promise<number> {
  const { count } = await db()
    .from("profiel_vrijwilligers")
    .select("id", { count: "exact", head: true })
    .eq("account_id", accountId)
    .gte("aangemaakt", new Date(Date.now() - 864e5).toISOString());
  return count ?? 0;
}

export async function bewaarVrijwilliger(v: {
  account_id: string;
  naam: string;
  email: string;
  telefoon: string | null;
  evenement: string | null;
  taken: string[];
  opmerking: string | null;
  kinderen: string[];
}): Promise<{ ok: boolean; fout?: string }> {
  const { kinderen, ...rij } = v;
  const { error } = await db().from("profiel_vrijwilligers").insert(rij);
  if (error) return { ok: false, fout: "Bewaren lukte niet. Probeer het opnieuw." };
  const mail = await clubMail({
    onderwerp: v.evenement ? `Vrijwilliger voor ${v.evenement}: ${v.naam}` : `Nieuwe vrijwilliger: ${v.naam}`,
    uitleg: "Aangemeld via Mijn KWS. Antwoorden op deze mail gaat rechtstreeks naar de vrijwilliger.",
    regels: [
      ["Naam", v.naam],
      ["E-mail", v.email],
      ["Telefoon", v.telefoon ?? "-"],
      ["Evenement", v.evenement ?? "Algemeen, als er iets is"],
      ["Wil helpen bij", v.taken.length ? v.taken.join(", ") : "-"],
      ["Opmerking", v.opmerking ?? "-"],
      ["Ouder of speler van", kinderen.length ? kinderen.join(", ") : "-"],
    ],
    naar: [CLUB_ADRES],
    sleutel: "vrijwilliger",
    antwoordAan: v.email,
    nietVerstuurd: "Je aanmelding is bewaard. De club kan vandaag geen mails meer versturen, maar ziet ze in de lijst.",
  });
  return mail.ok ? { ok: true } : { ok: true, fout: mail.fout };
}
