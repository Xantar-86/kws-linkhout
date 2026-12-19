import { db } from "@/lib/supabase";
import { magPloeg, type Gebruiker } from "./toegang";
import type { Antwoorden } from "./vragen";
import { TOON_DEMO, isDemo, isDemoGebruiker } from "./demo";

/**
 * Het vak "Vraag of opmerking enkel voor de jeugdcoördinator" (o11) bij de
 * vragen voor de ouders. De trainer ziet het niet. Coördinator en bestuur
 * lezen het op de coördinatorpagina; bij elke nieuwe of gewijzigde
 * opmerking vertrekt een mail naar de coördinatoren van de ploeg, het hele
 * bestuur en de extra adressen die de beheerder instelt.
 */

export const VERTROUWELIJK_ID = "o11";
const SLEUTEL_MAIL = "coordinator_mail";

/** Coördinator en bestuur lezen het vertrouwelijke vak, trainers niet. */
export function leestVertrouwelijk(ik: Pick<Gebruiker, "rol">): boolean {
  return ik.rol !== "trainer";
}

/** Opvulling zoals "/", "nihil" of "geen opmerkingen": geen echte boodschap voor de coördinator. */
const OPVULLING =
  /^(?:[\s/\\.\-_x*]*|nihil|niets|niks|geen|nee|neen|nope|nvt|n\.?v\.?t|nstr|niet van toepassing|geen (?:opmerkingen?|vragen|vragen of opmerkingen)|(?:nee|neen),? (?:hoor|bedankt|dank (?:u|je))|niets (?:te melden|speciaals?)|(?:momenteel|voorlopig|nu) (?:niet|niets)|alles (?:ok[eé]?|goed|in orde)|ok[eé]?)$/i;

export function vertrouwelijkeTekst(a: Antwoorden | null | undefined): string {
  const t = a?.teksten?.[VERTROUWELIJK_ID]?.trim() ?? "";
  return OPVULLING.test(t.replace(/[.!\s]+$/, "")) ? "" : t;
}

// ---------------------------------------------------------------------------
// Instelling: naar welk adres de melding gaat

export async function coordinatorMail(): Promise<string> {
  const { data } = await db().from("jeugd_instellingen").select("waarde").eq("sleutel", SLEUTEL_MAIL).maybeSingle();
  return (data?.waarde as string | null) ?? "";
}

export async function zetCoordinatorMail(waarde: string, door: string): Promise<void> {
  const { error } = await db()
    .from("jeugd_instellingen")
    .upsert({ sleutel: SLEUTEL_MAIL, waarde, gewijzigd: new Date().toISOString(), gewijzigd_door: door });
  if (error) throw new Error(error.message);
}

/**
 * Wie de mail krijgt over een opmerking of een bericht van ouders: de
 * coördinatoren van de ploeg, het hele bestuur (dat telt ook als
 * coördinator) en de extra adressen uit Beheer. In testmodus enkel het
 * testadres; bij een demospeler nooit een echt adres.
 */
export async function coordinatorOntvangers(spelerId: string, ploegIds: string[]): Promise<string[]> {
  const test = process.env.EVALUATIE_MAIL_TEST?.trim();
  if (test) return [test];
  if (isDemo(spelerId)) return [];
  const [{ data, error }, extra] = await Promise.all([
    db().from("jeugd_gebruikers").select("email, rol, ploegen").in("rol", ["bestuur", "coordinator"]),
    coordinatorMail(),
  ]);
  if (error) throw new Error(error.message);
  const uit = new Set<string>();
  for (const g of (data ?? []) as { email: string | null; rol: string; ploegen: string[] | null }[]) {
    if (isDemoGebruiker(g)) continue;
    if (g.rol === "coordinator" && !(g.ploegen ?? []).some((p) => ploegIds.includes(p))) continue;
    for (const a of adressen(g.email ?? "")) uit.add(a);
  }
  for (const a of adressen(extra)) uit.add(a);
  return [...uit];
}

export function adressen(waarde: string): string[] {
  return waarde
    .split(/[,;\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s));
}

// ---------------------------------------------------------------------------
// Lijst voor de coördinatorpagina

export type Opmerking = {
  id: string;
  ronde_id: string;
  speler_id: string;
  ploeg_id: string | null;
  /** Vullen de ouders apart in: het adres van de ouder die dit schreef. */
  ouder: string | null;
  tekst: string;
  ingevuld_door: string | null;
  ingediend: string;
  afgehandeld: string | null;
  afgehandeld_door: string | null;
};

type Rij = {
  id: string;
  ronde_id: string;
  speler_id: string;
  ploeg_id: string | null;
  ouder: string | null;
  antwoorden: Antwoorden;
  ingevuld_door: string | null;
  ingediend: string;
  vertrouwelijk_afgehandeld: string | null;
  vertrouwelijk_afgehandeld_door: string | null;
};

/** Alle ingediende vertrouwelijke opmerkingen die deze gebruiker mag lezen, nieuwste eerst. */
export async function opmerkingen(ik: Gebruiker): Promise<Opmerking[]> {
  if (!leestVertrouwelijk(ik)) return [];
  const { data, error } = await db()
    .from("jeugd_evaluaties")
    .select("id, ronde_id, speler_id, ploeg_id, ouder, antwoorden, ingevuld_door, ingediend, vertrouwelijk_afgehandeld, vertrouwelijk_afgehandeld_door")
    .eq("rol", "ouders")
    .not("ingediend", "is", null)
    .not(`antwoorden->teksten->>${VERTROUWELIJK_ID}`, "is", null)
    .order("ingediend", { ascending: false })
    .range(0, 1999);
  if (error) throw new Error(`Opmerkingen: ${error.message}`);
  return ((data ?? []) as Rij[])
    .filter((r) => TOON_DEMO || !isDemo(r.speler_id))
    .filter((r) => (r.ploeg_id ? magPloeg(ik, r.ploeg_id) : ik.rol === "bestuur"))
    .map((r) => ({
      id: r.id,
      ronde_id: r.ronde_id,
      speler_id: r.speler_id,
      ploeg_id: r.ploeg_id,
      ouder: r.ouder,
      tekst: vertrouwelijkeTekst(r.antwoorden),
      ingevuld_door: r.ingevuld_door,
      ingediend: r.ingediend,
      afgehandeld: r.vertrouwelijk_afgehandeld,
      afgehandeld_door: r.vertrouwelijk_afgehandeld_door,
    }))
    .filter((o) => o.tekst);
}

export async function aantalOpen(ik: Gebruiker): Promise<number> {
  if (!leestVertrouwelijk(ik)) return 0;
  return (await opmerkingen(ik)).filter((o) => !o.afgehandeld).length;
}

// ---------------------------------------------------------------------------
// Melding per mail

const ROOD = "#b91c1c";
const INKT = "#120c0d";
const ZAND = "#f4f1ec";
const GRIJS = "#6b7280";
const TEKST = "#334155";

function ontsnap(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function afzender(): string {
  return process.env.SOCIAL_MAIL_FROM ?? "KWS Linkhout <onboarding@resend.dev>";
}

export function meldingMail(m: { speler: string; ploeg: string; ronde: string; door: string | null; tekst: string; link: string; basis: string; gewijzigd: boolean }) {
  const onderwerp = `${m.gewijzigd ? "Aangepaste" : "Nieuwe"} vertrouwelijke opmerking: ${m.speler} (${m.ploeg})`;
  const html = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${ZAND}" style="width:100%;border-collapse:collapse;background:${ZAND};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td style="padding:20px 10px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse;background:#ffffff;border-radius:14px;overflow:hidden">
  <tr><td bgcolor="${INKT}" style="background:${INKT};padding:18px 24px">
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
      <td style="padding-right:12px;vertical-align:middle"><img src="${m.basis}/images/kwslinkhout-logo.png" width="44" height="44" alt="KWS Linkhout" style="display:block;width:44px;height:44px"></td>
      <td style="vertical-align:middle"><div style="color:#ffffff;font-size:15px;font-weight:700;letter-spacing:0.02em">K.W.S. LINKHOUT</div><div style="color:#c9c2c0;font-size:12px">Spelersdossier &middot; enkel voor de jeugdco&ouml;rdinator</div></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:26px 24px 8px 24px">
    <h1 style="margin:0 0 2px 0;font-size:22px;line-height:1.3;color:${ROOD}">${m.gewijzigd ? "Aangepaste" : "Nieuwe"} vertrouwelijke opmerking</h1>
    <p style="margin:0 0 18px 0;font-size:14px;color:${GRIJS}">${ontsnap(m.speler)} &middot; ${ontsnap(m.ploeg)} &middot; ${ontsnap(m.ronde)}</p>
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.65;color:${TEKST}">De ouders${m.door ? ` (${ontsnap(m.door)})` : ""} schreven in de evaluatie een opmerking die enkel voor de jeugdco&ouml;rdinator bedoeld is. De trainer ziet ze niet.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border-left:4px solid ${ROOD};margin:6px 0 18px 0">
      <tr><td style="padding:4px 0 4px 14px;font-size:15px;line-height:1.65;color:${INKT};white-space:pre-wrap">${ontsnap(m.tekst)}</td></tr>
    </table>
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 18px 0"><tr>
      <td bgcolor="${ROOD}" style="background:${ROOD};border-radius:10px"><a href="${ontsnap(m.link)}" style="display:inline-block;padding:12px 20px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none">Bekijk op de co&ouml;rdinatorpagina &rarr;</a></td>
    </tr></table>
    <p style="margin:0 0 18px 0;font-size:13px;line-height:1.6;color:${GRIJS}">Duid de opmerking daar aan als afgehandeld zodra je ze opgevolgd hebt. Deze mail bevat gegevens over een minderjarige: stuur hem niet door.</p>
  </td></tr>
</table>
</td></tr>
</table>`;
  const tekst = `${onderwerp}\n\n${m.speler}, ${m.ploeg}, ${m.ronde}\nIngevuld door: ${m.door ?? "onbekend"}\n\n${m.tekst}\n\nBekijk op de coördinatorpagina: ${m.link}`;
  return { onderwerp, html, tekst };
}

/**
 * Stuurt de melding naar de coördinatoren en het bestuur. Faalt nooit naar de
 * ouders toe: een probleem met de mail mag het versturen niet tegenhouden.
 */
export async function meld(opts: {
  evaluatieId: string;
  spelerId: string;
  ploegId: string | null;
  ronde: string;
  door: string | null;
  tekst: string;
  basis: string;
  gewijzigd: boolean;
}): Promise<boolean> {
  try {
    const naar = await coordinatorOntvangers(opts.spelerId, opts.ploegId ? [opts.ploegId] : []);
    const key = process.env.RESEND_API_KEY;
    if (!naar.length || !key) return false;
    const [{ data: s }, { data: p }] = await Promise.all([
      db().from("jeugd_spelers").select("voornaam, achternaam").eq("id", opts.spelerId).maybeSingle(),
      opts.ploegId ? db().from("jeugd_ploegen").select("kort").eq("id", opts.ploegId).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const m = meldingMail({
      speler: s ? `${s.voornaam} ${s.achternaam}` : "Onbekende speler",
      ploeg: (p?.kort as string | undefined) ?? "ploeg onbekend",
      ronde: opts.ronde,
      door: opts.door,
      tekst: opts.tekst,
      link: `${opts.basis}/spelers/coordinator#opmerkingen`,
      basis: opts.basis,
      gewijzigd: opts.gewijzigd,
    });
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ from: afzender(), to: naar, subject: m.onderwerp, html: m.html, text: m.tekst }),
    });
    if (!r.ok) {
      console.error("[spelersdossier] melding vertrouwelijk: Resend", r.status, await r.text());
      return false;
    }
    await db().from("jeugd_evaluaties").update({ vertrouwelijk_gemeld: new Date().toISOString() }).eq("id", opts.evaluatieId);
    return true;
  } catch (e) {
    console.error("[spelersdossier] melding vertrouwelijk mislukt", e);
    return false;
  }
}
