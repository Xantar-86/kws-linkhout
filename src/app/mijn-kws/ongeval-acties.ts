"use server";

import { revalidatePath } from "next/cache";
import { mijnSpeler, normaal, vereisAccount, type MijnSpeler } from "@/lib/mijn-kws/toegang";
import {
  MELDINGEN_PER_DAG,
  alsPdf,
  TIJDENS,
  bestandsnaam,
  dmj,
  mailNaarClub,
  meldingenVandaag,
  nieuwOngeval,
  ongeval,
  opladenAfronden,
  opladenVoorbereiden,
  uitersteDatum,
  type Ongeval,
} from "@/lib/mijn-kws/ongeval";
import { CLUB_ADRES } from "@/lib/jeugd/clubmail";

export type OngevalStaat = { fout?: string; ok?: string; id?: string } | null;

const vandaag = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });
const naamVan = (m: MijnSpeler) => `${m.speler.voornaam} ${m.speler.achternaam}`;
const ploegVan = (m: MijnSpeler) => m.ploegen.map((p) => p.kort).join(", ") || "-";

/** Wie meldt: de ouder zoals in Spond, of de speler zelf. */
function melder(m: MijnSpeler, email: string): string | null {
  if (m.rol === "speler") return naamVan(m);
  return m.speler.ouders.find((o) => o.email && normaal(o.email) === email)?.naam?.trim() || null;
}

/** Stap 1: de gegevens bewaren en het formulier van de bond klaarmaken. Er vertrekt nog niets naar de club. */
export async function ongevalMelden(_vorige: OngevalStaat, form: FormData): Promise<OngevalStaat> {
  const ik = await vereisAccount();
  const m = await mijnSpeler(ik, String(form.get("speler") ?? ""));
  if (!m) return { fout: "Geen toegang tot deze speler." };

  const datum = String(form.get("datum") ?? "");
  const tijdens = String(form.get("tijdens") ?? "") as Ongeval["tijdens"];
  const beschrijving = String(form.get("beschrijving") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 3000);
  const letsel = String(form.get("letsel") ?? "").trim().slice(0, 500) || null;
  const telefoon = String(form.get("telefoon") ?? "").trim().slice(0, 40) || null;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || Number.isNaN(Date.parse(datum))) return { fout: "Vul de datum van het ongeval in." };
  if (datum > vandaag()) return { fout: "De datum van het ongeval ligt in de toekomst." };
  const jaarGeleden = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  if (datum < jaarGeleden) return { fout: "Dat ongeval is meer dan een jaar geleden. Neem contact op met de club." };
  if (!(tijdens in TIJDENS)) return { fout: "Duid aan wanneer het ongeval gebeurde." };
  if (beschrijving.length < 5) return { fout: "Beschrijf kort wat er gebeurde." };
  if (telefoon && !/^[+0-9 ./()-]{6,40}$/.test(telefoon)) return { fout: "Dat telefoonnummer lijkt niet te kloppen." };
  if ((await meldingenVandaag(ik.id)) >= MELDINGEN_PER_DAG) return { fout: `Je deed vandaag al ${MELDINGEN_PER_DAG} meldingen. Mail naar ${CLUB_ADRES} als er nog iets bij moet.` };

  let o: Ongeval;
  try {
    o = await nieuwOngeval({
      speler_id: m.speler.id,
      account_id: ik.id,
      gemeld_door: melder(m, ik.email),
      email: ik.email,
      telefoon,
      datum,
      tijdens,
      beschrijving,
      letsel,
    });
  } catch {
    return { fout: "Bewaren lukte niet. Probeer het opnieuw." };
  }
  revalidatePath(`/mijn-kws/speler/${m.speler.id}`);
  // Nog geen mail: de club krijgt alles pas samen met het ingevulde document.
  return { id: o.id, ok: "Het formulier staat klaar. Druk het af en laat het invullen door de geneesheer." };
}

async function eigenOngeval(spelerId: string, ongevalId: string) {
  const ik = await vereisAccount();
  const m = await mijnSpeler(ik, spelerId);
  if (!m) return null;
  const o = await ongeval(ongevalId);
  if (!o || o.speler_id !== m.speler.id) return null;
  return { ik, m, o };
}

/** Stap 1 van het opladen: een adres om het bestand rechtstreeks in de private opslag te zetten. */
export async function opladenStart(i: { speler: string; ongeval: string; type: string; grootte: number }): Promise<{ url: string; pad: string } | { fout: string }> {
  const t = await eigenOngeval(i.speler, i.ongeval);
  if (!t) return { fout: "Geen toegang tot dit ongeval." };
  return opladenVoorbereiden(t.o, i.type, i.grootte);
}

/** Stap 2: het bestand bijschrijven en doorsturen naar de club. */
export async function opladenKlaar(i: { speler: string; ongeval: string; pad: string; naam: string }): Promise<{ ok?: string; fout?: string }> {
  const t = await eigenOngeval(i.speler, i.ongeval);
  if (!t) return { fout: "Geen toegang tot dit ongeval." };
  const r = await opladenAfronden(t.o, i.pad, i.naam);
  if ("fout" in r) return { fout: r.fout };
  revalidatePath(`/mijn-kws/speler/${t.m.speler.id}`);

  // De club krijgt altijd een pdf: een foto wordt omgezet (het origineel blijft in het dossier).
  const bijlage = await alsPdf(r.inhoud, r.bestand.type);
  const nr = t.o.bestanden.length + 1;
  const mail = await mailNaarClub({
    onderwerp: nr > 1 ? `Extra document bij ongeval: ${naamVan(t.m)} (${dmj(t.o.datum)})` : `Ongevalsaangifte: ${naamVan(t.m)} (${ploegVan(t.m)})`,
    uitleg:
      nr > 1
        ? "De ouders laadden via Mijn KWS nog een document op bij dit ongeval. Het zit in bijlage en staat ook in het spelersdossier (enkel voor coördinator en bestuur)."
        : "Via Mijn KWS. In bijlage het getuigschrift zoals de geneesheer het invulde. Het staat ook in het spelersdossier (enkel voor coördinator en bestuur).",
    regels: [
      ["Speler", naamVan(t.m)],
      ["Ploeg", ploegVan(t.m)],
      ["Datum ongeval", dmj(t.o.datum)],
      ["Wanneer", TIJDENS[t.o.tijdens]],
      ["Wat gebeurde er", t.o.beschrijving],
      ["Letsel", t.o.letsel ?? "-"],
      ["Ingediend door", t.o.gemeld_door ?? melder(t.m, t.ik.email) ?? (t.m.rol === "speler" ? "de speler zelf" : "een ouder")],
      ["E-mail", t.ik.email],
      ["Telefoon", t.o.telefoon ?? "-"],
      ["Aangifte bij de bond uiterlijk", dmj(uitersteDatum(t.o.datum))],
    ],
    bijlagen: [{ naam: bestandsnaam(t.m.speler, t.o, nr > 1 ? `Getuigschrift-ingevuld-${nr}` : "Getuigschrift-ingevuld", bijlage.ext), inhoud: bijlage.inhoud }],
    antwoordAan: t.ik.email,
  });
  return mail.ok ? { ok: "Opgeladen en doorgestuurd naar de club. Bedankt!" } : { ok: `Opgeladen. ${mail.fout ?? ""}`.trim() };
}
