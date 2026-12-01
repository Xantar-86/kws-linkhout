"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { magSpeler, vereisGebruiker } from "@/lib/jeugd/toegang";
import { speler as leesSpeler } from "@/lib/jeugd/gegevens";
import { seizoenNaam } from "@/lib/jeugd/spond";
import {
  BUCKET,
  MAX_BESTANDEN,
  MAX_GROOTTE,
  TYPES,
  keuzesUitForm,
  magKoppelen,
  magToestemming,
  nieuwPad,
  toestemming,
  type Bestand,
} from "@/lib/jeugd/toestemming";

type Staat = { fout?: string; ok?: string } | null;

function vernieuw() {
  revalidatePath("/spelers", "layout");
}

async function spelerDieIkMag(spelerId: string) {
  const ik = await vereisGebruiker();
  const s = await leesSpeler(spelerId);
  if (!s || !magSpeler(ik, s.ploegen)) throw new Error("Geen toegang tot deze speler.");
  return { ik, s };
}

/**
 * Stap 1 van een scan opladen: per bestand een eenmalige oplaadplek. De
 * browser laadt rechtstreeks op naar de opslag, zodat grote scans niet door
 * de server (max. 4,5 MB) moeten.
 */
export async function oplaadPlekken(
  spelerId: string,
  bestanden: { naam: string; type: string; grootte: number }[],
): Promise<{ fout?: string; plekken?: { pad: string; url: string }[] }> {
  try {
    await spelerDieIkMag(spelerId);
    if (!bestanden.length) return { fout: "Kies eerst een bestand." };
    if (bestanden.length > MAX_BESTANDEN) return { fout: `Hoogstens ${MAX_BESTANDEN} bestanden tegelijk.` };
    for (const b of bestanden) {
      if (!TYPES.includes(b.type)) return { fout: `${b.naam}: enkel pdf of foto (jpg, png, heic).` };
      if (b.grootte > MAX_GROOTTE) return { fout: `${b.naam} is groter dan 25 MB.` };
    }
    const plekken = [];
    for (const b of bestanden) {
      const pad = nieuwPad(spelerId, b.naam);
      const { data, error } = await db().storage.from(BUCKET).createSignedUploadUrl(pad);
      if (error || !data) return { fout: `Oplaadplek: ${error?.message ?? "onbekend"}` };
      plekken.push({ pad, url: data.signedUrl });
    }
    return { plekken };
  } catch (e) {
    return { fout: e instanceof Error ? e.message : String(e) };
  }
}

/** Stap 2: de opgeladen scan registreren bij de speler. */
export async function scanRegistreren(_vorige: Staat, form: FormData): Promise<Staat> {
  const spelerId = String(form.get("speler") ?? "");
  let ik, s;
  try {
    ({ ik, s } = await spelerDieIkMag(spelerId));
  } catch (e) {
    return { fout: e instanceof Error ? e.message : String(e) };
  }

  let bestanden: Bestand[];
  try {
    bestanden = JSON.parse(String(form.get("bestanden") ?? "[]")) as Bestand[];
  } catch {
    return { fout: "Onleesbare bestandenlijst." };
  }
  if (!bestanden.length) return { fout: "Er is geen bestand opgeladen." };
  const map = `${seizoenNaam()}/${spelerId}/`;
  if (bestanden.some((b) => !b.pad.startsWith(map) || b.pad.includes(".."))) return { fout: "Ongeldig bestand." };

  // Nakijken of alles echt in de opslag staat.
  const { data: lijst, error } = await db().storage.from(BUCKET).list(map.slice(0, -1), { limit: 1000 });
  if (error) return { fout: error.message };
  const aanwezig = new Set((lijst ?? []).map((f) => `${map}${f.name}`));
  if (bestanden.some((b) => !aanwezig.has(b.pad))) return { fout: "Een bestand is niet goed opgeladen. Probeer opnieuw." };

  const { keuzes } = keuzesUitForm(form);
  const ondertekend = String(form.get("ondertekend") ?? "");
  const { error: e2 } = await db()
    .from("jeugd_toestemmingen")
    .insert({
      speler_id: spelerId,
      seizoen: seizoenNaam(),
      bron: "papier",
      keuzes,
      speler_naam: `${s.achternaam} ${s.voornaam}`,
      geboortedatum: s.geboortedatum,
      ondertekend: /^\d{4}-\d{2}-\d{2}$/.test(ondertekend) ? ondertekend : null,
      bestanden: bestanden.map((b) => ({ pad: b.pad, naam: String(b.naam).slice(0, 120), type: b.type, grootte: Number(b.grootte) || 0 })),
      toegevoegd_door: ik.naam,
      gekoppeld_door: ik.naam,
      gekoppeld: new Date().toISOString(),
      opmerking: String(form.get("opmerking") ?? "").trim().slice(0, 500) || null,
    });
  if (e2) return { fout: e2.message };
  vernieuw();
  return { ok: keuzes ? "Toestemming toegevoegd." : "Scan toegevoegd. Vergeet de keuzes niet over te nemen." };
}

/** Keuzes van een papieren formulier overnemen of verbeteren. Online keuzes zijn die van de ouder en blijven. */
export async function keuzesBewaren(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const t = await toestemming(String(form.get("id") ?? ""));
  if (!t || !(await magToestemming(ik, t))) return { fout: "Niet gevonden." };
  if (t.bron !== "papier") return { fout: "De keuzes van een online formulier kan je niet aanpassen." };
  const { keuzes } = keuzesUitForm(form);
  if (!keuzes) return { fout: "Duid per kanaal Ja of Nee aan zoals op het blad." };
  const { error } = await db().from("jeugd_toestemmingen").update({ keuzes }).eq("id", t.id);
  if (error) return { fout: error.message };
  vernieuw();
  return { ok: "Keuzes bewaard." };
}

/** Een online formulier dat niet vanzelf gekoppeld raakte, aan een speler hangen. */
export async function toestemmingKoppelen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  if (!magKoppelen(ik)) return { fout: "Enkel bestuur of beheerder kan koppelen." };
  const t = await toestemming(String(form.get("id") ?? ""));
  const spelerId = String(form.get("speler") ?? "");
  if (!t) return { fout: "Niet gevonden." };
  if (!spelerId) return { fout: "Kies een speler." };
  const s = await leesSpeler(spelerId);
  if (!s || !magSpeler(ik, s.ploegen)) return { fout: "Onbekende speler." };
  const { error } = await db()
    .from("jeugd_toestemmingen")
    .update({ speler_id: spelerId, gekoppeld_door: ik.naam, gekoppeld: new Date().toISOString() })
    .eq("id", t.id);
  if (error) return { fout: error.message };
  vernieuw();
  return { ok: `Gekoppeld aan ${s.voornaam} ${s.achternaam}.` };
}

/** Verwijderen: de beheerder, of wie zelf een scan oplaadde. */
export async function toestemmingVerwijderen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const t = await toestemming(String(form.get("id") ?? ""));
  if (!t || !(await magToestemming(ik, t))) return { fout: "Niet gevonden." };
  const eigenScan = t.bron === "papier" && t.toegevoegd_door === ik.naam;
  if (!ik.beheerder && !eigenScan) return { fout: "Enkel de beheerder kan dit verwijderen." };
  if (t.bestanden.length) await db().storage.from(BUCKET).remove(t.bestanden.map((b) => b.pad));
  const { error } = await db().from("jeugd_toestemmingen").delete().eq("id", t.id);
  if (error) return { fout: error.message };
  vernieuw();
  return { ok: "Verwijderd." };
}
