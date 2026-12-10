import type { MijnSpeler } from "./toegang";
import { krachtGekoppeld } from "./kracht";

/**
 * De tegels in de spelersomgeving: snelle links naar alles van de club wat
 * voor deze speler of dit gezin van toepassing is.
 *
 * Iets nieuws erbij? Voeg hier een tegel toe. `voor` bepaalt wie hem ziet;
 * zonder `voor` ziet iedereen hem.
 */

export type Icoon = "camera" | "spier" | "tent" | "boek" | "euro" | "kruis" | "attest";

export type Keuze = {
  label: string;
  href: string;
  /** Nieuw tabblad; zonder waarde geldt die van de tegel. */
  extern?: boolean;
  /** Een bestand om te downloaden (pdf). */
  bestand?: boolean;
};

export type Tegel = {
  sleutel: string;
  titel: string;
  tekst: string;
  href: string;
  icoon: Icoon;
  /** Opent in een nieuw tabblad (een pdf of een andere app). */
  extern?: boolean;
  /**
   * Knoppen in plaats van één link: per speler (stabiliteitstraining) of
   * meerdere bestemmingen (pagina en formulier).
   */
  keuzes?: Keuze[];
  voor?: (gezin: MijnSpeler[]) => boolean;
};

const isDames = (m: MijnSpeler) => m.ploegen.some((p) => /dames|meisjes/i.test(`${p.naam} ${p.kort}`));

export const TEGELS: Tegel[] = [
  {
    sleutel: "spond",
    titel: "Spond-handleiding",
    tekst: "Zo meld je je aan of af voor trainingen en wedstrijden in de Spond-app.",
    href: "/Docs/spond/Spond-handleiding-speelsters-ouders.pdf",
    icoon: "boek",
    extern: true,
    voor: (g) => g.some(isDames),
  },
  {
    sleutel: "stabiliteit",
    titel: "Stabiliteitstraining",
    tekst: "Het schema van je trainer: oefeningen afvinken en je voortgang volgen.",
    href: "/stabiliteitstraining",
    icoon: "spier",
    extern: true,
  },
  {
    sleutel: "kamp",
    titel: "Voetbalkampen",
    tekst: "Inschrijven voor het voetbalkamp van KWS Linkhout.",
    href: "/voetbalkamp",
    icoon: "tent",
  },
  {
    sleutel: "lidgeld",
    titel: "Lidgeld",
    tekst: "Wat het lidgeld is per leeftijd en wat erin zit.",
    href: "/lidgeld",
    icoon: "euro",
  },
  {
    sleutel: "mutualiteit",
    titel: "Attest mutualiteit",
    tekst: "Het formulier om een deel van het lidgeld terug te krijgen.",
    href: "/documenten-mutualiteit",
    icoon: "attest",
  },
  {
    sleutel: "medisch",
    titel: "Blessure of ongeval",
    tekst: "Wat te doen bij een voetbalongeval en hoe je de verzekering in orde brengt.",
    href: "/medisch/voetbalongeval",
    icoon: "kruis",
    keuzes: [
      { label: "Wat moet je doen?", href: "/medisch/voetbalongeval", extern: false },
      { label: "Aangifteformulier (pdf)", href: "/Docs/medisch/voetbalongeval.pdf", extern: true, bestand: true },
    ],
  },
];

/** Opent de stabiliteitstraining met deze speler al aangemeld (zie kracht.ts). */
export const stabiliteitAdres = (m: MijnSpeler) => `/mijn-kws/stabiliteit/${m.speler.id}`;

export function tegelsVoor(gezin: MijnSpeler[]): Tegel[] {
  return TEGELS.filter((t) => !t.voor || t.voor(gezin)).map((t) => {
    if (t.sleutel === "mutualiteit" && gezin.length > 0) {
      return {
        ...t,
        tekst: "Het formulier voor je ziekenfonds, met de naam van de speler al ingevuld.",
        href: `/mijn-kws/speler/${gezin[0].speler.id}#mutualiteit`,
        keuzes: gezin.map((m) => ({ label: gezin.length > 1 ? m.speler.voornaam : "Formulieren", href: `/mijn-kws/speler/${m.speler.id}#mutualiteit`, extern: false })),
      };
    }
    if (t.sleutel === "medisch" && gezin.length > 0) {
      // Melden gebeurt per speler; de uitleg en het lege formulier blijven erbij.
      return {
        ...t,
        tekst: "Het formulier van de bond half ingevuld afdrukken, laten invullen door de geneesheer en terug opladen.",
        href: `/mijn-kws/speler/${gezin[0].speler.id}#ongeval`,
        keuzes: [
          ...gezin.map((m) => ({ label: gezin.length > 1 ? `Formulier voor ${m.speler.voornaam}` : "Formulier invullen", href: `/mijn-kws/speler/${m.speler.id}#ongeval`, extern: false })),
          { label: "Wat moet je doen?", href: "/medisch/voetbalongeval", extern: false },
        ],
      };
    }
    if (t.sleutel !== "stabiliteit" || !krachtGekoppeld() || gezin.length === 0) return t;
    // Meteen aangemeld als de juiste speler, zonder naam en pincode.
    if (gezin.length === 1) return { ...t, href: stabiliteitAdres(gezin[0]) };
    return {
      ...t,
      tekst: "Het schema van de trainer: oefeningen afvinken en de voortgang volgen. Kies de speler.",
      keuzes: gezin.map((m) => ({ label: m.speler.voornaam, href: stabiliteitAdres(m) })),
    };
  });
}
