import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/lib/supabase";
import { CLUB_ADRES } from "@/lib/jeugd/clubmail";
import { clubMail } from "./clubmail";
import { randomBytes } from "node:crypto";

/**
 * Een ongeval melden in Mijn KWS.
 *
 * De ouder vult datum, moment en wat er gebeurde in. Daarmee maken we het
 * medisch getuigschrift van de bond al half ingevuld (datum, club, naam,
 * beschrijving, uiterste datum), om af te drukken en door de geneesheer te
 * laten invullen. Het ingevulde document laadt de ouder daarna terug op.
 * Melding en document gaan per mail naar de club (info@ en de gerechtigde
 * correspondent, zie site_instellingen ongeval_adressen) en staan in het
 * spelersdossier, waar enkel coördinator en bestuur het document zien.
 */

export const BUCKET = "ongevallen";
export const MAX_BESTAND = 10 * 1024 * 1024;
export const TOEGELATEN = ["application/pdf", "image/jpeg", "image/png", "image/heic", "image/heif", "image/webp"];
const STANDAARD_ADRESSEN = ["info@kwslinkhout.be"];
/** De bond wil de aangifte binnen 21 kalenderdagen. */
export const TERMIJN_DAGEN = 21;
const STAMNUMMER = "3531";
const CLUB = `K.W.S. Linkhout (stamnr. ${STAMNUMMER})`;

export type Bestand = { pad: string; naam: string; type: string; grootte: number; opgeladen: string };
export type Ongeval = {
  id: string;
  speler_id: string;
  gemeld_door: string | null;
  email: string | null;
  telefoon: string | null;
  datum: string;
  tijdens: "training" | "wedstrijd" | "andere";
  beschrijving: string;
  letsel: string | null;
  bestanden: Bestand[];
  aangemaakt: string;
};
const VELDEN = "id, speler_id, gemeld_door, email, telefoon, datum, tijdens, beschrijving, letsel, bestanden, aangemaakt";

export const TIJDENS: Record<Ongeval["tijdens"], string> = { training: "Tijdens een training", wedstrijd: "Tijdens een wedstrijd", andere: "Andere clubactiviteit" };

export async function ongevallenVan(spelerId: string): Promise<Ongeval[]> {
  const { data, error } = await db().from("profiel_ongevallen").select(VELDEN).eq("speler_id", spelerId).order("aangemaakt", { ascending: false });
  if (error) throw new Error(`Ongevallen: ${error.message}`);
  return (data ?? []) as Ongeval[];
}

export async function ongeval(id: string): Promise<Ongeval | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await db().from("profiel_ongevallen").select(VELDEN).eq("id", id).maybeSingle();
  return (data as Ongeval | null) ?? null;
}

export function uitersteDatum(datum: string): string {
  const d = new Date(`${datum}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + TERMIJN_DAGEN);
  return d.toISOString().slice(0, 10);
}

export const dmj = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

// ---------------------------------------------------------------------------
// Het getuigschrift

/** Helvetica kent enkel WinAnsi: typografische tekens omzetten, de rest weglaten. */
function winAnsi(t: string): string {
  return t
    .replace(/[‘’‚]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[\r\t]/g, " ")
    .replace(/[^\n\x20-\x7E\xA0-\xFF]/g, "");
}

type Naam = { voornaam: string; achternaam: string };

export async function getuigschrift(o: Ongeval, s: Naam, basis: string): Promise<Uint8Array> {
  const r = await fetch(`${basis}/Docs/medisch/voetbalongeval.pdf`);
  if (!r.ok) throw new Error(`Formulier niet gevonden (${r.status})`);
  const pdf = await PDFDocument.load(await r.arrayBuffer());
  const blad = pdf.getPage(0);
  const hoogte = blad.getHeight();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const vet = await pdf.embedFont(StandardFonts.HelveticaBold);
  const inkt = rgb(0.05, 0.1, 0.45);
  // Posities uit het formulier (pdf-punten van boven gemeten, zoals pymupdf ze geeft).
  const zet = (tekst: string, x: number, boven: number, grootte = 9.5, f = vet) =>
    blad.drawText(winAnsi(tekst), { x, y: hoogte - boven, size: grootte, font: f, color: inkt });

  zet(dmj(o.datum), 216, 62.5);
  zet(CLUB, 350, 62.5);
  zet(STAMNUMMER, 218, 81);
  zet(`${s.voornaam} ${s.achternaam}`, 355, 81);

  // Beschrijving: eerst naast het label, daarna over de volle breedte, tot net boven "Gedeelte in te vullen".
  // Elke zin met een hoofdletter beginnen en met een punt eindigen, ook als de ouder dat niet deed.
  const zin = (t: string) => {
    const x = t.replace(/\s+/g, " ").trim();
    return x ? `${x[0].toUpperCase()}${x.slice(1)}${/[.!?]$/.test(x) ? "" : "."}` : "";
  };
  const tekst = winAnsi([`${TIJDENS[o.tijdens]}.`, zin(o.beschrijving), o.letsel ? `Letsel: ${zin(o.letsel)}` : ""].filter(Boolean).join(" "));
  const grootte = 8;
  const regels: { x: number; breed: number }[] = [
    { x: 282, breed: 590 - 282 },
    { x: 142, breed: 590 - 142 },
    { x: 142, breed: 590 - 142 },
  ];
  const woorden = tekst.split(" ");
  let i = 0;
  regels.forEach((rg, n) => {
    let lijn = "";
    while (i < woorden.length) {
      const probeer = lijn ? `${lijn} ${woorden[i]}` : woorden[i];
      if (font.widthOfTextAtSize(probeer, grootte) > rg.breed) break;
      lijn = probeer;
      i++;
    }
    if (n === regels.length - 1 && i < woorden.length) {
      while (lijn && font.widthOfTextAtSize(`${lijn}...`, grootte) > rg.breed) lijn = lijn.replace(/\s*\S+$/, "");
      lijn += "...";
    }
    if (lijn) blad.drawText(lijn, { x: rg.x, y: hoogte - (97 + n * 10), size: grootte, font, color: inkt });
  });

  // De plaatshouder onderaan vervangen door de echte uiterste datum.
  blad.drawRectangle({ x: 434.5, y: hoogte - 787, width: 72, height: 9, color: rgb(1, 1, 1) });
  blad.drawText(dmj(uitersteDatum(o.datum)), { x: 436, y: hoogte - 785, size: 7, font: vet, color: inkt });
  return pdf.save();
}

// ---------------------------------------------------------------------------
// Mails naar de club

export async function ongevalAdressen(): Promise<string[]> {
  const { data } = await db().from("site_instellingen").select("waarde").eq("sleutel", "ongeval_adressen").maybeSingle();
  const lijst = Array.isArray(data?.waarde) ? (data!.waarde as unknown[]).filter((x): x is string => typeof x === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)) : [];
  return lijst.length ? lijst : STANDAARD_ADRESSEN;
}

/** Mail aan de club over een ongeval, met bijlagen; telt mee voor het daglimiet. */
export async function mailNaarClub(o: { onderwerp: string; regels: [string, string][]; uitleg: string; bijlagen: { naam: string; inhoud: Uint8Array }[]; antwoordAan?: string | null }) {
  return clubMail({
    ...o,
    naar: await ongevalAdressen(),
    sleutel: "ongeval",
    voetnoot: "Deze mail bevat medische gegevens over een minderjarige: stuur hem enkel door aan wie de aangifte verwerkt.",
    nietVerstuurd: `De club kan vandaag geen mails meer versturen. Je melding is wel bewaard; mail eventueel zelf naar ${CLUB_ADRES}.`,
  });
}

export function bestandsnaam(s: Naam, o: Pick<Ongeval, "datum">, wat: string, ext: string): string {
  const naam = `${s.voornaam}-${s.achternaam}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9-]+/g, "-");
  return `${wat}-${naam}-${o.datum}.${ext}`;
}

// ---------------------------------------------------------------------------
// Melden en opladen

/** Hoeveel meldingen een account per dag kan doen, en hoeveel bestanden per ongeval. */
export const MELDINGEN_PER_DAG = 3;
export const BESTANDEN_PER_ONGEVAL = 6;

const EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/heic": "heic",
  "image/heif": "heif",
  "image/webp": "webp",
};

export async function meldingenVandaag(accountId: string): Promise<number> {
  const { count } = await db()
    .from("profiel_ongevallen")
    .select("id", { count: "exact", head: true })
    .eq("account_id", accountId)
    .gte("aangemaakt", new Date(Date.now() - 864e5).toISOString());
  return count ?? 0;
}

export async function nieuwOngeval(r: Omit<Ongeval, "id" | "bestanden" | "aangemaakt"> & { account_id: string }): Promise<Ongeval> {
  const { data, error } = await db().from("profiel_ongevallen").insert(r).select(VELDEN).single();
  if (error) throw new Error(error.message);
  return data as Ongeval;
}

/**
 * Een adres om één bestand rechtstreeks vanuit de browser in de private map
 * te zetten. Zo gaat een grote foto niet langs de server (Vercel aanvaardt
 * maar enkele MB per aanvraag). Het adres werkt enkel voor dit ene pad.
 */
export async function opladenVoorbereiden(o: Ongeval, type: string, grootte: number): Promise<{ url: string; pad: string } | { fout: string }> {
  if (!TOEGELATEN.includes(type)) return { fout: "Laad een pdf of een foto (jpg, png, heic) op." };
  if (!(grootte > 0) || grootte > MAX_BESTAND) return { fout: "Het bestand is groter dan 10 MB. Neem een kleinere foto of scan." };
  if (o.bestanden.length >= BESTANDEN_PER_ONGEVAL) return { fout: `Je kunt per ongeval ${BESTANDEN_PER_ONGEVAL} bestanden opladen. Mail de rest naar ${CLUB_ADRES}.` };
  const pad = `${o.speler_id}/${o.id}/${Date.now()}-${randomBytes(6).toString("hex")}.${EXT[type]}`;
  const { data, error } = await db().storage.from(BUCKET).createSignedUploadUrl(pad);
  if (error || !data) return { fout: "Opladen kan nu niet. Probeer het later opnieuw." };
  return { url: data.signedUrl, pad };
}

/** Na het opladen: nakijken dat het bestand er echt staat, bijschrijven bij het ongeval en de inhoud teruggeven voor de mail. */
export async function opladenAfronden(o: Ongeval, pad: string, naam: string): Promise<{ bestand: Bestand; inhoud: Uint8Array } | { fout: string }> {
  const begin = `${o.speler_id}/${o.id}/`;
  if (!pad.startsWith(begin) || !/^\d+-[0-9a-f]{12}\.(pdf|jpg|png|heic|heif|webp)$/.test(pad.slice(begin.length)) || o.bestanden.some((b) => b.pad === pad))
    return { fout: "Dit bestand hoort niet bij dit ongeval." };
  const { data, error } = await db().storage.from(BUCKET).download(pad);
  if (error || !data) return { fout: "Het bestand is niet aangekomen. Probeer opnieuw." };
  if (!TOEGELATEN.includes(data.type) || data.size > MAX_BESTAND) {
    await db().storage.from(BUCKET).remove([pad]);
    return { fout: "Laad een pdf of een foto op van maximaal 10 MB." };
  }
  const bestand: Bestand = {
    pad,
    naam: naam.replace(/[^\p{L}\p{N} ._()-]+/gu, "").trim().slice(0, 120) || pad.split("/").pop()!,
    type: data.type,
    grootte: data.size,
    opgeladen: new Date().toISOString(),
  };
  const { error: fout } = await db()
    .from("profiel_ongevallen")
    .update({ bestanden: [...o.bestanden, bestand] })
    .eq("id", o.id);
  if (fout) return { fout: "Bewaren lukte niet. Probeer opnieuw." };
  return { bestand, inhoud: new Uint8Array(await data.arrayBuffer()) };
}

/** A4 in pdf-punten, en de witrand rond de foto. */
const A4 = { breed: 595.28, hoog: 841.89 };
const RAND = 18;

/**
 * Voor de mail naar de club: een foto wordt een pdf van één bladzijde (A4,
 * rechtop of liggend zoals de foto), zodat de club altijd een pdf krijgt om
 * door te sturen naar de bond. De foto wordt eerst rechtgezet volgens de
 * gsm (EXIF) en verkleind tot hoogstens 2400 px. Een pdf blijft zoals hij
 * is. Lukt het omzetten niet (bv. een heic die de server niet kan lezen),
 * dan gaat het origineel mee, zodat er nooit iets verloren gaat.
 */
export async function alsPdf(inhoud: Uint8Array, type: string): Promise<{ inhoud: Uint8Array; ext: string; pdf: boolean }> {
  const origineel = { inhoud, ext: EXT[type] ?? "bin", pdf: type === "application/pdf" };
  if (origineel.pdf || !type.startsWith("image/")) return origineel;
  try {
    const sharp = (await import("sharp")).default;
    const { data, info } = await sharp(inhoud, { failOn: "none" })
      .rotate()
      .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    const doc = await PDFDocument.create();
    const liggend = info.width > info.height;
    const blad = doc.addPage(liggend ? [A4.hoog, A4.breed] : [A4.breed, A4.hoog]);
    const beeld = await doc.embedJpg(data);
    const schaal = Math.min((blad.getWidth() - 2 * RAND) / info.width, (blad.getHeight() - 2 * RAND) / info.height);
    const b = info.width * schaal;
    const h = info.height * schaal;
    blad.drawImage(beeld, { x: (blad.getWidth() - b) / 2, y: (blad.getHeight() - h) / 2, width: b, height: h });
    doc.setTitle("Medisch getuigschrift");
    doc.setProducer("Mijn KWS");
    return { inhoud: await doc.save(), ext: "pdf", pdf: true };
  } catch (e) {
    console.error("Foto naar pdf mislukt:", e instanceof Error ? e.message : e);
    return origineel;
  }
}

export async function bestandInhoud(pad: string): Promise<Blob | null> {
  const { data } = await db().storage.from(BUCKET).download(pad);
  return data ?? null;
}

/** Antwoord voor een downloadroute: inline te bekijken in de browser, nooit te cachen. */
export function alsDownload(inhoud: Blob | Uint8Array, type: string, naam: string): Response {
  const body = inhoud instanceof Uint8Array ? new Blob([inhoud as BlobPart], { type }) : inhoud;
  return new Response(body, {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `inline; filename="${naam.replace(/[^A-Za-z0-9._-]+/g, "-")}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}
