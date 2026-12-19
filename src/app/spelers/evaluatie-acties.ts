"use server";

import { randomBytes, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { MELDINGEN, meldOverSpeler } from "@/lib/mijn-kws/push";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { magEvaluatieInvullen, magKeepers, magPloeg, magSpeler, vereisGebruiker, type Gebruiker } from "@/lib/jeugd/toegang";
import {
  evaluatie,
  evaluatieVanSpeler,
  evaluatieVanToken,
  gesprekVoor,
  instellingen,
  isKeeper,
  isOpen,
  profielVan,
  ronde as leesRonde,
  vandaag,
  zorgVoorEvaluaties,
  type Ronde,
  oudersVanSpeler,
} from "@/lib/jeugd/evaluatie";
import { KEEPER_VANAF, ontbrekend, schoonmaken, type EigenVraag, type EvalRol } from "@/lib/jeugd/vragen";

const ROLLEN: EvalRol[] = ["trainer", "speler", "ouders"];
import { seizoenNaam } from "@/lib/jeugd/spond";
import type { Staat } from "./acties";
import { basisUrl } from "@/lib/jeugd/url";
import { leestVertrouwelijk, meld, vertrouwelijkeTekst } from "@/lib/jeugd/vertrouwelijk";
import { testAdres, verstuurPloeg } from "@/lib/jeugd/clubmail-versturen";
import { herinneringMails, herinneringPlan, verstuurHerinneringen } from "@/lib/jeugd/herinnering";
import { zetOudersApart } from "@/lib/jeugd/apart-zetten";
import { naamVanOuder } from "@/lib/jeugd/apart";
import { naVerslagStap } from "@/lib/jeugd/verslagmail";
import { meldEvaluatieIngevuld } from "@/lib/jeugd/meldingen";
import { speler as leesSpeler } from "@/lib/jeugd/gegevens";
import { magMailen } from "@/lib/jeugd/toegang";
import { datumLang } from "./Onderdelen";
import { REDENEN, UITLEG_MAX } from "@/lib/jeugd/niet-ingevuld";
import { antwoordVoorbeeld, clubBerichtVoorbeeld, ontvangers, verstuurAntwoord, verstuurClubBericht } from "@/lib/jeugd/antwoord";

const DATUM = /^\d{4}-\d{2}-\d{2}$/;

/** Gesprek uit het formulier: standaard enkel op vraag. */
function gesprekKeuze(form: FormData): Ronde["gesprek"] {
  return form.get("gesprek") === "iedereen" ? "iedereen" : "op_vraag";
}

// ---------------------------------------------------------------------------
// Evaluaties opmaken: de trainer kiest ploeg, vragen en einddatum, en zet ze online.

function magRonde(ik: Gebruiker, r: Pick<Ronde, "ploegen">): boolean {
  return ik.beheerder || (r.ploegen.length > 0 && r.ploegen.every((p) => magPloeg(ik, p)));
}

async function rondeMetToegang(id: string) {
  const ik = await vereisGebruiker();
  const r = await leesRonde(id);
  if (!r || !magRonde(ik, r)) return null;
  return { ik, r };
}

async function inVolgorde(ploegen: string[]): Promise<string[]> {
  const { data } = await db().from("jeugd_ploegen").select("id").in("id", ploegen).order("volgorde");
  return (data ?? []).map((p) => p.id as string);
}

export async function rondeMaken(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const naam = String(form.get("naam") ?? "").trim().slice(0, 120);
  const tot = String(form.get("open_tot") ?? "");
  const ploegen = form.getAll("ploegen").map(String);
  if (!naam) return { fout: "Geef de evaluatie een naam, bv. Winterstop U13." };
  if (!DATUM.test(tot) || tot < vandaag()) return { fout: "Kies tot wanneer er ingevuld kan worden." };
  if (!ploegen.length) return { fout: "Kies minstens één ploeg." };
  if (!ploegen.every((p) => magPloeg(ik, p))) return { fout: "Je kunt enkel een evaluatie maken voor je eigen ploegen." };
  const { data, error } = await db()
    .from("jeugd_rondes")
    .insert({
      naam,
      seizoen: seizoenNaam(),
      open_tot: tot,
      ploegen: await inVolgorde(ploegen),
      aangemaakt_door: ik.naam,
      gesprek: gesprekKeuze(form),
    })
    .select("id")
    .single();
  if (error) return { fout: `Bewaren mislukt: ${error.message}` };
  revalidatePath("/spelers/evaluaties");
  redirect(`/spelers/evaluaties/${data.id}/vragen`);
}

export async function vragenBewaren(_vorige: Staat, form: FormData): Promise<Staat> {
  const t = await rondeMetToegang(String(form.get("id") ?? ""));
  if (!t) return { fout: "Geen toegang tot deze evaluatie." };
  if (t.r.status !== "concept") return { fout: "Deze evaluatie staat al online; de vragen liggen vast." };
  // De standaardvragen liggen vast; enkel de eigen vragen van de trainer worden bewaard.
  let ruw: { eigen?: unknown[] };
  try {
    ruw = JSON.parse(String(form.get("instellingen") ?? "{}"));
  } catch {
    return { fout: "De vragen konden niet gelezen worden." };
  }
  const eigen: EigenVraag[] = [];
  for (const x of Array.isArray(ruw.eigen) ? ruw.eigen : []) {
    const v = (x ?? {}) as Record<string, unknown>;
    const rol = v.rol === "beide" || ROLLEN.includes(v.rol as EvalRol) ? (v.rol as EigenVraag["rol"]) : null;
    const tekst = typeof v.tekst === "string" ? v.tekst.trim().slice(0, 200) : "";
    const ik = typeof v.ik === "string" ? v.ik.trim().slice(0, 200) : "";
    if (!rol || !tekst || eigen.length >= 20) continue;
    const id = typeof v.id === "string" && /^x[a-z0-9]{6,12}$/.test(v.id) ? v.id : `x${randomBytes(5).toString("hex")}`;
    eigen.push({ id, rol, soort: v.soort === "tekst" ? "tekst" : "score", tekst, ...(rol === "beide" && ik ? { ik } : {}) });
  }
  const { error } = await db().from("jeugd_rondes").update({ keuze: null, eigen }).eq("id", t.r.id);
  if (error) return { fout: `Bewaren mislukt: ${error.message}` };
  revalidatePath(`/spelers/evaluaties/${t.r.id}`, "layout");
  if (form.get("verder") === "1") redirect(`/spelers/evaluaties/${t.r.id}/overzicht`);
  return { ok: "Bewaard." };
}

export async function rondeVersturen(_vorige: Staat, form: FormData): Promise<Staat> {
  const t = await rondeMetToegang(String(form.get("id") ?? ""));
  if (!t) return { fout: "Geen toegang tot deze evaluatie." };
  if (t.r.status !== "concept") redirect(`/spelers/evaluaties/${t.r.id}`);
  const tot = String(form.get("open_tot") ?? "");
  if (!DATUM.test(tot) || tot < vandaag()) return { fout: "De einddatum ligt in het verleden. Kies een nieuwe." };
  const { data, error } = await db()
    .from("jeugd_rondes")
    .update({
      status: "verstuurd",
      open_van: vandaag(),
      open_tot: tot,
      verstuurd: new Date().toISOString(),
    })
    .eq("id", t.r.id)
    .select("*")
    .single();
  if (error) return { fout: `Online zetten mislukt: ${error.message}` };
  await zorgVoorEvaluaties(data as Ronde);
  revalidatePath("/spelers/evaluaties", "layout");
  redirect(`/spelers/evaluaties/${t.r.id}`);
}

export async function rondeAanpassen(_vorige: Staat, form: FormData): Promise<Staat> {
  const t = await rondeMetToegang(String(form.get("id") ?? ""));
  if (!t) return { fout: "Geen toegang tot deze evaluatie." };
  const naam = String(form.get("naam") ?? "").trim().slice(0, 120);
  const tot = String(form.get("open_tot") ?? "");
  if (!naam || !DATUM.test(tot)) return { fout: "Vul een naam en een geldige einddatum in." };
  const velden: Record<string, unknown> = { naam, open_tot: tot };
  if (form.has("gesprek")) velden.gesprek = gesprekKeuze(form);
  const ploegen = form.getAll("ploegen").map(String);
  if (t.r.status === "concept" && ploegen.length) {
    if (!ploegen.every((p) => magPloeg(t.ik, p))) return { fout: "Je kunt enkel je eigen ploegen kiezen." };
    velden.ploegen = await inVolgorde(ploegen);
  }
  const { data, error } = await db().from("jeugd_rondes").update(velden).eq("id", t.r.id).select("*").single();
  if (error) return { fout: `Bewaren mislukt: ${error.message}` };
  if (t.r.status === "verstuurd") await zorgVoorEvaluaties(data as Ronde);
  revalidatePath(`/spelers/evaluaties/${t.r.id}`, "layout");
  return { ok: "Bewaard." };
}

export async function rondeVerwijderen(_vorige: Staat, form: FormData): Promise<Staat> {
  const t = await rondeMetToegang(String(form.get("id") ?? ""));
  if (!t) return { fout: "Geen toegang tot deze evaluatie." };
  const { error } = await db().from("jeugd_rondes").delete().eq("id", t.r.id);
  if (error) return { fout: `Verwijderen mislukt: ${error.message}` };
  revalidatePath("/spelers/evaluaties", "layout");
  redirect("/spelers/evaluaties");
}

/**
 * De trainer maakt een gesprek verplicht voor een speler (of niet meer). De
 * ouders krijgen dan geen keuze, maar lezen dat de trainer een gesprek wil.
 */
export async function gesprekVerplichten(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const r = await leesRonde(String(form.get("ronde") ?? ""));
  const spelerId = String(form.get("speler") ?? "");
  if (!r) return { fout: "Evaluatie niet gevonden." };
  if (r.gesprek === "iedereen") return { fout: "Bij deze evaluatie is er al een gesprek met elke speler." };
  const tr = await evaluatieVanSpeler(r.id, spelerId, "trainer");
  if (!tr?.ploeg_id || !magPloeg(ik, tr.ploeg_id)) return { fout: "Geen toegang tot deze speler." };
  const aan = form.get("aan") === "1";
  const lijst = new Set(r.gesprek_spelers ?? []);
  if (aan) lijst.add(spelerId);
  else lijst.delete(spelerId);
  const { error } = await db().from("jeugd_rondes").update({ gesprek_spelers: [...lijst] }).eq("id", r.id);
  if (error) return { fout: `Bewaren mislukt: ${error.message}` };
  revalidatePath(`/spelers/evaluaties/${r.id}`, "layout");
  if (!aan) return { ok: "De ouders kiezen weer zelf." };
  // Hebben de ouders hun vragen al doorgestuurd, dan lezen ze nergens dat de trainer een gesprek wil.
  const ou = await oudersVanSpeler(r.id, spelerId);
  return {
    ok: ou.some((e) => e.ingediend)
      ? "Gesprek gevraagd. De ouders vulden al in en weten het nog niet: stel bij de speler een paar momenten voor, dan krijgen ze een mail."
      : "Gesprek gevraagd.",
  };
}

/**
 * Een speler als keeper aanduiden in deze ronde: trainer en speler krijgen dan
 * de keepersevaluatie. Kan zolang de ronde loopt; wat al ingevuld is, blijft
 * bewaard maar telt enkel mee als de vraag ook in de nieuwe versie staat.
 */
export async function keeperZetten(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const r = await leesRonde(String(form.get("ronde") ?? ""));
  const spelerId = String(form.get("speler") ?? "");
  if (!r) return { fout: "Evaluatie niet gevonden." };
  const tr = await evaluatieVanSpeler(r.id, spelerId, "trainer");
  if (!tr?.ploeg_id || !magPloeg(ik, tr.ploeg_id)) return { fout: "Geen toegang tot deze speler." };
  if ((tr.u ?? 13) < KEEPER_VANAF) return { fout: `Een aparte keepersevaluatie is er pas vanaf U${KEEPER_VANAF}.` };
  const aan = form.get("aan") === "1";
  const lijst = new Set(r.keeper_spelers ?? []);
  if (aan) lijst.add(spelerId);
  else lijst.delete(spelerId);
  const { error } = await db().from("jeugd_rondes").update({ keeper_spelers: [...lijst] }).eq("id", r.id);
  if (error) return { fout: `Bewaren mislukt: ${error.message}` };
  revalidatePath(`/spelers/evaluaties/${r.id}`, "layout");
  return { ok: aan ? "Keeper." : "Veldspeler." };
}

// ---------------------------------------------------------------------------
// Invullen door de trainer (aangemeld)

export async function trainerBewaren(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const e = await evaluatie(String(form.get("id") ?? ""));
  if (!e || e.rol !== "trainer" || !e.ploeg_id || !magPloeg(ik, e.ploeg_id)) return { fout: "Geen toegang tot deze evaluatie." };
  if (!magEvaluatieInvullen(ik, e.ploeg_id)) return { fout: "Enkel de trainer van de ploeg vult deze evaluatie in. Bestuur en coördinator kijken mee." };
  let ruw: unknown;
  try {
    ruw = JSON.parse(String(form.get("antwoorden") ?? "{}"));
  } catch {
    return { fout: "De antwoorden konden niet gelezen worden." };
  }
  const r = await leesRonde(e.ronde_id);
  if (!r) return { fout: "Evaluatie niet gevonden." };
  const inst = instellingen(r);
  const profiel = profielVan(e, r);
  const antwoorden = schoonmaken("trainer", profiel, ruw, inst);
  const indienen = form.get("indienen") === "1";
  if (indienen) {
    const mist = ontbrekend("trainer", profiel, antwoorden, inst);
    if (mist.length) return { fout: `Nog ${mist.length} ${mist.length === 1 ? "score" : "scores"} open. Die zijn rood aangeduid.` };
  }
  const { error } = await db()
    .from("jeugd_evaluaties")
    .update({
      antwoorden,
      ingevuld_door: ik.naam,
      ingediend: indienen ? new Date().toISOString() : e.ingediend,
      bijgewerkt: new Date().toISOString(),
      ...(indienen ? { niet_ingevuld_reden: null, niet_ingevuld_op: null, niet_ingevuld_door: null } : {}),
    })
    .eq("id", e.id);
  if (error) return { fout: `Bewaren mislukt: ${error.message}` };
  revalidatePath(`/spelers/evaluaties/${e.ronde_id}`, "layout");
  revalidatePath(`/spelers/speler/${e.speler_id}`);
  return { ok: indienen ? "Ingediend. Aanpassen mag nog." : "Tussentijds bewaard." };
}

/**
 * De evaluatie afsluiten zonder in te vullen (bv. langdurig gekwetst), of dat
 * weer ongedaan maken. Voor de trainer en de keeperstrainer; coördinator,
 * bestuur en beheerder mogen het ook. Er volgt geen verslag; speler en ouders
 * kunnen nog invullen maar krijgen geen herinneringen meer.
 */
export async function nietInvullen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const e = await evaluatie(String(form.get("id") ?? ""));
  if (!e || (e.rol !== "trainer" && e.rol !== "keeperstrainer")) return { fout: "Geen toegang tot deze evaluatie." };
  const mag =
    e.rol === "keeperstrainer"
      ? magKeepers(ik) || (e.ploeg_id ? magMailen(ik, e.ploeg_id) : false)
      : Boolean(e.ploeg_id) && (magEvaluatieInvullen(ik, e.ploeg_id!) || magMailen(ik, e.ploeg_id!));
  if (!mag) return { fout: "Enkel de trainer of de jeugdcoördinator kan dit." };
  const terug = form.get("terug") === "1";
  let velden: { niet_ingevuld_reden: string | null; niet_ingevuld_op: string | null; niet_ingevuld_door: string | null };
  if (terug) {
    velden = { niet_ingevuld_reden: null, niet_ingevuld_op: null, niet_ingevuld_door: null };
  } else {
    if (e.ingediend) return { fout: "Deze evaluatie is al ingediend." };
    const reden = REDENEN.find((x) => x.id === String(form.get("reden") ?? ""));
    if (!reden) return { fout: "Kies een reden." };
    const uitleg = String(form.get("uitleg") ?? "").replace(/\s+/g, " ").trim().slice(0, UITLEG_MAX);
    if (reden.id === "andere" && !uitleg) return { fout: "Schrijf kort welke reden." };
    velden = {
      niet_ingevuld_reden: uitleg ? (reden.id === "andere" ? uitleg : `${reden.tekst}: ${uitleg}`) : reden.tekst,
      niet_ingevuld_op: new Date().toISOString(),
      niet_ingevuld_door: ik.naam,
    };
  }
  const { error } = await db().from("jeugd_evaluaties").update(velden).eq("id", e.id);
  if (error) return { fout: `Bewaren mislukt: ${error.message}` };
  revalidatePath(`/spelers/evaluaties/${e.ronde_id}`, "layout");
  revalidatePath("/spelers/keepers", "layout");
  revalidatePath("/spelers/trainer");
  revalidatePath(`/spelers/speler/${e.speler_id}`);
  return { ok: terug ? "Je kan de evaluatie weer invullen." : "Afgesloten zonder invullen." };
}

/**
 * De keeperstrainer bewaart zijn evaluatie van een keeper: dezelfde vragen als
 * de trainer. Hij mag elke keeper doen, ook buiten zijn eigen ploegen.
 */
export async function keeperstrainerBewaren(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  if (!magKeepers(ik)) return { fout: "Enkel de keeperstrainer vult de keepersevaluatie in." };
  const e = await evaluatie(String(form.get("id") ?? ""));
  if (!e || e.rol !== "keeperstrainer") return { fout: "Geen toegang tot deze evaluatie." };
  const r = await leesRonde(e.ronde_id);
  if (!r) return { fout: "Evaluatie niet gevonden." };
  if (!isKeeper(r, e.speler_id)) return { fout: "Deze speler staat in deze ronde niet meer als keeper aangeduid." };
  let ruw: unknown;
  try {
    ruw = JSON.parse(String(form.get("antwoorden") ?? "{}"));
  } catch {
    return { fout: "De antwoorden konden niet gelezen worden." };
  }
  const inst = instellingen(r);
  const profiel = profielVan(e, r);
  const antwoorden = schoonmaken("trainer", profiel, ruw, inst);
  const indienen = form.get("indienen") === "1";
  if (indienen) {
    const mist = ontbrekend("trainer", profiel, antwoorden, inst);
    if (mist.length) return { fout: `Nog ${mist.length} ${mist.length === 1 ? "score" : "scores"} open. Die zijn rood aangeduid.` };
  }
  const { error } = await db()
    .from("jeugd_evaluaties")
    .update({
      antwoorden,
      ingevuld_door: ik.naam,
      ingediend: indienen ? new Date().toISOString() : e.ingediend,
      bijgewerkt: new Date().toISOString(),
      ...(indienen ? { niet_ingevuld_reden: null, niet_ingevuld_op: null, niet_ingevuld_door: null } : {}),
    })
    .eq("id", e.id);
  if (error) return { fout: `Bewaren mislukt: ${error.message}` };
  revalidatePath("/spelers/keepers", "layout");
  revalidatePath(`/spelers/evaluaties/${e.ronde_id}`, "layout");
  revalidatePath(`/spelers/speler/${e.speler_id}`);
  return { ok: indienen ? "Ingediend. Aanpassen mag nog." : "Tussentijds bewaard." };
}

/** Na het gesprek met de speler: datum vastleggen en het verslag zichtbaar maken voor speler en ouders. */
export async function besprokenZetten(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const e = await evaluatie(String(form.get("id") ?? ""));
  if (!e || e.rol !== "trainer" || !e.ploeg_id || !magPloeg(ik, e.ploeg_id)) return { fout: "Geen toegang." };
  const intrekken = form.get("intrekken") === "1";
  const op = String(form.get("besproken_op") ?? "");
  // Zonder gesprek (enkel op vraag en niemand vroeg erom) mag de datum leeg blijven.
  const zonderGesprek = form.get("zonder_gesprek") === "1" && !op;
  if (!intrekken && !zonderGesprek && !DATUM.test(op)) return { fout: "Kies de datum van het gesprek." };
  if (!intrekken && !e.ingediend) return { fout: "Werk de evaluatie eerst af." };
  const { error } = await db()
    .from("jeugd_evaluaties")
    .update(
      intrekken
        ? { vrijgegeven: null }
        : {
            besproken_op: zonderGesprek ? null : op,
            vrijgegeven: form.get("vrijgeven") === "on" ? new Date().toISOString() : null,
          },
    )
    .eq("id", e.id);
  if (error) return { fout: `Bewaren mislukt: ${error.message}` };
  revalidatePath(`/spelers/evaluaties/${e.ronde_id}`, "layout");
  revalidatePath(`/spelers/speler/${e.speler_id}`);
  if (intrekken) return { ok: "Het verslag is niet meer zichtbaar voor speler en ouders." };
  if (form.get("vrijgeven") !== "on") return { ok: "Bewaard." };
  // Melding en mail volgen pas als ook de speler ingevuld heeft; anders later, bij zijn indienen.
  const basis = await basisUrl();
  after(() => naVerslagStap(e.ronde_id, e.speler_id, basis));
  const sp = await evaluatieVanSpeler(e.ronde_id, e.speler_id, "speler");
  return {
    ok: sp?.ingediend
      ? "Bewaard. Speler en ouders kunnen het verslag nu zien."
      : "Bewaard. Het verslag wordt zichtbaar voor speler en ouders zodra de speler zijn eigen evaluatie invult.",
  };
}

// ---------------------------------------------------------------------------
// Invullen via de persoonlijke link (speler of ouders, zonder aanmelden)

export async function linkBewaren(_vorige: Staat, form: FormData): Promise<Staat> {
  const e = await evaluatieVanToken(String(form.get("token") ?? ""));
  if (!e || (e.rol !== "speler" && e.rol !== "ouders")) return { fout: "Deze link is niet geldig." };
  const r = await leesRonde(e.ronde_id);
  if (!r || !isOpen(r)) return { fout: "Deze evaluatie is afgesloten. Neem contact op met de trainer." };
  let ruw: unknown;
  try {
    ruw = JSON.parse(String(form.get("antwoorden") ?? "{}"));
  } catch {
    return { fout: "De antwoorden konden niet gelezen worden." };
  }
  const inst = instellingen(r);
  const profiel = profielVan(e, r);
  const antwoorden = schoonmaken(e.rol, profiel, ruw, inst);
  const indienen = form.get("indienen") === "1";
  if (indienen) {
    const mist = ontbrekend(e.rol, profiel, antwoorden, inst);
    if (mist.length) return { fout: `Nog ${mist.length} ${mist.length === 1 ? "vraag" : "vragen"} open. Die zijn rood aangeduid.` };
    if (e.rol === "ouders" && gesprekVoor(r, e.speler_id) === "kiezen" && !antwoorden.gesprek)
      return { fout: "Duid nog aan of je graag een gesprek met de trainer hebt." };
  }
  const door = String(form.get("ingevuld_door") ?? "").trim().slice(0, 80) || null;
  // Het vak enkel voor de coördinator: bij een nieuwe of gewijzigde tekst gaat er een mail
  // en staat de opmerking weer open.
  const oud = vertrouwelijkeTekst(e.antwoorden);
  const nieuw = e.rol === "ouders" ? vertrouwelijkeTekst(antwoorden) : "";
  const veranderd = nieuw !== oud;
  const { error } = await db()
    .from("jeugd_evaluaties")
    .update({
      antwoorden,
      ingevuld_door: door,
      ingediend: indienen ? new Date().toISOString() : e.ingediend,
      bijgewerkt: new Date().toISOString(),
      ...(veranderd ? { vertrouwelijk_afgehandeld: null, vertrouwelijk_afgehandeld_door: null } : {}),
    })
    .eq("id", e.id);
  if (error) return { fout: "Bewaren lukte niet. Probeer het opnieuw." };
  const ingediendNa = indienen || Boolean(e.ingediend);
  if (nieuw && ingediendNa && (veranderd || (indienen && !e.ingediend))) {
    await meld({
      evaluatieId: e.id,
      spelerId: e.speler_id,
      ploegId: e.ploeg_id,
      ronde: r.naam,
      door,
      tekst: nieuw,
      basis: await basisUrl(),
      gewijzigd: Boolean(e.ingediend) && veranderd,
    });
  }
  // Vulde de speler in en was het verslag al vrijgegeven, dan kan de mail met het verslag vertrekken.
  if (indienen && !e.ingediend) {
    const basis = await basisUrl();
    after(() => naVerslagStap(e.ronde_id, e.speler_id, basis));
    // De trainers van de ploeg krijgen een melding (volgens hun keuze: meteen, per dag of niet).
    const rol = e.rol;
    after(async () => {
      const sp = await leesSpeler(e.speler_id);
      await meldEvaluatieIngevuld({
        evaluatieId: e.id,
        rondeId: e.ronde_id,
        ronde: r.naam,
        ploegId: e.ploeg_id,
        spelerId: e.speler_id,
        voornaam: sp?.voornaam ?? "een speler",
        rol,
        ouder: e.ouder ? naamVanOuder(sp, e.ouder) : null,
      });
    });
  }
  return { ok: indienen ? "Bedankt! Je antwoorden zijn doorgestuurd." : "Tussentijds bewaard. Je kunt later verder via dezelfde link." };
}

/** De coördinator duidt een vertrouwelijke opmerking aan als afgehandeld, of zet ze terug open. */
export async function vertrouwelijkAfhandelen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  if (!leestVertrouwelijk(ik)) return { fout: "Enkel voor coördinator en bestuur." };
  const e = await evaluatie(String(form.get("id") ?? ""));
  if (!e || e.rol !== "ouders" || (e.ploeg_id ? !magPloeg(ik, e.ploeg_id) : ik.rol !== "bestuur")) return { fout: "Geen toegang." };
  const af = form.get("af") === "1";
  const { error } = await db()
    .from("jeugd_evaluaties")
    .update(af ? { vertrouwelijk_afgehandeld: new Date().toISOString(), vertrouwelijk_afgehandeld_door: ik.naam } : { vertrouwelijk_afgehandeld: null, vertrouwelijk_afgehandeld_door: null })
    .eq("id", e.id);
  if (error) return { fout: `Bewaren mislukt: ${error.message}` };
  revalidatePath("/spelers", "layout");
  return { ok: af ? "Afgehandeld." : "Staat weer open." };
}

/**
 * Antwoord van de coördinator op een vertrouwelijke opmerking, per mail
 * vanuit KWS Linkhout. Daarna staat de opmerking op afgehandeld.
 */
export async function vertrouwelijkBeantwoorden(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  if (!leestVertrouwelijk(ik)) return { fout: "Enkel voor coördinator en bestuur." };
  const e = await evaluatie(String(form.get("id") ?? ""));
  if (!e || e.rol !== "ouders" || !e.ingediend || (e.ploeg_id ? !magPloeg(ik, e.ploeg_id) : ik.rol !== "bestuur")) return { fout: "Geen toegang." };
  const opmerking = vertrouwelijkeTekst(e.antwoorden);
  if (!opmerking) return { fout: "Er staat geen opmerking meer in deze evaluatie." };
  const tekst = String(form.get("tekst") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 4000);
  if (tekst.length < 2) return { fout: "Schrijf eerst je antwoord." };
  // Enkel naar adressen die bij deze speler horen.
  const gekozen = new Set(form.getAll("naar").map((x) => String(x).toLowerCase()));
  const naar = (await ontvangers(e)).filter((o) => gekozen.has(o.adres));
  if (!naar.length) return { fout: "Kies minstens één ontvanger." };
  const r = await leesRonde(e.ronde_id);
  if (form.get("stap") === "voorbeeld")
    return { voorbeeld: [await antwoordVoorbeeld({ ik, evaluatie: e, naar, tekst, opmerking, ronde: r?.naam ?? "evaluatie", basis: await basisUrl() })] };
  const uit = await verstuurAntwoord({ ik, evaluatie: e, naar, tekst, opmerking, ronde: r?.naam ?? "evaluatie", basis: await basisUrl() });
  if (!uit.ok) return { fout: uit.bericht };
  after(() => meldOverSpeler(e.speler_id, `antwoord:${randomUUID()}`, MELDINGEN.antwoord(e.speler_id)));
  await db()
    .from("jeugd_evaluaties")
    .update({ vertrouwelijk_afgehandeld: new Date().toISOString(), vertrouwelijk_afgehandeld_door: ik.naam })
    .eq("id", e.id)
    .is("vertrouwelijk_afgehandeld", null);
  revalidatePath("/spelers", "layout");
  return { ok: uit.bericht };
}

// ---------------------------------------------------------------------------
// Gesprekken die ouders in Mijn KWS begonnen

async function gesprekToegang(spelerId: string) {
  const ik = await vereisGebruiker();
  if (!leestVertrouwelijk(ik)) return null;
  const { data } = await db().from("jeugd_spelers").select("id, ploegen").eq("id", spelerId).maybeSingle();
  if (!data || !magSpeler(ik, data.ploegen as string[])) return null;
  return { ik, spelerId: data.id as string };
}

/** Antwoord van de coördinator op een bericht uit Mijn KWS, per mail en bewaard bij het gesprek. */
export async function gesprekBeantwoorden(_vorige: Staat, form: FormData): Promise<Staat> {
  const t = await gesprekToegang(String(form.get("id") ?? ""));
  if (!t) return { fout: "Geen toegang." };
  const tekst = String(form.get("tekst") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 4000);
  if (tekst.length < 2) return { fout: "Schrijf eerst je antwoord." };
  const gekozen = new Set(form.getAll("naar").map((x) => String(x).toLowerCase()));
  const naar = (await ontvangers({ ronde_id: null, speler_id: t.spelerId })).filter((o) => gekozen.has(o.adres));
  if (!naar.length) return { fout: "Kies minstens één ontvanger." };
  if (form.get("stap") === "voorbeeld") {
    const v = await clubBerichtVoorbeeld({ ik: t.ik, spelerId: t.spelerId, naar, tekst, basis: await basisUrl() });
    return v ? { voorbeeld: [v] } : { fout: "Speler niet gevonden." };
  }
  const uit = await verstuurClubBericht({ ik: t.ik, spelerId: t.spelerId, naar, tekst, basis: await basisUrl() });
  if (!uit.ok) return { fout: uit.bericht };
  after(() => meldOverSpeler(t.spelerId, `antwoord:${randomUUID()}`, MELDINGEN.antwoord(t.spelerId)));
  revalidatePath("/spelers", "layout");
  return { ok: uit.bericht };
}

export async function gesprekAfhandelen(_vorige: Staat, form: FormData): Promise<Staat> {
  const t = await gesprekToegang(String(form.get("id") ?? ""));
  if (!t) return { fout: "Geen toegang." };
  const af = form.get("af") === "1";
  if (af) {
    const { error } = await db()
      .from("jeugd_berichten")
      .update({ afgehandeld: new Date().toISOString(), afgehandeld_door: t.ik.naam })
      .eq("speler_id", t.spelerId)
      .eq("van", "ouders")
      .is("afgehandeld", null);
    if (error) return { fout: `Bewaren mislukt: ${error.message}` };
  } else {
    const { data } = await db()
      .from("jeugd_berichten")
      .select("id")
      .eq("speler_id", t.spelerId)
      .eq("van", "ouders")
      .order("aangemaakt", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) await db().from("jeugd_berichten").update({ afgehandeld: null, afgehandeld_door: null }).eq("id", data.id);
  }
  revalidatePath("/spelers", "layout");
  return { ok: af ? "Afgehandeld." : "Staat weer open." };
}

// ---------------------------------------------------------------------------
// Gescheiden ouders: apart laten invullen (zie lib/jeugd/apart)

export async function oudersApartZetten(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  if (!leestVertrouwelijk(ik)) return { fout: "Enkel de jeugdcoördinator of het bestuur zet dit." };
  const spelerId = String(form.get("speler") ?? "");
  const { data } = await db().from("jeugd_spelers").select("id, ploegen").eq("id", spelerId).maybeSingle();
  if (!data || !magSpeler(ik, data.ploegen as string[])) return { fout: "Geen toegang tot deze speler." };
  const uit = await zetOudersApart({ spelerId, aan: form.get("aan") === "1", door: ik.naam });
  revalidatePath("/spelers", "layout");
  return uit.ok ? { ok: uit.bericht } : { fout: uit.bericht };
}

// ---------------------------------------------------------------------------
// Fiche: notities en blessures, en spelersgegevens

async function spelerMetToegang(id: string) {
  const ik = await vereisGebruiker();
  const { data } = await db().from("jeugd_spelers").select("id, ploegen, extra").eq("id", id).maybeSingle();
  if (!data || !magSpeler(ik, data.ploegen as string[])) return null;
  return { ik, speler: data as { id: string; ploegen: string[]; extra: Record<string, unknown> } };
}

export async function notitieToevoegen(_vorige: Staat, form: FormData): Promise<Staat> {
  const t = await spelerMetToegang(String(form.get("speler") ?? ""));
  if (!t) return { fout: "Geen toegang tot deze speler." };
  const soort = form.get("soort") === "blessure" ? "blessure" : "notitie";
  const tekst = String(form.get("tekst") ?? "").trim().slice(0, 2000);
  const van = String(form.get("van") ?? "");
  const tot = String(form.get("tot") ?? "");
  if (!tekst) return { fout: "Schrijf eerst iets." };
  const { error } = await db()
    .from("jeugd_notities")
    .insert({
      speler_id: t.speler.id,
      soort,
      tekst,
      van: DATUM.test(van) ? van : null,
      tot: DATUM.test(tot) ? tot : null,
      door: t.ik.naam,
    });
  if (error) return { fout: `Bewaren mislukt: ${error.message}` };
  revalidatePath(`/spelers/speler/${t.speler.id}`);
  return { ok: "Toegevoegd." };
}

export async function notitieVerwijderen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const id = String(form.get("id") ?? "");
  const { data } = await db().from("jeugd_notities").select("speler_id, door").eq("id", id).maybeSingle();
  if (!data) return { fout: "Niet gevonden." };
  const t = await spelerMetToegang(data.speler_id as string);
  if (!t || (data.door !== ik.naam && !ik.beheerder)) return { fout: "Enkel wie het schreef of een beheerder kan dit verwijderen." };
  const { error } = await db().from("jeugd_notities").delete().eq("id", id);
  if (error) return { fout: `Verwijderen mislukt: ${error.message}` };
  revalidatePath(`/spelers/speler/${data.speler_id}`);
  return { ok: "Verwijderd." };
}

export async function blessureHersteld(_vorige: Staat, form: FormData): Promise<Staat> {
  const id = String(form.get("id") ?? "");
  const { data } = await db().from("jeugd_notities").select("speler_id").eq("id", id).maybeSingle();
  if (!data) return { fout: "Niet gevonden." };
  const t = await spelerMetToegang(data.speler_id as string);
  if (!t) return { fout: "Geen toegang." };
  const tot = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });
  const { error } = await db().from("jeugd_notities").update({ tot }).eq("id", id);
  if (error) return { fout: `Bewaren mislukt: ${error.message}` };
  revalidatePath(`/spelers/speler/${data.speler_id}`);
  return { ok: "Hersteld." };
}

const VOETEN = ["links", "rechts", "beide"];
const POS = ["K", "V", "M", "A"];

export async function gegevensBewaren(_vorige: Staat, form: FormData): Promise<Staat> {
  const t = await spelerMetToegang(String(form.get("speler") ?? ""));
  if (!t) return { fout: "Geen toegang tot deze speler." };
  const extra = { ...(t.speler.extra ?? {}) };
  const nr = String(form.get("rugnummer") ?? "").trim();
  const voet = String(form.get("voet") ?? "");
  const pos = String(form.get("positie") ?? "");
  if (nr === "") delete extra.rugnummer;
  else if (/^\d{1,2}$/.test(nr)) extra.rugnummer = Number(nr);
  else return { fout: "Rugnummer: een getal van 1 tot 99." };
  if (VOETEN.includes(voet)) extra.voet = voet;
  else delete extra.voet;
  if (POS.includes(pos)) extra.positiecode = pos;
  else delete extra.positiecode;
  delete extra.positie;
  const { error } = await db().from("jeugd_spelers").update({ extra }).eq("id", t.speler.id);
  if (error) return { fout: `Bewaren mislukt: ${error.message}` };
  revalidatePath(`/spelers/speler/${t.speler.id}`);
  return { ok: "Bewaard." };
}

// ---------------------------------------------------------------------------
// Handmatige contacten: een gsm of e-mail die niet (juist) in Spond staat.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function gsmNummer(ruw: string): string | null {
  const t = ruw.replace(/[\s./()-]/g, "");
  if (!t) return null;
  return /^\+?\d{8,15}$/.test(t) ? t : "fout";
}

export async function contactToevoegen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const id = String(form.get("speler") ?? "");
  const { data } = await db().from("jeugd_spelers").select("id, ploegen, contacten").eq("id", id).maybeSingle();
  if (!data || !magSpeler(ik, data.ploegen as string[])) return { fout: "Geen toegang tot deze speler." };
  const wie = form.get("wie") === "ouder" ? "ouder" : "speler";
  const naam = String(form.get("naam") ?? "").trim().slice(0, 80);
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 120) || null;
  const gsm = gsmNummer(String(form.get("gsm") ?? ""));
  if (!email && !gsm) return { fout: "Vul een gsm-nummer of e-mailadres in." };
  if (gsm === "fout") return { fout: "Dat gsm-nummer klopt niet. Bv. 0470 12 34 56 of +32470123456." };
  if (email && !EMAIL.test(email)) return { fout: "Dat e-mailadres klopt niet." };
  if (wie === "ouder" && !naam) return { fout: "Geef de naam van de ouder." };
  const lijst = Array.isArray(data.contacten) ? (data.contacten as Record<string, unknown>[]) : [];
  if (lijst.length >= 10) return { fout: "Er staan al tien contacten bij. Verwijder er eerst een." };
  if (lijst.some((c) => (gsm && c.gsm === gsm) || (email && c.email === email))) return { fout: "Dit nummer of adres staat er al bij." };
  const nieuw = {
    id: randomBytes(6).toString("base64url"),
    wie,
    naam: wie === "ouder" ? naam : "",
    gsm,
    email,
    door: ik.naam,
    op: new Date().toISOString(),
  };
  const { error } = await db().from("jeugd_spelers").update({ contacten: [...lijst, nieuw] }).eq("id", id);
  if (error) return { fout: `Bewaren mislukt: ${error.message}` };
  revalidatePath("/spelers", "layout");
  return { ok: "Contact toegevoegd." };
}

export async function contactVerwijderen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const id = String(form.get("id") ?? "");
  const [spelerId, contactId] = id.split(":");
  const { data } = await db().from("jeugd_spelers").select("id, ploegen, contacten").eq("id", spelerId ?? "").maybeSingle();
  if (!data || !magSpeler(ik, data.ploegen as string[])) return { fout: "Geen toegang tot deze speler." };
  const lijst = Array.isArray(data.contacten) ? (data.contacten as { id: string }[]) : [];
  const { error } = await db()
    .from("jeugd_spelers")
    .update({ contacten: lijst.filter((c) => c.id !== contactId) })
    .eq("id", spelerId);
  if (error) return { fout: `Verwijderen mislukt: ${error.message}` };
  revalidatePath("/spelers", "layout");
  return { ok: "Verwijderd." };
}

// ---------------------------------------------------------------------------
// Versturen via info@kwslinkhout.be: per ploeg, door de coördinator of het bestuur.

export async function ploegMailen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const r = await leesRonde(String(form.get("ronde") ?? ""));
  const ploegId = String(form.get("ploeg") ?? "");
  if (!r || !r.ploegen.includes(ploegId)) return { fout: "Evaluatie of ploeg niet gevonden." };
  if (!magMailen(ik, ploegId)) return { fout: "Enkel de jeugdcoördinator of het bestuur verstuurt de evaluaties." };
  if (!isOpen(r)) return { fout: "Deze evaluatie staat niet open: er kan niets verstuurd worden." };
  const { data: p } = await db().from("jeugd_ploegen").select("kort").eq("id", ploegId).maybeSingle();
  const tot = datumLang(r.open_tot);
  const uit = await verstuurPloeg({ r, ploegId, ploegKort: (p?.kort as string) ?? "Ploeg", basis: await basisUrl(), tot, door: ik.naam });
  revalidatePath(`/spelers/evaluaties/${r.id}`);
  return uit.ok ? { ok: uit.bericht } : { fout: uit.bericht };
}

/**
 * Herinnering voor wie de evaluatiemail kreeg en de evaluatie van de speler of
 * de vragen voor de ouders nog niet verstuurde. Eerst het voorbeeld
 * (stap=voorbeeld), dan pas versturen.
 */
export async function herinneringMailen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const r = await leesRonde(String(form.get("ronde") ?? ""));
  const ploegId = String(form.get("ploeg") ?? "");
  if (!r || !r.ploegen.includes(ploegId)) return { fout: "Evaluatie of ploeg niet gevonden." };
  if (!magMailen(ik, ploegId)) return { fout: "Enkel de jeugdcoördinator of het bestuur verstuurt herinneringen." };
  if (!isOpen(r)) return { fout: "Deze evaluatie staat niet meer open." };
  const { data: p } = await db().from("jeugd_ploegen").select("kort").eq("id", ploegId).maybeSingle();
  const ploegKort = (p?.kort as string) ?? "Ploeg";
  const basis = await basisUrl();
  const tot = datumLang(r.open_tot);
  if (form.get("stap") === "voorbeeld") {
    const plan = await herinneringPlan(r, ploegId, ploegKort, basis);
    if (!plan.mails.length) return { ok: "Er moet niemand herinnerd worden." };
    const test = testAdres();
    return {
      voorbeeld: herinneringMails(plan.mails, { ploeg: ploegKort, ronde: r.naam, tot, basis }).map(({ m, onderwerp, html }) => ({
        aan: `${m.voornaam}: ${m.adres}`,
        onderwerp: test ? `[TEST voor ${m.adres}] ${onderwerp}` : onderwerp,
        html,
      })),
    };
  }
  const uit = await verstuurHerinneringen({ r, ploegId, ploegKort, basis, tot, door: ik.naam });
  revalidatePath(`/spelers/evaluaties/${r.id}`);
  return uit.ok ? { ok: uit.bericht } : { fout: uit.bericht };
}
