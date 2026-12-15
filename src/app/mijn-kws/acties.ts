"use server";

import { redirect } from "next/navigation";
import {
  bewaarAkkoord,
  controleerAanmelding,
  emailVanAccount,
  geldigAdres,
  huidigAccount,
  mijnSpeler,
  normaal,
  spelersVanAdres,
  vereisAccount,
  wachtwoordViaLink,
  wisSessie,
  zetSessie,
} from "@/lib/mijn-kws/toegang";
import { vraagLink } from "@/lib/mijn-kws/mail";
import { stuurNaarClub } from "@/lib/mijn-kws/gesprek";
import { antwoordViaMijnKws } from "@/lib/jeugd/trainerbericht";
import { basisUrl } from "@/lib/jeugd/url";
import { bewaarToestel, geldigToestel, verwijderToestel, wisAlleMeldingen, wisMelding } from "@/lib/mijn-kws/push";
import { PER_DAG, TAKEN, aanmeldingenVandaag, bewaarVrijwilliger } from "@/lib/mijn-kws/vrijwilligers";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { aandachtUitFormulier } from "@/lib/jeugd/aandacht-velden";
import { zetOudersApart } from "@/lib/jeugd/apart-zetten";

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

/** Een bericht aan de jeugdcoördinator, of een reactie op een opmerking bij een evaluatie. */
export async function berichtSturen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisAccount();
  const m = await mijnSpeler(ik, String(form.get("speler") ?? ""));
  if (!m) return { fout: "Geen toegang tot deze speler." };
  const tekst = String(form.get("tekst") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 4000);
  if (tekst.length < 2) return { fout: "Schrijf eerst je bericht." };
  const evaluatieId = String(form.get("evaluatie") ?? "") || undefined;
  const naam = m.rol === "speler" ? `${m.speler.voornaam} ${m.speler.achternaam}` : m.speler.ouders.find((o) => o.email && normaal(o.email) === ik.email)?.naam?.trim() || null;
  const r = await stuurNaarClub({ m, adres: ik.email, tekst, naam, evaluatieId, basis: await basisUrl() });
  if (!r.ok) return { fout: r.bericht };
  revalidatePath(`/mijn-kws/speler/${m.speler.id}`);
  return { ok: r.bericht };
}

/** Een bericht aan de trainer, of een antwoord op zijn bericht. */
export async function trainerBerichtSturen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisAccount();
  const m = await mijnSpeler(ik, String(form.get("speler") ?? ""));
  if (!m) return { fout: "Geen toegang tot deze speler." };
  const tekst = String(form.get("tekst") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 4000);
  if (tekst.length < 2) return { fout: "Schrijf eerst je bericht." };
  const naam = m.rol === "speler" ? `${m.speler.voornaam} ${m.speler.achternaam}` : m.speler.ouders.find((o) => o.email && normaal(o.email) === ik.email)?.naam?.trim() || null;
  const r = await antwoordViaMijnKws({ s: m.speler, rol: m.rol, adres: ik.email, tekst, naam, basis: await basisUrl() });
  if (!r.ok) return { fout: r.bericht };
  revalidatePath(`/mijn-kws/speler/${m.speler.id}`);
  revalidatePath(`/spelers/speler/${m.speler.id}`);
  return { ok: r.bericht };
}

/**
 * De aandachtspunten (allergie, medisch, waar we rekening mee houden), ingevuld door
 * een ouder. Gezondheidsgegevens: enkel bewaren met uitdrukkelijke toestemming.
 * Alles leegmaken wist de rij, en daarmee ook de toestemming.
 */
export async function aandachtInvullen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisAccount();
  const m = await mijnSpeler(ik, String(form.get("speler") ?? ""));
  if (!m || m.rol !== "ouder") return { fout: "Enkel een ouder kan de aandachtspunten invullen." };
  const id = m.speler.id;
  const velden = aandachtUitFormulier(form);
  const naam = String(form.get("naam") ?? "").trim().slice(0, 80);
  const iets = Object.values(velden).some(Boolean);
  if (iets && naam.length < 2) return { fout: "Vul je naam in." };
  if (iets && form.get("toestemming") !== "ja")
    return { fout: "Zonder je toestemming kan de club dit niet bewaren. Wil je alles wissen? Maak dan de velden leeg." };
  const nu = new Date().toISOString();
  const { error } = iets
    ? await db()
        .from("jeugd_aandacht")
        .upsert({ speler_id: id, ...velden, gewijzigd_door: `${naam} (ouder)`, gewijzigd: nu, toestemming_op: nu, toestemming_door: naam })
    : await db().from("jeugd_aandacht").delete().eq("speler_id", id);
  if (error) return { fout: "Bewaren lukte niet. Probeer het later opnieuw." };
  revalidatePath(`/mijn-kws/speler/${id}`);
  revalidatePath(`/spelers/speler/${id}`);
  revalidatePath("/spelers/ploeg/[id]", "page");
  return { ok: iets ? "Bewaard. De trainers en de jeugdcoördinator zien het nu bij de speler." : "Gewist." };
}

/** Aanbieden als vrijwilliger, voor een evenement of in het algemeen. */
export async function vrijwilligerAanmelden(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisAccount();
  const naam = String(form.get("naam") ?? "").trim().slice(0, 120);
  const telefoon = String(form.get("telefoon") ?? "").trim().slice(0, 40) || null;
  const evenement = String(form.get("evenement") ?? "").trim().slice(0, 200) || null;
  const opmerking = String(form.get("opmerking") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 2000) || null;
  const taken = form
    .getAll("taak")
    .map(String)
    .filter((t): t is (typeof TAKEN)[number] => (TAKEN as readonly string[]).includes(t));
  if (naam.length < 2) return { fout: "Vul je naam in." };
  if (telefoon && !/^[+0-9 ./()-]{6,40}$/.test(telefoon)) return { fout: "Dat telefoonnummer lijkt niet te kloppen." };
  if ((await aanmeldingenVandaag(ik.id)) >= PER_DAG) return { fout: "Je meldde je vandaag al een paar keer aan. Mail gerust naar info@kwslinkhout.be." };
  const gezin = await spelersVanAdres(ik.email);
  const r = await bewaarVrijwilliger({
    account_id: ik.id,
    naam,
    email: ik.email,
    telefoon,
    evenement,
    taken,
    opmerking,
    kinderen: gezin.map((m) => `${m.speler.voornaam} ${m.speler.achternaam} (${m.ploegen.map((p) => p.kort).join(", ")})`),
  });
  if (!r.ok) return { fout: r.fout };
  return { ok: r.fout ?? "Bedankt! De club neemt contact met je op." };
}

/** Meldingen op dit toestel aanzetten: het abonnement van de browser bewaren. */
export async function pushAanzetten(toestel: unknown): Promise<{ ok: boolean }> {
  const ik = await vereisAccount();
  if (!geldigToestel(toestel)) return { ok: false };
  return { ok: await bewaarToestel(ik.id, toestel) };
}

export async function pushUitzetten(endpoint: string): Promise<{ ok: boolean }> {
  const ik = await vereisAccount();
  if (typeof endpoint === "string" && endpoint.length < 1000) await verwijderToestel(ik.id, endpoint);
  return { ok: true };
}

/** Een melding onder het belletje wissen. */
export async function meldingWissen(formData: FormData): Promise<void> {
  const ik = await vereisAccount();
  await wisMelding(ik.id, String(formData.get("id") ?? ""));
  revalidatePath("/mijn-kws/meldingen");
}

/** Alle meldingen onder het belletje wissen. */
export async function meldingenWissen(): Promise<void> {
  const ik = await vereisAccount();
  await wisAlleMeldingen(ik.id);
  revalidatePath("/mijn-kws/meldingen");
}

/**
 * Een ouder zet "wij vullen apart in" aan (gescheiden ouders). Uitzetten kan
 * enkel de jeugdcoördinator, zodat de ene ouder het niet ongedaan maakt voor
 * de andere. Loopt er een evaluatie, dan krijgt de andere ouder meteen een
 * eigen mail.
 */
export async function oudersApartAanzetten(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisAccount();
  const m = await mijnSpeler(ik, String(form.get("speler") ?? ""));
  if (!m || m.rol !== "ouder") return { fout: "Enkel een ouder kan dit aanzetten." };
  const naam = m.speler.ouders.find((o) => o.email && normaal(o.email) === ik.email)?.naam?.trim() || "een ouder";
  const uit = await zetOudersApart({ spelerId: m.speler.id, aan: true, door: `${naam} (Mijn KWS)`, basis: await basisUrl(), meteenMailen: true });
  revalidatePath(`/mijn-kws/speler/${m.speler.id}`);
  revalidatePath("/mijn-kws");
  return uit.ok ? { ok: uit.bericht } : { fout: uit.bericht };
}
