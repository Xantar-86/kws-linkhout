"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { AKKOORD_VERSIE, controleerPincode, huidigeSpeler, meldAan, timerBewijs, wisSessie } from "@/lib/stabiliteit/sessie";
import { ploegVan } from "@/lib/stabiliteit/ploeg";
import { vink, type Dag } from "@/lib/stabiliteit/voortgang";

type Staat = { fout?: string } | null;

export async function aanmelden(_vorige: Staat, form: FormData): Promise<Staat> {
  const uit = await controleerPincode(String(form.get("naam") ?? ""), String(form.get("pincode") ?? ""));
  if (!uit.ok) return { fout: uit.fout };
  await meldAan(uit.spelerId);
  redirect("/stabiliteitstraining");
}

export async function afmelden() {
  await wisSessie();
  redirect("/stabiliteitstraining");
}

export async function akkoordGeven(_vorige: Staat, form: FormData): Promise<Staat> {
  const s = await huidigeSpeler();
  if (!s) redirect("/stabiliteitstraining");
  if (form.get("ja") !== "on" || form.get("ouders") !== "on") return { fout: "Duid beide vakjes aan om verder te gaan." };
  const { error } = await db()
    .from("stab_spelers")
    .upsert(
      { speler_id: s.id, akkoord: new Date().toISOString(), akkoord_versie: AKKOORD_VERSIE, klassement: form.get("klassement") === "on" },
      { onConflict: "speler_id" },
    );
  if (error) return { fout: "Dat lukte niet. Probeer het nog eens." };
  redirect("/stabiliteitstraining");
}

export async function vinkActie(oefeningId: string, ronde: number, aan: boolean, bewijs?: string): Promise<Dag | null> {
  const s = await huidigeSpeler();
  if (!s || !s.akkoord) return null;
  const { huidig } = await ploegVan(s);
  if (!huidig) return null;
  return vink(s.id, huidig.id, oefeningId, ronde, aan, bewijs);
}

/** De timer van een oefening start: geeft het bewijs dat later bij het afvinken mee moet. */
export async function timerStart(oefeningId: string, ronde: number): Promise<string | null> {
  const s = await huidigeSpeler();
  if (!s || !s.akkoord || !/^[0-9a-f-]{36}$/i.test(oefeningId) || !Number.isInteger(ronde)) return null;
  return timerBewijs(s.id, oefeningId, ronde);
}

export async function kiesPloeg(ploegId: string) {
  const s = await huidigeSpeler();
  if (!s || !s.ploegen.includes(ploegId)) return;
  await db().from("stab_spelers").upsert({ speler_id: s.id, ploeg_id: ploegId }, { onConflict: "speler_id" });
  redirect("/stabiliteitstraining");
}

/** In of uit het klassement van de ploeg. */
export async function zetKlassement(aan: boolean): Promise<boolean> {
  const s = await huidigeSpeler();
  if (!s || !s.akkoord) return false;
  const { error } = await db().from("stab_spelers").update({ klassement: aan }).eq("speler_id", s.id);
  return !error;
}
