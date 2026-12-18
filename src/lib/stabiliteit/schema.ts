import { db } from "@/lib/supabase";

/**
 * Het schema van de stabiliteitstraining voor een ploeg: het clubschema
 * (ploeg_id null) zonder wat de ploeg verborg, plus de eigen blokken en
 * oefeningen van de ploeg. Enkel op de server gebruiken.
 */

export type Oefening = {
  id: string;
  blok_id: string;
  ploeg_id: string | null;
  naam: string;
  dosering: string;
  beschrijving: string;
  figuur: string;
  volgorde: number;
};
export type Blok = {
  id: string;
  ploeg_id: string | null;
  titel: string;
  rondes: number;
  notitie: string;
  volgorde: number;
  oefeningen: Oefening[];
};
/** Met wat de ploeg verborg: voor het scherm Oefeningen van de trainer. */
export type BlokVolledig = Omit<Blok, "oefeningen"> & { verborgen: boolean; oefeningen: (Oefening & { verborgen: boolean })[] };

function fout(error: { message: string } | null, wat: string) {
  if (error) throw new Error(`${wat}: ${error.message}`);
}

/** Alle blokken en oefeningen voor de ploeg, ook de verborgen (gemarkeerd). */
export async function schemaVolledig(ploegId: string | null): Promise<BlokVolledig[]> {
  const ploegFilter = ploegId ? `ploeg_id.is.null,ploeg_id.eq.${ploegId}` : "ploeg_id.is.null";
  const [b, o, v] = await Promise.all([
    db().from("stab_blokken").select("id, ploeg_id, titel, rondes, notitie, volgorde").eq("actief", true).or(ploegFilter).order("volgorde").order("aangemaakt"),
    db().from("stab_oefeningen").select("id, blok_id, ploeg_id, naam, dosering, beschrijving, figuur, volgorde").eq("actief", true).or(ploegFilter).order("volgorde").order("aangemaakt"),
    ploegId ? db().from("stab_verborgen").select("item_id").eq("ploeg_id", ploegId) : Promise.resolve({ data: [], error: null }),
  ]);
  fout(b.error, "Blokken");
  fout(o.error, "Oefeningen");
  fout(v.error, "Verborgen");
  const weg = new Set(((v.data ?? []) as { item_id: string }[]).map((r) => r.item_id));
  const oef = (o.data ?? []) as Oefening[];
  return ((b.data ?? []) as Omit<Blok, "oefeningen">[]).map((blok) => ({
    ...blok,
    verborgen: weg.has(blok.id),
    oefeningen: oef.filter((x) => x.blok_id === blok.id).map((x) => ({ ...x, verborgen: weg.has(x.id) })),
  }));
}

/** Wat de spelers van de ploeg te zien krijgen. */
export async function schema(ploegId: string): Promise<Blok[]> {
  const uit: Blok[] = [];
  for (const b of await schemaVolledig(ploegId)) {
    if (b.verborgen) continue;
    const oefeningen: Oefening[] = b.oefeningen
      .filter((o) => !o.verborgen)
      .map((o) => ({ id: o.id, blok_id: o.blok_id, ploeg_id: o.ploeg_id, naam: o.naam, dosering: o.dosering, beschrijving: o.beschrijving, figuur: o.figuur, volgorde: o.volgorde }));
    if (oefeningen.length) uit.push({ id: b.id, ploeg_id: b.ploeg_id, titel: b.titel, rondes: b.rondes, notitie: b.notitie, volgorde: b.volgorde, oefeningen });
  }
  return uit;
}

export const totaalVan = (s: Blok[]) => s.reduce((t, b) => t + b.oefeningen.length * b.rondes, 0);

/** Telt de vinkjes van een dag die nog bij het huidige schema horen. */
export function gedaanUit(vinkjes: { oefening_id: string; ronde: number }[], s: Blok[]): number {
  const geldig = new Map<string, number>();
  for (const b of s) for (const o of b.oefeningen) geldig.set(o.id, b.rondes);
  return vinkjes.filter((r) => geldig.has(r.oefening_id) && r.ronde <= geldig.get(r.oefening_id)!).length;
}

/** "45 sec" of "1 min" als seconden, voor de timer; null bij "20 keer". */
export function seconden(dosering: string): number | null {
  const t = dosering.toLowerCase().replace(",", ".");
  const min = t.match(/(\d+(?:\.\d+)?)\s*(min|minuut|minuten)\b/);
  const sec = t.match(/(\d+)\s*(s|sec|seconden|seconde)\b/);
  const s = (min ? Math.round(Number(min[1]) * 60) : 0) + (sec ? Number(sec[1]) : 0);
  return s > 0 && s <= 600 ? s : null;
}
