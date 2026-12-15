import webpush from "web-push";
import { db } from "@/lib/supabase";
import { SPELER_VELDEN, metContacten } from "@/lib/jeugd/gegevens";
import { normaal, spelersVanAdres } from "./toegang";

/**
 * Meldingen op de gsm (web push) voor Mijn KWS.
 *
 * Enkel voor wat Spond niet zelf meldt: een nieuw verslag van de trainer, momenten voor een gesprek,
 * een antwoord van de jeugdcoördinator en een evaluatie om in te vullen.
 * De melding zegt wat er is en voor wie, nooit de inhoud: ze kan op een
 * vergrendeld scherm verschijnen.
 *
 * Elke melding komt ook in profiel_meldingen: het belletje bovenaan in Mijn
 * KWS. Dat werkt altijd, ook voor wie de meldingen op de gsm niet aanzette.
 * Zonder VAPID_PUBLIC_KEY en VAPID_PRIVATE_KEY gaat er niets naar de gsm.
 */

const ONDERWERP = "mailto:info@kwslinkhout.be";

export function publiekeSleutel(): string | null {
  return process.env.VAPID_PUBLIC_KEY?.trim() || null;
}

export function pushKlaar(): boolean {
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

/**
 * De accounts die deze speler in Mijn KWS zien (ouders, en de speler zelf vanaf
 * U15). Met enkelAdressen enkel die accounts (bij ouders die apart invullen
 * krijgt de andere ouder geen melding van wat niet voor hem bedoeld is).
 */
async function accountsVan(
  spelerId: string,
  rollen?: ("ouder" | "speler")[],
  enkelAdressen?: string[],
): Promise<{ voornaam: string; accounts: string[] }> {
  const { data } = await db().from("jeugd_spelers").select(SPELER_VELDEN).eq("id", spelerId).maybeSingle();
  if (!data) return { voornaam: "", accounts: [] };
  const s = metContacten(data);
  const enkel = enkelAdressen ? new Set(enkelAdressen.map(normaal)) : null;
  const adressen = [s.email, ...s.ouders.map((o) => o.email), ...s.contacten.map((c) => c.email)]
    .filter((e): e is string => Boolean(e))
    .map(normaal)
    .filter((e) => !enkel || enkel.has(e));
  if (!adressen.length) return { voornaam: s.voornaam, accounts: [] };
  const { data: accounts } = await db().from("profiel_accounts").select("id, email").in("email", [...new Set(adressen)]);
  // Dezelfde regel als bij het aanmelden: enkel wie de speler echt mag zien.
  const uit: string[] = [];
  for (const a of accounts ?? []) {
    if ((await spelersVanAdres(a.email as string)).some((m) => m.speler.id === spelerId && (!rollen || rollen.includes(m.rol)))) uit.push(a.id as string);
  }
  return { voornaam: s.voornaam, accounts: uit };
}

export type Melding = { titel: string; tekst: string; pad: string };

/** De soorten meldingen, op één plaats. */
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
  trainer: (spelerId: string, van: string) => (voornaam: string): Melding => ({
    titel: `Bericht van ${van}`,
    tekst: `Over ${voornaam}. Lees het en antwoord in Mijn KWS.`,
    pad: `/mijn-kws/speler/${spelerId}#trainer`,
  }),
  afspraak: (spelerId: string) => (voornaam: string): Melding => ({
    titel: "Gesprek met de trainer",
    tekst: `De trainer stelt een paar momenten voor een gesprek over ${voornaam} voor. Kies er een in Mijn KWS.`,
    pad: `/mijn-kws/speler/${spelerId}#afspraak`,
  }),
};

/**
 * Meldt iets over een speler aan de accounts die hem zien: in de lijst onder
 * het belletje, en op elk toestel waar de meldingen aanstaan. `sleutel` zorgt
 * dat niemand dezelfde melding twee keer krijgt. Faalt stil: een melding mag
 * nooit een actie van de trainer of coördinator tegenhouden.
 */
export async function meldOverSpeler(
  spelerId: string,
  sleutel: string,
  maak: (voornaam: string) => Melding,
  rollen?: ("ouder" | "speler")[],
  enkelAdressen?: string[],
): Promise<void> {
  try {
    const { voornaam, accounts } = await accountsVan(spelerId, rollen, enkelAdressen);
    if (!accounts.length) return;
    const m = maak(voornaam);
    const push = pushKlaar();
    for (const account of accounts) {
      const { data: nieuw } = await db()
        .from("profiel_meldingen")
        .upsert(
          { account_id: account, sleutel: sleutel.slice(0, 200), titel: m.titel.slice(0, 120), tekst: m.tekst.slice(0, 300), pad: m.pad },
          { onConflict: "account_id,sleutel", ignoreDuplicates: true },
        )
        .select("id");
      if (!nieuw?.length || !push) continue;
      const aantal = await aantalOngelezen(account);
      const { data: toestellen } = await db().from("profiel_push").select("id, endpoint, p256dh, auth, mislukt").eq("account_id", account);
      for (const t of toestellen ?? []) {
        try {
          await webpush.sendNotification(
            { endpoint: t.endpoint as string, keys: { p256dh: t.p256dh as string, auth: t.auth as string } },
            JSON.stringify({ titel: m.titel, tekst: m.tekst, pad: m.pad, tag: sleutel, aantal }),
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

export type BewaardeMelding = Melding & { id: string; aangemaakt: string; gelezen: string | null };

/** De laatste meldingen van een account, nieuwste eerst. */
export async function meldingenVan(accountId: string, aantal = 50): Promise<BewaardeMelding[]> {
  const { data } = await db()
    .from("profiel_meldingen")
    .select("id, titel, tekst, pad, aangemaakt, gelezen")
    .eq("account_id", accountId)
    .order("aangemaakt", { ascending: false })
    .limit(aantal);
  return (data ?? []) as BewaardeMelding[];
}

/** Hoeveel meldingen dit account nog niet gezien heeft (voor het bolletje). */
export async function aantalOngelezen(accountId: string): Promise<number> {
  const { count } = await db()
    .from("profiel_meldingen")
    .select("id", { count: "exact", head: true })
    .eq("account_id", accountId)
    .is("gelezen", null);
  return count ?? 0;
}

/** Alles als gelezen zetten: gebeurt bij het openen van de lijst. */
export async function allesGelezen(accountId: string): Promise<void> {
  await db().from("profiel_meldingen").update({ gelezen: new Date().toISOString() }).eq("account_id", accountId).is("gelezen", null);
}

/** Eén melding wissen, enkel van het eigen account. */
export async function wisMelding(accountId: string, id: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await db().from("profiel_meldingen").delete().eq("account_id", accountId).eq("id", id);
}

/** Alle meldingen van dit account wissen. */
export async function wisAlleMeldingen(accountId: string): Promise<void> {
  await db().from("profiel_meldingen").delete().eq("account_id", accountId);
}
