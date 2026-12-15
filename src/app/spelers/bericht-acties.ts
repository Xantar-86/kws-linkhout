"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { vereisGebruiker } from "@/lib/jeugd/toegang";
import { basisUrl } from "@/lib/jeugd/url";
import { verstuur, voorbeeld, type Uitkomst, type VoorbeeldUitkomst } from "@/lib/jeugd/trainerbericht";
import { MELDINGEN, meldOverSpeler } from "@/lib/mijn-kws/push";

/** Berichten van de trainer aan de ouders en/of de speler, vanuit het spelersdossier. */

function schoon(tekst: unknown): string {
  return String(tekst ?? "").replace(/\r\n/g, "\n").trim().slice(0, 4000);
}

function adressen(naar: unknown): string[] {
  return Array.isArray(naar) ? naar.filter((x): x is string => typeof x === "string").slice(0, 10) : [];
}

/** Hoe de mail eruitziet, per ontvanger. Er vertrekt niets. */
export async function berichtVoorbeeld(spelerId: string, naar: string[], tekst: string): Promise<VoorbeeldUitkomst> {
  const ik = await vereisGebruiker();
  return voorbeeld({ ik, spelerId: String(spelerId), naar: adressen(naar), tekst: schoon(tekst), basis: await basisUrl() });
}

/** Verstuurt het bericht; enkel op te roepen vanuit het voorbeeld. */
export async function berichtVersturen(spelerId: string, naar: string[], tekst: string): Promise<Uitkomst> {
  const ik = await vereisGebruiker();
  const r = await verstuur({ ik, spelerId: String(spelerId), naar: adressen(naar), tekst: schoon(tekst), basis: await basisUrl() });
  if (r.ok && r.berichtId) {
    const id = r.berichtId;
    const sid = String(spelerId);
    // De ouders zien het gesprek altijd in Mijn KWS; de speler enkel als het ook naar hem ging.
    // Ouders die apart invullen: enkel wie het bericht kreeg, krijgt de melding.
    after(() =>
      meldOverSpeler(sid, `trainer:${id}`, MELDINGEN.trainer(sid, ik.naam), r.naarSpeler ? undefined : ["ouder"], r.apart ? r.naar : undefined),
    );
    revalidatePath(`/spelers/speler/${sid}`);
    revalidatePath("/spelers/trainer");
  }
  return { ok: r.ok, bericht: r.bericht };
}
