"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { magPloeg, vereisGebruiker } from "@/lib/jeugd/toegang";
import { evaluatieVanSpeler, evaluatieVanToken, ronde as leesRonde } from "@/lib/jeugd/evaluatie";
import { basisUrl } from "@/lib/jeugd/url";
import { DUREN, MAX_MOMENTEN, MOMENT, voorbij, type Moment } from "@/lib/jeugd/afspraak-tekst";
import { MAX_KEUZES, MAX_VOORSTELLEN, afspraakVan, meldKeuze, meldVoorstel, voorbeeldVoorstel, type Afspraak } from "@/lib/jeugd/afspraak";
import { huidigAccount, mijnSpeler } from "@/lib/mijn-kws/toegang";
import type { Staat } from "./acties";

/** De trainer (of coördinator) stelt momenten voor; de ouders krijgen een mail en een melding. */
export async function afspraakVoorstellen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const r = await leesRonde(String(form.get("ronde") ?? ""));
  const spelerId = String(form.get("speler") ?? "");
  if (!r || r.status !== "verstuurd") return { fout: "Evaluatie niet gevonden." };
  const tr = await evaluatieVanSpeler(r.id, spelerId, "trainer");
  if (!tr?.ploeg_id || !magPloeg(ik, tr.ploeg_id)) return { fout: "Geen toegang tot deze speler." };

  const momenten: Moment[] = [];
  for (let i = 0; i < MAX_MOMENTEN; i++) {
    const dag = String(form.get(`dag_${i}`) ?? "").trim();
    const uur = String(form.get(`uur_${i}`) ?? "").trim();
    const waar = String(form.get(`waar_${i}`) ?? "").trim().slice(0, 120);
    if (!dag && !uur) continue;
    const op = `${dag}T${uur}`;
    if (!MOMENT.test(op)) return { fout: `Moment ${i + 1}: kies een datum en een uur.` };
    if (voorbij(op)) return { fout: `Moment ${i + 1} ligt in het verleden.` };
    if (!waar) return { fout: `Moment ${i + 1}: waar vindt het gesprek plaats?` };
    if (momenten.some((m) => m.op === op)) return { fout: `Moment ${i + 1} staat er al.` };
    momenten.push({ op, waar });
  }
  if (!momenten.length) return { fout: "Stel minstens één moment voor." };
  momenten.sort((a, b) => a.op.localeCompare(b.op));
  const duur = Number(form.get("duur"));
  const uitleg = String(form.get("uitleg") ?? "").trim().slice(0, 1000) || null;

  // Eerst bekijken: de mail zoals ze zal vertrekken, nog niets bewaard of verstuurd.
  if (form.get("stap") === "voorbeeld") {
    const mails = await voorbeeldVoorstel(
      { ronde_id: r.id, speler_id: spelerId, ploeg_id: tr.ploeg_id, momenten, uitleg, trainer_naam: ik.naam },
      await basisUrl(),
    );
    if (!mails) return { fout: "De evaluatie van de ouders is niet gevonden." };
    if (!mails.length) return { fout: "Er staat geen mailadres van de ouders in Spond. Bel hen zelf om een moment af te spreken." };
    return { voorbeeld: mails };
  }

  const oud = await afspraakVan(r.id, spelerId);
  if (oud && oud.versie >= MAX_VOORSTELLEN) return { fout: "Je stelde al heel wat keer momenten voor. Bel de ouders om samen een moment te kiezen." };
  const rij = {
    ronde_id: r.id,
    speler_id: spelerId,
    ploeg_id: tr.ploeg_id,
    momenten,
    duur: (DUREN as readonly number[]).includes(duur) ? duur : 30,
    uitleg,
    trainer_id: ik.id,
    trainer_naam: ik.naam,
    versie: (oud?.versie ?? 0) + 1,
    gekozen: null,
    gekozen_door: null,
    gekozen_op: null,
    antwoord: null,
    keuzes: 0,
    gewijzigd: new Date().toISOString(),
  };
  const { data, error } = await db().from("jeugd_afspraken").upsert(rij, { onConflict: "ronde_id,speler_id" }).select("*").single();
  if (error || !data) return { fout: `Bewaren mislukt: ${error?.message ?? "onbekend"}` };

  const basis = await basisUrl();
  const uit = await meldVoorstel(data as Afspraak, basis);
  revalidatePath(`/spelers/evaluaties/${r.id}`, "layout");
  revalidatePath("/spelers/trainer");
  revalidatePath("/spelers/coordinator");
  if (!uit.ok)
    return {
      ok: `Bewaard. De ouders zien de momenten in Mijn KWS en via hun link, maar er ging geen mail (${uit.reden}). Laat het hen zeker zelf weten.`,
    };
  const wie = uit.test ? `testadres (echt: ${uit.naar.join(", ")})` : uit.naar.length === 1 ? "de ouders" : `${uit.naar.length} adressen van de ouders`;
  return { ok: `Verstuurd naar ${wie}. Je krijgt een mail zodra ze een moment kozen.` };
}

/** Het voorstel intrekken (bv. als het gesprek toch telefonisch geregeld werd). */
export async function afspraakSchrappen(_vorige: Staat, form: FormData): Promise<Staat> {
  const ik = await vereisGebruiker();
  const r = await leesRonde(String(form.get("ronde") ?? ""));
  const spelerId = String(form.get("speler") ?? "");
  if (!r) return { fout: "Evaluatie niet gevonden." };
  const tr = await evaluatieVanSpeler(r.id, spelerId, "trainer");
  if (!tr?.ploeg_id || !magPloeg(ik, tr.ploeg_id)) return { fout: "Geen toegang tot deze speler." };
  const { error } = await db().from("jeugd_afspraken").delete().eq("ronde_id", r.id).eq("speler_id", spelerId);
  if (error) return { fout: `Schrappen mislukt: ${error.message}` };
  revalidatePath(`/spelers/evaluaties/${r.id}`, "layout");
  revalidatePath("/spelers/trainer");
  revalidatePath("/spelers/coordinator");
  return { ok: "De momenten zijn geschrapt. De ouders zien ze niet meer." };
}

/**
 * De ouders kiezen een moment, via hun evaluatielink (token) of in Mijn KWS
 * (speler, met een account dat de speler als ouder ziet).
 */
export async function afspraakKiezen(_vorige: Staat, form: FormData): Promise<Staat> {
  let spelerId: string;
  let rondeId: string;
  const token = String(form.get("token") ?? "");
  if (token) {
    const e = await evaluatieVanToken(token);
    if (!e || e.rol !== "ouders") return { fout: "Deze link is niet geldig." };
    spelerId = e.speler_id;
    rondeId = e.ronde_id;
  } else {
    const account = await huidigAccount();
    if (!account) return { fout: "Meld je opnieuw aan in Mijn KWS." };
    const m = await mijnSpeler(account, String(form.get("speler") ?? ""));
    if (!m || m.rol !== "ouder") return { fout: "Geen toegang." };
    spelerId = m.speler.id;
    rondeId = String(form.get("ronde") ?? "");
  }
  const a = await afspraakVan(rondeId, spelerId);
  if (!a) return { fout: "Er staan geen momenten (meer) klaar." };
  if (String(form.get("versie")) !== String(a.versie)) return { fout: "De trainer stelde intussen andere momenten voor. Herlaad de pagina." };
  if (a.keuzes >= MAX_KEUZES) return { fout: "Je koos al heel wat keer. Neem contact op met de trainer om het moment af te spreken." };

  const keuze = String(form.get("keuze") ?? "");
  const door = String(form.get("door") ?? "").trim().slice(0, 120) || null;
  let gekozen: number;
  let antwoord: string | null = null;
  if (keuze === "geen") {
    antwoord = String(form.get("antwoord") ?? "").trim().slice(0, 1000) || null;
    if (!antwoord) return { fout: "Schrijf kort wanneer het wel lukt, dan zoekt de trainer een ander moment." };
    gekozen = -1;
  } else {
    gekozen = Number(keuze);
    const m = a.momenten[gekozen];
    if (!Number.isInteger(gekozen) || !m) return { fout: "Duid een moment aan." };
    if (voorbij(m.op)) return { fout: "Dat moment is al voorbij. Kies een ander, of laat weten dat er geen past." };
  }
  if (gekozen === a.gekozen && antwoord === a.antwoord) return { ok: "Dat stond al zo. Er is niets veranderd." };

  const { data, error } = await db()
    .from("jeugd_afspraken")
    .update({ gekozen, antwoord, gekozen_door: door, gekozen_op: new Date().toISOString(), keuzes: a.keuzes + 1, gewijzigd: new Date().toISOString() })
    .eq("id", a.id)
    .eq("versie", a.versie)
    .select("*")
    .maybeSingle();
  if (error) return { fout: "Bewaren mislukt. Probeer het later opnieuw." };
  if (!data) return { fout: "De trainer stelde intussen andere momenten voor. Herlaad de pagina." };

  const basis = await basisUrl();
  after(() => meldKeuze(data as Afspraak, basis));
  revalidatePath(`/mijn-kws/speler/${spelerId}`);
  if (token) revalidatePath(`/evaluatie/${token}`);
  return {
    ok:
      gekozen >= 0
        ? "Bedankt! Het moment staat vast. Je krijgt zo meteen een bevestiging met een agenda-uitnodiging."
        : "Bedankt, de trainer krijgt je bericht en stelt een ander moment voor.",
  };
}
