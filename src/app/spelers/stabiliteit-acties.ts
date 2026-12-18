"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { magPloeg, vereisGebruiker, type Gebruiker } from "@/lib/jeugd/toegang";
import { POSE } from "@/lib/stabiliteit/figuren";
import { pinOpslag } from "@/lib/stabiliteit/sessie";
import type { Staat } from "./acties";

/**
 * Wijzigingen aan de stabiliteitstraining vanuit het dossier. Een trainer past
 * enkel zijn eigen ploeg aan (eigen oefeningen, verbergen, pincodes); het
 * clubschema past enkel de beheerder aan.
 */

const PAD = "/spelers/stabiliteit";

/** Mag deze gebruiker de ploeg aanpassen? De trainer van de ploeg en de beheerder. */
function magAanpassen(g: Gebruiker, ploegId: string): boolean {
  return g.beheerder || (g.rol === "trainer" && g.ploegen.includes(ploegId));
}

const tekst = (form: FormData, veld: string, max: number) => String(form.get(veld) ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Voor wie geldt een wijziging: "club" (beheerder) of een ploeg (trainer). */
async function bereik(form: FormData): Promise<{ ik: Gebruiker; ploeg: string | null } | { fout: string }> {
  const ik = await vereisGebruiker();
  const voor = String(form.get("voor") ?? "");
  if (voor === "club") return ik.beheerder ? { ik, ploeg: null } : { fout: "Enkel de beheerder past het clubschema aan." };
  if (!voor || !magAanpassen(ik, voor)) return { fout: "Je kan enkel je eigen ploeg aanpassen." };
  return { ik, ploeg: voor };
}

/** Mag de gebruiker dit blok of deze oefening aanpassen (eigen ploeg of club als beheerder)? */
async function magItem(ik: Gebruiker, tabel: "stab_blokken" | "stab_oefeningen", id: string): Promise<{ ploeg_id: string | null } | null> {
  const { data } = await db().from(tabel).select("ploeg_id").eq("id", id).eq("actief", true).maybeSingle();
  if (!data) return null;
  const ploeg = data.ploeg_id as string | null;
  if (ploeg === null) return ik.beheerder ? { ploeg_id: null } : null;
  return magAanpassen(ik, ploeg) ? { ploeg_id: ploeg } : null;
}

function oefVelden(form: FormData): { naam: string; dosering: string; beschrijving: string; figuur: string } | { fout: string } {
  const naam = tekst(form, "naam", 80);
  const figuur = String(form.get("figuur") ?? "");
  if (!naam) return { fout: "Geef de oefening een naam." };
  if (figuur && !POSE[figuur]) return { fout: "Kies een tekening uit de lijst." };
  return { naam, dosering: tekst(form, "dosering", 40), beschrijving: String(form.get("beschrijving") ?? "").trim().slice(0, 400), figuur };
}

export async function oefeningToevoegen(_vorige: Staat, form: FormData): Promise<Staat> {
  const b = await bereik(form);
  if ("fout" in b) return b;
  const v = oefVelden(form);
  if ("fout" in v) return v;
  const blokId = String(form.get("blok") ?? "");
  const { data: blok } = await db().from("stab_blokken").select("id, ploeg_id").eq("id", blokId).eq("actief", true).maybeSingle();
  // Een ploeg voegt toe aan een clubblok of aan haar eigen blok; de club enkel aan clubblokken.
  if (!blok || (blok.ploeg_id !== null && blok.ploeg_id !== b.ploeg)) return { fout: "Dat blok bestaat niet meer. Herlaad de pagina." };
  const { data: laatste } = await db().from("stab_oefeningen").select("volgorde").eq("blok_id", blokId).order("volgorde", { ascending: false }).limit(1);
  const { error } = await db()
    .from("stab_oefeningen")
    .insert({ ...v, blok_id: blokId, ploeg_id: blok.ploeg_id === null ? b.ploeg : null, volgorde: ((laatste?.[0]?.volgorde as number) ?? 0) + 1, aangemaakt_door: b.ik.id });
  if (error) return { fout: "Bewaren lukte niet." };
  revalidatePath(PAD);
  return { ok: `${v.naam} staat erbij.` };
}

export async function oefeningAanpassen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const id = String(form.get("id") ?? "");
  if (!(await magItem(ik, "stab_oefeningen", id))) return { fout: "Deze oefening kan je niet aanpassen." };
  const v = oefVelden(form);
  if ("fout" in v) return v;
  const { error } = await db().from("stab_oefeningen").update(v).eq("id", id);
  if (error) return { fout: "Bewaren lukte niet." };
  revalidatePath(PAD);
  return { ok: "Bewaard." };
}

/** Verwijderen verbergt enkel, zodat oude dagen blijven kloppen. */
export async function oefeningVerwijderen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const id = String(form.get("id") ?? "");
  if (!(await magItem(ik, "stab_oefeningen", id))) return { fout: "Deze oefening kan je niet verwijderen." };
  await db().from("stab_oefeningen").update({ actief: false }).eq("id", id);
  revalidatePath(PAD);
  return { ok: "Verwijderd." };
}

export async function blokToevoegen(_vorige: Staat, form: FormData): Promise<Staat> {
  const b = await bereik(form);
  if ("fout" in b) return b;
  const titel = tekst(form, "titel", 80);
  const rondes = Math.min(5, Math.max(1, Number(form.get("rondes")) || 1));
  if (!titel) return { fout: "Geef het blok een naam." };
  const { data: laatste } = await db().from("stab_blokken").select("volgorde").order("volgorde", { ascending: false }).limit(1);
  const { error } = await db()
    .from("stab_blokken")
    .insert({ titel, rondes, notitie: tekst(form, "notitie", 300), ploeg_id: b.ploeg, volgorde: ((laatste?.[0]?.volgorde as number) ?? 0) + 1, aangemaakt_door: b.ik.id });
  if (error) return { fout: "Bewaren lukte niet." };
  revalidatePath(PAD);
  return { ok: `Blok ${titel} staat erbij. Voeg er nu oefeningen aan toe.` };
}

export async function blokAanpassen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const id = String(form.get("id") ?? "");
  if (!(await magItem(ik, "stab_blokken", id))) return { fout: "Dit blok kan je niet aanpassen." };
  const titel = tekst(form, "titel", 80);
  if (!titel) return { fout: "Geef het blok een naam." };
  const rondes = Math.min(5, Math.max(1, Number(form.get("rondes")) || 1));
  await db().from("stab_blokken").update({ titel, rondes, notitie: tekst(form, "notitie", 300) }).eq("id", id);
  revalidatePath(PAD);
  return { ok: "Bewaard." };
}

export async function blokVerwijderen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const id = String(form.get("id") ?? "");
  if (!(await magItem(ik, "stab_blokken", id))) return { fout: "Dit blok kan je niet verwijderen." };
  await db().from("stab_blokken").update({ actief: false }).eq("id", id);
  revalidatePath(PAD);
  return { ok: "Verwijderd." };
}

/** Een onderdeel van het clubschema verbergen of terugzetten voor de ploeg. id = "ploeg|item". */
export async function verbergWissel(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const [ploeg, item] = String(form.get("id") ?? "").split("|");
  if (!ploeg || !item || !magAanpassen(ik, ploeg)) return { fout: "Je kan enkel je eigen ploeg aanpassen." };
  const { data: bestaat } = await db().from("stab_verborgen").select("item_id").eq("ploeg_id", ploeg).eq("item_id", item).maybeSingle();
  if (bestaat) await db().from("stab_verborgen").delete().eq("ploeg_id", ploeg).eq("item_id", item);
  else {
    // Enkel onderdelen van het clubschema kan je verbergen; eigen oefeningen verwijder je.
    const [{ data: b }, { data: o }] = await Promise.all([
      db().from("stab_blokken").select("id").eq("id", item).is("ploeg_id", null).maybeSingle(),
      db().from("stab_oefeningen").select("id").eq("id", item).is("ploeg_id", null).maybeSingle(),
    ]);
    if (!b && !o) return { fout: "Niet gevonden." };
    await db().from("stab_verborgen").insert({ ploeg_id: ploeg, item_id: item, door: ik.id });
  }
  revalidatePath(PAD);
  return { ok: bestaat ? "Staat terug in het schema." : "Verborgen voor je ploeg." };
}

/** Speler moet in een ploeg zitten die de gebruiker mag aanpassen. */
async function magSpelerAanpassen(ik: Gebruiker, spelerId: string): Promise<boolean> {
  const { data } = await db().from("jeugd_spelers").select("ploegen").eq("id", spelerId).maybeSingle();
  return Boolean(data && ((data.ploegen as string[]) ?? []).some((p) => magAanpassen(ik, p) && magPloeg(ik, p)));
}

export async function pincodeZetten(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const id = String(form.get("speler") ?? "");
  if (!(await magSpelerAanpassen(ik, id))) return { fout: "Je kan enkel spelers van je eigen ploeg aanpassen." };
  const pin = String(form.get("pincode") ?? "").trim();
  if (pin && !/^\d{4}$/.test(pin)) return { fout: "Een pincode heeft 4 cijfers." };
  const { error } = await db().from("stab_spelers").upsert({ speler_id: id, pincode: pin ? pinOpslag(pin) : null }, { onConflict: "speler_id" });
  if (error) return { fout: "Bewaren lukte niet." };
  revalidatePath(PAD);
  return { ok: pin ? `Nieuwe pincode: ${pin}. Geef ze zelf door aan de speler.` : "De pincode is terug de verjaardag." };
}

export async function spelerAfmelden(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const id = String(form.get("id") ?? "");
  if (!(await magSpelerAanpassen(ik, id))) return { fout: "Je kan enkel spelers van je eigen ploeg aanpassen." };
  const { data } = await db().from("stab_spelers").select("sessie_versie").eq("speler_id", id).maybeSingle();
  await db().from("stab_spelers").upsert({ speler_id: id, sessie_versie: ((data?.sessie_versie as number) ?? 1) + 1 }, { onConflict: "speler_id" });
  revalidatePath(PAD);
  return { ok: "Afgemeld op elk toestel." };
}
