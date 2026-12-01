"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { BEHEER_PAD, wachtwoordKlopt, wisBeheerSessie, zetBeheerSessie } from "@/lib/jeugd/toegang";

type Staat = { fout?: string; ok?: string } | null;

/**
 * Aanmelden op "Alles online": hetzelfde account als het spelersdossier, maar
 * enkel wie daar beheerder is komt binnen. Iemand anders krijgt dezelfde fout
 * als bij een verkeerd wachtwoord, zodat de pagina niets verklapt.
 */
export async function aanmeldenBeheer(_vorige: Staat, form: FormData): Promise<Staat> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const wachtwoord = String(form.get("wachtwoord") ?? "");
  if (!email || !wachtwoord) return { fout: "Vul je e-mailadres en wachtwoord in." };
  const { data } = await db()
    .from("jeugd_gebruikers")
    .select("id, wachtwoord, sessie_versie, beheerder")
    .eq("email", email)
    .maybeSingle();
  const klopt = wachtwoordKlopt(data?.wachtwoord as string | undefined, wachtwoord);
  if (!data || !klopt || !data.beheerder) {
    await new Promise((r) => setTimeout(r, 600));
    return { fout: "E-mailadres of wachtwoord klopt niet." };
  }
  await zetBeheerSessie({ id: data.id as string, sessie_versie: data.sessie_versie as number });
  redirect(BEHEER_PAD);
}

export async function afmeldenBeheer() {
  await wisBeheerSessie();
  redirect(BEHEER_PAD);
}
