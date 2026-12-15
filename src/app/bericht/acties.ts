"use server";

import { revalidatePath } from "next/cache";
import { antwoordViaCode } from "@/lib/jeugd/trainerbericht";
import { basisUrl } from "@/lib/jeugd/url";

type Staat = { fout?: string; ok?: string } | null;

/** Een antwoord van de ouders of de speler via de knop in de mail van de trainer. */
export async function antwoordBewaren(_vorige: Staat, form: FormData): Promise<Staat> {
  const code = String(form.get("code") ?? "");
  const tekst = String(form.get("tekst") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 4000);
  const naam = String(form.get("naam") ?? "").trim().slice(0, 80) || null;
  if (tekst.length < 2) return { fout: "Schrijf eerst je bericht." };
  const uit = await antwoordViaCode({ code, tekst, naam, basis: await basisUrl() });
  if (!uit.ok) return { fout: uit.bericht };
  revalidatePath(`/bericht/${code}`);
  revalidatePath("/spelers", "layout");
  revalidatePath("/mijn-kws", "layout");
  return { ok: uit.bericht };
}
