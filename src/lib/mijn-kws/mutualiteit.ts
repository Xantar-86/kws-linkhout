import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { bestandInhoud, isPrive } from "@/lib/mutualiteit";

/**
 * Mutualiteitsformulieren met de naam van de speler al ingevuld.
 *
 * Het zijn scans die de club al ondertekende; enkel de naam van de speler
 * ontbreekt nog. Die zetten we erop, en niets anders: geen adres, geen
 * rijksregisternummer. Een formulier dat hier niet in staat (bv. een nieuw
 * kamp in het CMS) wordt gewoon leeg aangeboden.
 *
 * Posities in pdf-punten, gemeten van boven (basislijn van de tekst), met een
 * raster op elke scan. Een nieuwe scan vraagt nieuwe metingen.
 */

type Wat = "voornaam" | "achternaam" | "volledig";
type Veld = { wat: Wat; x: number; y: number; grootte?: number };

const MAP = "/Docs/documenten-mutualiteit/";

/** Per bestand (pad onder /Docs/documenten-mutualiteit/) waar de naam komt. */
const VELDEN: Record<string, Veld[]> = {
  "CM lidgeld 26-27.pdf": [{ wat: "achternaam", x: 86, y: 151.5 }, { wat: "voornaam", x: 340, y: 154.5 }],
  "Helan lidgeld 26-27.pdf": [{ wat: "volledig", x: 282, y: 588 }],
  "Liberale Mutualiteit lidgeld 26-27.pdf": [{ wat: "voornaam", x: 146, y: 241 }, { wat: "achternaam", x: 146, y: 265 }],
  "Solidaris lidgeld 26-27.pdf": [{ wat: "achternaam", x: 100, y: 207 }, { wat: "voornaam", x: 100, y: 229 }, { wat: "volledig", x: 125, y: 460 }],
  "Vlaams & Neutraal ziekenfonds lidgeld 26-27.pdf": [{ wat: "volledig", x: 255, y: 568 }],
  "Paaskamp 26/CM Pasen 26.pdf": [{ wat: "achternaam", x: 82, y: 165 }, { wat: "voornaam", x: 307, y: 163 }],
  "Paaskamp 26/Helan Pasen 26.pdf": [{ wat: "volledig", x: 55, y: 437, grootte: 11 }],
  "Paaskamp 26/Liberale Mutualiteit Pasen 26.pdf": [{ wat: "voornaam", x: 130, y: 243 }, { wat: "achternaam", x: 130, y: 264 }],
  "Paaskamp 26/Solidaris Pasen 26.pdf": [{ wat: "achternaam", x: 100, y: 212 }, { wat: "voornaam", x: 100, y: 231 }, { wat: "volledig", x: 110, y: 395 }],
  "Paaskamp 26/Vlaams & Neutraal ziekenfonds Pasen 26.pdf": [{ wat: "volledig", x: 212, y: 528 }],
  "allerheiligen 25/CM allerheiligen 25.pdf": [{ wat: "achternaam", x: 82, y: 159 }, { wat: "voornaam", x: 307, y: 157 }],
  "allerheiligen 25/Helan allerheiligen 25.pdf": [{ wat: "volledig", x: 57, y: 428, grootte: 11 }],
  "allerheiligen 25/Liberale Mutualiteit allerheiligen 25.pdf": [{ wat: "voornaam", x: 142, y: 242 }, { wat: "achternaam", x: 142, y: 262 }],
  "allerheiligen 25/Solidaris allerheiligen 25.pdf": [{ wat: "achternaam", x: 100, y: 207 }, { wat: "voornaam", x: 100, y: 227 }, { wat: "volledig", x: 110, y: 393 }],
  "allerheiligen 25/Vlaams & Neutraal ziekenfonds allerheiligen 25.pdf": [{ wat: "volledig", x: 222, y: 526 }],
};

export function kanInvullen(bestand: string): boolean {
  return bestand.startsWith(MAP) && Object.hasOwn(VELDEN, bestand.slice(MAP.length));
}

/** Helvetica kent enkel WinAnsi; namen met andere tekens verliezen die. */
const winAnsi = (t: string) => t.normalize("NFC").replace(/[^ -~ -ÿ]/g, "");

export async function vulIn(bestand: string, s: { voornaam: string; achternaam: string }, basis: string): Promise<Uint8Array | null> {
  if (!kanInvullen(bestand)) return null;
  let bron: ArrayBuffer | Uint8Array;
  if (isPrive(bestand)) {
    const b = bestandInhoud(bestand);
    if (!b) return null;
    bron = new Uint8Array(b);
  } else {
    const r = await fetch(`${basis}${encodeURI(bestand)}`);
    if (!r.ok) return null;
    bron = await r.arrayBuffer();
  }
  const pdf = await PDFDocument.load(bron);
  const blad = pdf.getPage(0);
  const hoogte = blad.getHeight();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const tekst: Record<Wat, string> = {
    voornaam: s.voornaam.trim(),
    achternaam: s.achternaam.trim(),
    volledig: `${s.voornaam} ${s.achternaam}`.trim(),
  };
  for (const v of VELDEN[bestand.slice(MAP.length)]) {
    blad.drawText(winAnsi(tekst[v.wat]), { x: v.x, y: hoogte - v.y, size: v.grootte ?? 11, font, color: rgb(0.05, 0.1, 0.45) });
  }
  return pdf.save();
}
