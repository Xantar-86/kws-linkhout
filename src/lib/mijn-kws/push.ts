import webpush from "web-push";
import { db } from "@/lib/supabase";
import { SPELER_VELDEN, metContacten } from "@/lib/jeugd/gegevens";
import { normaal, spelersVanAdres } from "./toegang";

/**
 * Meldingen op de gsm (web push) voor Mijn KWS.
 *
 * Enkel voor wat Spond niet zelf meldt: een nieuw verslag van de trainer,
 * een antwoord van de jeugdcoördinator en een evaluatie om in te vullen.
 * De melding zegt wat er is en voor wie, nooit de inhoud: ze kan op een
 * vergrendeld scherm verschijnen.
 *
 * Zonder VAPID_PUBLIC_KEY en VAPID_PRIVATE_KEY staat alles stil.
 */

const ONDERWERP = "mailto:info@kwslinkhout.be";

export function publiekeSleutel(): string | null {
  return process.env.VAPID_PUBLIC_KEY?.trim() || null;
}

function klaar(): boolean {
  const pub = publiekeSleutel();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!pub || !priv) return false;
  webpush.setVapidDetails(ONDERWERP, pub, priv);
  return true;
}

export type Toestel = { endpoint: string; keys: { p256dh: string; auth: string } };

export function geldigToestel(x: unknown): x is Toestel {
  const t = x as Toestel;
  return (
    typeof t?.endpoint === "string" &&
    /^https:\/\/[^\s]{10,900}$/.test(t.endpoint) &&
    typeof t.keys?.p256dh === "string" &&
    t.keys.p256dh.length < 200 &&
    typeof t.keys?.auth === "string" &&
    t.keys.auth.length < 100
  );
}

export async function bewaarToestel(accountId: string, t: Toestel): Promise<boolean> {
  // Een toestel hoort bij één account: wie op hetzelfde toestel van account wisselt, neemt het over.
  const { error } = await db()
    .from("profiel_push")
    .upsert({ account_id: accountId, endpoint: t.endpoint, p256dh: t.keys.p256dh, auth: t.keys.auth, mislukt: 0 }, { onConflict: "endpoint" });
  return !error;
}

export async function verwijderToestel(accountId: string, endpoint: string): Promise<void> {
  await db().from("profiel_push").delete().eq("account_id", accountId).eq("endpoint", endpoint);
}

/** De accounts die deze speler in Mijn KWS zien (ouders, en de speler zelf vanaf U15). */
async function accountsVan(spelerId: string): Promise<{ voornaam: string; accounts: string[] }> {
  const { data } = await db().from("jeugd_spelers").select(SPELER_VELDEN).eq("id", spelerId).maybeSingle();
  if (!data) return { voornaam: "", accounts: [] };
  const s = metContacten(data);
  const adressen = [s.email, ...s.ouders.map((o) => o.email), ...s.contacten.map((c) => c.email)]
    .filter((e): e is string => Boolean(e))
    .map(normaal);
  if (!adressen.length) return { voornaam: s.voornaam, accounts: [] };
  const { data: accounts } = await db().from("profiel_accounts").select("id, email").in("email", [...new Set(adressen)]);
  // Dezelfde regel als bij het aanmelden: enkel wie de speler echt mag zien.
  const uit: string[] = [];
  for (const a of accounts ?? []) {
    if ((await spelersVanAdres(a.email as string)).some((m) => m.speler.id === spelerId)) uit.push(a.id as string);
  }
  return { voornaam: s.voornaam, accounts: uit };
}

export type Melding = { titel: string; tekst: string; pad: string };

/** De drie soorten meldingen, op één plaats. */
export const MELDINGEN = {
  verslag: (spelerId: string) => (voornaam: string): Melding => ({
    titel: "Nieuw verslag van de trainer",
    tekst: `Het verslag voor ${voornaam} staat klaar in Mijn KWS.`,
    pad: `/mijn-kws/speler/${spelerId}`,
  }),
  antwoord: (spelerId: string) => (voornaam: string): Melding => ({
    titel: "Antwoord van de jeugdcoördinator",
    tekst: `Over ${voornaam}. Lees het in Mijn KWS.`,
    pad: `/mijn-kws/speler/${spelerId}#gesprek`,
  }),
  evaluatie: (spelerId: string, ronde: string) => (voornaam: string): Melding => ({
    titel: "Evaluatie om in te vullen",
    tekst: `${ronde} voor ${voornaam}. Vul ze in via Mijn KWS of de link in je mail.`,
    pad: `/mijn-kws/speler/${spelerId}`,
  }),
};

/**
 * Meldt iets over een speler aan elk toestel van de accounts die hem zien.
 * `sleutel` zorgt dat niemand dezelfde melding twee keer krijgt. Faalt stil:
 * een melding mag nooit een actie van de trainer of coördinator tegenhouden.
 */
export async function meldOverSpeler(spelerId: string, sleutel: string, maak: (voornaam: string) => Melding): Promise<void> {
  try {
    if (!klaar()) return;
    const { voornaam, accounts } = await accountsVan(spelerId);
    if (!accounts.length) return;
    const m = maak(voornaam);
    for (const account of accounts) {
      const { data: nieuw } = await db()
        .from("profiel_push_gemeld")
        .upsert({ account_id: account, sleutel }, { onConflict: "account_id,sleutel", ignoreDuplicates: true })
        .select("account_id");
      if (!nieuw?.length) continue;
      const { data: toestellen } = await db().from("profiel_push").select("id, endpoint, p256dh, auth, mislukt").eq("account_id", account);
      for (const t of toestellen ?? []) {
        try {
          await webpush.sendNotification(
            { endpoint: t.endpoint as string, keys: { p256dh: t.p256dh as string, auth: t.auth as string } },
            JSON.stringify({ titel: m.titel, tekst: m.tekst, pad: m.pad, tag: sleutel }),
            { TTL: 3 * 86400, urgency: "normal" },
          );
          await db().from("profiel_push").update({ laatst_ok: new Date().toISOString(), mislukt: 0 }).eq("id", t.id);
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          // 404/410: het toestel bestaat niet meer of de melding is uitgezet.
          if (code === 404 || code === 410 || (t.mislukt as number) >= 9) await db().from("profiel_push").delete().eq("id", t.id);
          else await db().from("profiel_push").update({ mislukt: (t.mislukt as number) + 1 }).eq("id", t.id);
        }
      }
    }
  } catch (e) {
    console.error("Pushmelding mislukt:", e instanceof Error ? e.message : e);
  }
}

/** Heeft dit account al een toestel voor meldingen? */
export async function aantalToestellen(accountId: string): Promise<number> {
  const { count } = await db().from("profiel_push").select("id", { count: "exact", head: true }).eq("account_id", accountId);
  return count ?? 0;
}
