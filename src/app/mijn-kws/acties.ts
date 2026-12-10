"use server";

import { redirect } from "next/navigation";
import {
  bewaarAkkoord,
  controleerAanmelding,
  emailVanAccount,
  geldigAdres,
  huidigAccount,
  normaal,
  wachtwoordViaLink,
  wisSessie,
  zetSessie,
} from "@/lib/mijn-kws/toegang";
import { vraagLink } from "@/lib/mijn-kws/mail";

export type Staat = { fout?: string; ok?: string; link?: string; limiet?: boolean } | null;

export async function aanmelden(_vorige: Staat, form: FormData): Promise<Staat> {
  const email = normaal(String(form.get("email") ?? ""));
  const wachtwoord = String(form.get("wachtwoord") ?? "");
  if (!email || !wachtwoord) return { fout: "Vul je e-mailadres en wachtwoord in." };
  const u = await controleerAanmelding(email, wachtwoord);
  if (!u.ok) return { fout: u.fout };
  await zetSessie(u.account);
  redirect("/mijn-kws");
}

export async function linkAanvragen(_vorige: Staat, form: FormData): Promise<Staat> {
  const email = normaal(String(form.get("email") ?? ""));
  if (!geldigAdres(email)) return { fout: "Dat lijkt geen geldig e-mailadres." };
  try {
    const u = await vraagLink(email);
    if (u.soort === "limiet") {
      return {
        limiet: true,
        fout: "We zitten vandaag aan het maximum aantal mails dat de club per dag mag versturen. Vraag morgen opnieuw een link aan. Heb je al een wachtwoord? Dan kun je gewoon aanmelden.",
      };
    }
    if (u.soort === "fout") return { fout: u.bericht };
    if (u.soort === "toon") return { ok: "Testmodus: er vertrekt geen mail. Gebruik deze link:", link: u.link };
    return {
      ok: "Staat dit adres in Spond bij een speler of ouder van KWS Linkhout? Dan krijg je binnen enkele minuten een mail met een link om je wachtwoord te kiezen. Kijk ook in je spam. Niets gekregen? Vraag je trainer of afgevaardigde welk adres in Spond staat.",
    };
  } catch {
    return { fout: "Er ging iets mis. Probeer het later opnieuw." };
  }
}

export async function wachtwoordBewaren(_vorige: Staat, form: FormData): Promise<Staat> {
  const code = String(form.get("code") ?? "");
  const een = String(form.get("wachtwoord") ?? "");
  const twee = String(form.get("herhaal") ?? "");
  if (een.length < 8) return { fout: "Kies een wachtwoord van minstens 8 tekens." };
  if (een !== twee) return { fout: "De twee wachtwoorden zijn niet gelijk." };
  if (form.get("akkoord") !== "ja") return { fout: "Duid aan dat je de privacyverklaring gelezen hebt en ermee akkoord gaat." };
  let account: { id: string; sessie_versie: number } | null;
  try {
    account = await wachtwoordViaLink(code, een);
  } catch {
    return { fout: "Bewaren lukte niet. Probeer het opnieuw." };
  }
  if (!account) return { fout: "Deze link is niet meer geldig. Vraag op de aanmeldpagina een nieuwe link aan." };
  const email = await emailVanAccount(account.id);
  if (email) await bewaarAkkoord({ id: account.id, email });
  await zetSessie(account);
  redirect("/mijn-kws");
}

export async function akkoordGeven(_vorige: Staat, form: FormData): Promise<Staat> {
  const a = await huidigAccount();
  if (!a) redirect("/mijn-kws");
  if (form.get("akkoord") !== "ja") return { fout: "Duid aan dat je de privacyverklaring gelezen hebt en ermee akkoord gaat." };
  await bewaarAkkoord(a);
  redirect("/mijn-kws");
}

export async function afmelden() {
  await wisSessie();
  redirect("/mijn-kws");
}
