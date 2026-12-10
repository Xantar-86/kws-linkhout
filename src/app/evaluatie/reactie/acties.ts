"use server";

import { revalidatePath } from "next/cache";
import { reageer } from "@/lib/jeugd/antwoord";
import { basisUrl } from "@/lib/jeugd/url";

type Staat = { fout?: string; ok?: string } | null;

/** Een reactie van de ouders op een antwoord van de club. */
export async function reactieBewaren(_vorige: Staat, form: FormData): Promise<Staat> {
  const code = String(form.get("code") ?? "");
  const tekst = String(form.get("tekst") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 4000);
  const naam = String(form.get("naam") ?? "").trim().slice(0, 80) || null;
  if (tekst.length < 2) return { fout: "Schrijf eerst je reactie." };
  const uit = await reageer({ code, tekst, naam, basis: await basisUrl() });
  if (!uit.ok) return { fout: uit.bericht };
  revalidatePath(`/evaluatie/reactie/${code}`);
  revalidatePath("/spelers", "layout");
  return { ok: uit.bericht };
}
