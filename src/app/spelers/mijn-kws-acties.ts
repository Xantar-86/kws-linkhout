"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { vereisBeheerder } from "@/lib/jeugd/toegang";
import { geldigAdres, nieuweLink, normaal, spelersVanAdres } from "@/lib/mijn-kws/toegang";
import { basis, vraagLink } from "@/lib/mijn-kws/mail";
import type { Staat } from "./acties";

/**
 * Beheer van de accounts van Mijn KWS (ouders en spelers vanaf U15), enkel
 * voor beheerders. Een beheerder kiest nooit zelf een wachtwoord: hij maakt een
 * link waarmee de ouder of speler er zelf een kiest. Zo kent niemand anders het
 * wachtwoord.
 */

const PAD = "/spelers/beheer/mijn-kws";

function adresUit(form: FormData): string | null {
  const email = normaal(String(form.get("email") ?? ""));
  return geldigAdres(email) ? email : null;
}

/** Een link om een wachtwoord te kiezen, op het scherm om zelf door te sturen. Kost geen mail. */
export async function profielLinkMaken(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisBeheerder();
  const email = adresUit(form);
  if (!email) return { fout: "Geen geldig e-mailadres." };
  if (!(await spelersVanAdres(email)).length) return { fout: "Dit adres staat niet bij een actieve speler in Spond. Pas het eerst aan in Spond." };
  const code = await nieuweLink(email);
  console.info(`[mijn-kws beheer] ${ik.naam} maakte een wachtwoordlink`);
  revalidatePath(PAD);
  return {
    ok: "Link gemaakt. Stuur hem zelf door, bijvoorbeeld via WhatsApp. Hij werkt 48 uur en één keer. Het oude wachtwoord blijft werken tot de link gebruikt is.",
    link: `${await basis()}/mijn-kws/wachtwoord?code=${code}`,
  };
}

/** Dezelfde link, maar via mail naar het adres zelf. Telt mee voor het daglimiet van de club. */
export async function profielLinkMailen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisBeheerder();
  const email = adresUit(form);
  if (!email) return { fout: "Geen geldig e-mailadres." };
  const u = await vraagLink(email, { beheer: true });
  revalidatePath(PAD);
  if (u.soort === "limiet") return { fout: "Het daglimiet voor mails zit vol. Maak een link en stuur die zelf door, of probeer morgen opnieuw." };
  if (u.soort === "fout") return { fout: u.bericht };
  console.info(`[mijn-kws beheer] ${ik.naam} mailde een wachtwoordlink`);
  if (u.soort === "toon") return { ok: "Testmodus: er vertrekt geen mail. Dit is de link:", link: u.link };
  return { ok: "Mail vertrokken. De link werkt 48 uur en één keer." };
}

/** Na 5 foute pogingen zit een account 15 minuten vast; dit heft dat meteen op. */
export async function profielDeblokkeren(_vorige: Staat, form: FormData): Promise<Staat> {
  await vereisBeheerder();
  const id = String(form.get("id") ?? "");
  const { error } = await db().from("profiel_accounts").update({ mislukt: 0, geblokkeerd_tot: null }).eq("id", id);
  if (error) return { fout: `Lukt niet: ${error.message}` };
  revalidatePath(PAD);
  return { ok: "Blokkering opgeheven. Aanmelden kan meteen opnieuw." };
}

/** Meldt het account af op alle toestellen. Het wachtwoord blijft hetzelfde. */
export async function profielOveralAfmelden(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisBeheerder();
  const id = String(form.get("id") ?? "");
  const { data } = await db().from("profiel_accounts").select("sessie_versie").eq("id", id).maybeSingle();
  if (!data) return { fout: "Account niet gevonden." };
  const { error } = await db()
    .from("profiel_accounts")
    .update({ sessie_versie: (data.sessie_versie as number) + 1 })
    .eq("id", id)
    .eq("sessie_versie", data.sessie_versie);
  if (error) return { fout: `Lukt niet: ${error.message}` };
  console.info(`[mijn-kws beheer] ${ik.naam} meldde een account overal af`);
  revalidatePath(PAD);
  return { ok: "Overal afgemeld. Aanmelden kan opnieuw met hetzelfde wachtwoord." };
}
