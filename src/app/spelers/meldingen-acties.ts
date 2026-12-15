"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { vereisGebruiker } from "@/lib/jeugd/toegang";
import { KEUZES, bewaarToestel, geldigToestel, verwijderToestel, wisAlleMeldingen, wisMelding, type Keuze } from "@/lib/jeugd/meldingen";

/** Meldingen van de trainers: het belletje, de gsm, en wat ze willen weten over evaluaties. */

export async function trainerPushAan(toestel: unknown): Promise<{ ok: boolean }> {
  const ik = await vereisGebruiker();
  if (!geldigToestel(toestel)) return { ok: false };
  return { ok: await bewaarToestel(ik.id, toestel) };
}

export async function trainerPushUit(endpoint: string): Promise<{ ok: boolean }> {
  const ik = await vereisGebruiker();
  if (typeof endpoint === "string" && endpoint.length < 1000) await verwijderToestel(ik.id, endpoint);
  return { ok: true };
}

export async function trainerMeldingWissen(form: FormData): Promise<void> {
  const ik = await vereisGebruiker();
  await wisMelding(ik.id, String(form.get("id") ?? ""));
  revalidatePath("/spelers/meldingen");
}

export async function trainerMeldingenWissen(): Promise<void> {
  const ik = await vereisGebruiker();
  await wisAlleMeldingen(ik.id);
  revalidatePath("/spelers/meldingen");
}

export async function evaluatieKeuzeBewaren(_vorige: { ok?: string; fout?: string } | null, form: FormData): Promise<{ ok?: string; fout?: string }> {
  const ik = await vereisGebruiker();
  const keuze = String(form.get("keuze") ?? "") as Keuze;
  if (!(keuze in KEUZES)) return { fout: "Kies een van de mogelijkheden." };
  const { error } = await db().from("jeugd_gebruikers").update({ melding_evaluaties: keuze }).eq("id", ik.id);
  if (error) return { fout: "Bewaren lukte niet. Probeer het later opnieuw." };
  revalidatePath("/spelers/meldingen");
  return { ok: "Bewaard." };
}
