import webpush from "web-push";
import { db } from "@/lib/supabase";
import { pushKlaar, geldigToestel, type Toestel } from "@/lib/mijn-kws/push";
import type { Gebruiker } from "./toegang";

/**
 * Meldingen voor de trainers in het spelersdossier: het belletje bovenaan
 * /spelers en, wie dat aanzette, een melding op de gsm (web push). Hetzelfde
 * principe als in Mijn KWS: de melding zegt wat er is en over wie, nooit de
 * inhoud, want ze kan op een vergrendeld scherm verschijnen.
 *
 * Twee soorten:
 *   bericht    een ouder of speler stuurde een bericht: altijd meteen
 *   evaluatie  een speler of ouder vulde een evaluatie in: volgens de keuze
 *              van de trainer meteen, één keer per dag (19 uur), of niet
 */

export { geldigToestel, type Toestel };

export type Keuze = "direct" | "dag" | "uit";
export const KEUZES: Record<Keuze, string> = {
  direct: "Meteen, bij elke ingevulde evaluatie",
  dag: "Eén samenvatting per dag (rond 19 uur)",
  uit: "Geen meldingen over evaluaties",
};

export type Melding = { titel: string; tekst: string; pad: string };
export type BewaardeMelding = Melding & { id: string; aangemaakt: string; gelezen: string | null };

export async function bewaarToestel(gebruikerId: string, t: Toestel): Promise<boolean> {
  const { error } = await db()
    .from("jeugd_push")
    .upsert({ gebruiker_id: gebruikerId, endpoint: t.endpoint, p256dh: t.keys.p256dh, auth: t.keys.auth, mislukt: 0 }, { onConflict: "endpoint" });
  return !error;
}

export async function verwijderToestel(gebruikerId: string, endpoint: string): Promise<void> {
  await db().from("jeugd_push").delete().eq("gebruiker_id", gebruikerId).eq("endpoint", endpoint);
}

export async function aantalToestellen(gebruikerId: string): Promise<number> {
  const { count } = await db().from("jeugd_push").select("id", { count: "exact", head: true }).eq("gebruiker_id", gebruikerId);
  return count ?? 0;
}

export async function meldingenVan(gebruikerId: string, aantal = 50): Promise<BewaardeMelding[]> {
  const { data } = await db()
    .from("jeugd_meldingen")
    .select("id, titel, tekst, pad, aangemaakt, gelezen")
    .eq("gebruiker_id", gebruikerId)
    .order("aangemaakt", { ascending: false })
    .limit(aantal);
  return (data ?? []) as BewaardeMelding[];
}

export async function aantalOngelezen(gebruikerId: string): Promise<number> {
  const { count } = await db()
    .from("jeugd_meldingen")
    .select("id", { count: "exact", head: true })
    .eq("gebruiker_id", gebruikerId)
    .is("gelezen", null);
  return count ?? 0;
}

export async function allesGelezen(gebruikerId: string): Promise<void> {
  await db().from("jeugd_meldingen").update({ gelezen: new Date().toISOString() }).eq("gebruiker_id", gebruikerId).is("gelezen", null);
}

export async function wisMelding(gebruikerId: string, id: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await db().from("jeugd_meldingen").delete().eq("gebruiker_id", gebruikerId).eq("id", id);
}

export async function wisAlleMeldingen(gebruikerId: string): Promise<void> {
  await db().from("jeugd_meldingen").delete().eq("gebruiker_id", gebruikerId);
}

/** Naar de toestellen van één gebruiker; ruimt toestellen op die niet meer bestaan. Geeft terug of er minstens één toestel bereikt werd. */
export async function pushNaar(gebruikerId: string, m: Melding, tag: string): Promise<boolean> {
  if (!pushKlaar()) return false;
  const { data: toestellen } = await db().from("jeugd_push").select("id, endpoint, p256dh, auth, mislukt").eq("gebruiker_id", gebruikerId);
  if (!toestellen?.length) return false;
  const aantal = await aantalOngelezen(gebruikerId);
  let bereikt = false;
  for (const t of toestellen) {
    try {
      await webpush.sendNotification(
        { endpoint: t.endpoint as string, keys: { p256dh: t.p256dh as string, auth: t.auth as string } },
        JSON.stringify({ titel: m.titel, tekst: m.tekst, pad: m.pad, tag, aantal }),
        { TTL: 3 * 86400, urgency: "normal" },
      );
      bereikt = true;
      await db().from("jeugd_push").update({ laatst_ok: new Date().toISOString(), mislukt: 0 }).eq("id", t.id);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410 || (t.mislukt as number) >= 9) await db().from("jeugd_push").delete().eq("id", t.id);
      else await db().from("jeugd_push").update({ mislukt: (t.mislukt as number) + 1 }).eq("id", t.id);
    }
  }
  return bereikt;
}

/**
 * Bewaart de melding onder het belletje van elke gebruiker en stuurt ze naar
 * de gsm (`push` false: enkel het belletje). Geeft per gebruiker terug of een
 * toestel bereikt werd, zodat de oproeper kan terugvallen op een mail. Faalt
 * stil: een melding mag nooit een actie van ouders of spelers tegenhouden.
 */
export async function meldGebruikers(ids: string[], sleutel: string, m: Melding, push = true): Promise<Map<string, boolean>> {
  const uit = new Map<string, boolean>();
  for (const id of [...new Set(ids)]) {
    try {
      const { data: nieuw } = await db()
        .from("jeugd_meldingen")
        .upsert(
          { gebruiker_id: id, sleutel: sleutel.slice(0, 200), titel: m.titel.slice(0, 120), tekst: m.tekst.slice(0, 300), pad: m.pad.slice(0, 200) },
          { onConflict: "gebruiker_id,sleutel", ignoreDuplicates: true },
        )
        .select("id");
      uit.set(id, Boolean(nieuw?.length) && push ? await pushNaar(id, m, sleutel) : false);
    } catch (e) {
      console.error("Melding trainer mislukt:", e instanceof Error ? e.message : e);
      uit.set(id, false);
    }
  }
  return uit;
}

type TrainerRij = Pick<Gebruiker, "id" | "naam" | "email" | "ploegen"> & { melding_evaluaties: Keuze };

/** De trainers (rol trainer) van minstens een van deze ploegen. */
export async function trainersVan(ploegIds: string[]): Promise<TrainerRij[]> {
  if (!ploegIds.length) return [];
  const { data } = await db()
    .from("jeugd_gebruikers")
    .select("id, naam, email, ploegen, melding_evaluaties")
    .eq("rol", "trainer")
    .overlaps("ploegen", ploegIds);
  return (data ?? []) as TrainerRij[];
}

/**
 * Een speler of ouder diende een evaluatie in: melding aan de trainers van de
 * ploeg, volgens hun keuze. "dag" komt enkel onder het belletje; de
 * samenvatting op de gsm volgt 's avonds (zie meldDagSamenvatting).
 */
export async function meldEvaluatieIngevuld(o: {
  evaluatieId: string;
  rondeId: string;
  ronde: string;
  ploegId: string | null;
  spelerId: string;
  voornaam: string;
  rol: "speler" | "ouders";
  /** Vullen de ouders apart in: de naam van de ouder die indiende. */
  ouder?: string | null;
}): Promise<void> {
  try {
    if (!o.ploegId) return;
    const trainers = (await trainersVan([o.ploegId])).filter((t) => t.melding_evaluaties !== "uit");
    if (!trainers.length) return;
    const m: Melding = {
      titel:
        o.rol !== "ouders"
          ? `${o.voornaam} vulde de evaluatie in`
          : o.ouder
            ? `${o.ouder}, ouder van ${o.voornaam}, vulde de evaluatie in`
            : `Ouders van ${o.voornaam} vulden de evaluatie in`,
      tekst: o.ronde,
      pad: `/spelers/evaluaties/${o.rondeId}`,
    };
    const sleutel = `evaluatie:${o.evaluatieId}`;
    const direct = trainers.filter((t) => t.melding_evaluaties === "direct").map((t) => t.id);
    const dag = trainers.filter((t) => t.melding_evaluaties === "dag").map((t) => t.id);
    if (direct.length) await meldGebruikers(direct, sleutel, m, true);
    if (dag.length) await meldGebruikers(dag, sleutel, m, false);
  } catch (e) {
    console.error("Melding ingevulde evaluatie mislukt:", e instanceof Error ? e.message : e);
  }
}

/** Voor wie "dag" koos: één melding op de gsm met het aantal evaluaties van de voorbije 24 uur. */
export async function meldDagSamenvatting(): Promise<{ trainers: number; verstuurd: number }> {
  const { data: wie } = await db().from("jeugd_gebruikers").select("id").eq("rol", "trainer").eq("melding_evaluaties", "dag");
  let verstuurd = 0;
  const sinds = new Date(Date.now() - 864e5).toISOString();
  const vandaag = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });
  for (const { id } of wie ?? []) {
    const { count } = await db()
      .from("jeugd_meldingen")
      .select("id", { count: "exact", head: true })
      .eq("gebruiker_id", id)
      .like("sleutel", "evaluatie:%")
      .gte("aangemaakt", sinds);
    if (!count) continue;
    const m: Melding = {
      titel: count === 1 ? "1 evaluatie ingevuld vandaag" : `${count} evaluaties ingevuld vandaag`,
      tekst: "Door spelers of ouders van je ploeg. Bekijk ze in het spelersdossier.",
      pad: "/spelers/trainer#evaluaties",
    };
    if (await pushNaar(id as string, m, `dag:${vandaag}`)) verstuurd++;
  }
  return { trainers: wie?.length ?? 0, verstuurd };
}
