/**
 * De vragen van de halfjaarlijkse evaluatie, voor trainer, speler en ouders.
 *
 * Vaste standaardvragen (sinds december 2026): de trainer kan niets meer
 * afvinken, enkel eigen vragen toevoegen.
 *
 * Trainer en speler scoren exact dezelfde onderdelen, met dezelfde id. De
 * trainer leest de vakterm ("Balcontrole, aanname en eerste baltoets"), de
 * speler dezelfde vraag in ik-taal ("Ik kan de bal goed aannemen"). Zo staat
 * elke vraag in de grafieken trainer naast speler.
 *
 * Keepers (vanaf U8) krijgen hun eigen evaluatie: keeperstechniek en
 * keepersspel in plaats van techniek en tactiek van een veldspeler. Fysiek en
 * mentaal zijn voor iedereen gelijk (fysiek met een extra vraag voor keepers).
 * De trainer duidt de keepers per ronde aan. De keeperstrainer vult voor elke
 * keeper dezelfde vragen in als de trainer, als aparte evaluatie.
 *
 * Leeftijd: groepen (jong U6-U9, midden U10-U12, oud U13-U17) en waar nodig
 * een ondergrens per vraag (`vanaf`, bv. kopspel pas vanaf U15).
 *
 * De ids blijven altijd dezelfde: oude antwoorden hangen eraan vast. Een
 * vraag weghalen mag, een id hergebruiken voor iets anders niet. Oude
 * spelersantwoorden (s1, s2, ...) worden bij het lezen omgezet naar de id van
 * de trainersvraag die hetzelfde meet, zie OUDE_SPELER_IDS.
 */

export type Groep = "jong" | "midden" | "oud";
export type EvalRol = "trainer" | "speler" | "ouders";

const A: Groep[] = ["jong", "midden", "oud"];
const J: Groep[] = ["jong"];
const M: Groep[] = ["midden", "oud"];
const O: Groep[] = ["oud"];

/** Voor wie een rubriek of vraag geldt: veldspelers, keepers, of iedereen (leeg). */
export type Voor = "veld" | "keeper";

export type Vraag =
  | { id: string; soort: "score"; tekst: string; ik?: string; groepen: Groep[]; vanaf?: number; voor?: Voor }
  | { id: string; soort: "tekst"; tekst: string; groepen: Groep[]; vanaf?: number; hint?: string; vertrouwelijk?: boolean; regels?: number; invul?: string }
  | { id: string; soort: "posities"; tekst: string; groepen: Groep[]; vanaf?: number; hint?: string; voor?: Voor }
  | { id: string; soort: "taken"; tekst: string; groepen: Groep[]; vanaf?: number }
  | { id: string; soort: "werkpunten"; tekst: string; groepen: Groep[]; vanaf?: number; hint?: string };

export type Rubriek = { id: string; titel: string; ikTitel?: string; uitleg?: string; domein?: string; opmerking?: boolean; voor?: Voor; vragen: Vraag[] };

/** Wie er geëvalueerd wordt: leeftijdsgroep, U van de ploeg, en keeper of niet. */
export type Profiel = { groep: Groep; u: number; keeper: boolean };

/** De vraag naar posities vanaf U8 (U8 en U9 op het veld voor 5 tegen 5, tot en met U13 8 tegen 8). */
export const POSITIES_VANAF = 8;

/** Keepers krijgen hun eigen evaluatie vanaf U8. */
export const KEEPER_VANAF = 8;

/** Groep volgens de ploeg: tot U9 jong, U10 tot U12 midden, vanaf U13 oud. */
export function groepVanPloeg(kort: string | undefined): Groep {
  const n = uVanPloeg(kort);
  return n <= 9 ? "jong" : n <= 12 ? "midden" : "oud";
}

/** "U16-U17" wordt 16, "U08" wordt 8. Onbekend: 13. */
export function uVanPloeg(kort: string | undefined): number {
  return Number(kort?.match(/U\s?0*(\d+)/i)?.[1] ?? 13);
}

/** Een redelijke U als die niet gekend is (oude evaluaties). */
export function standaardU(groep: Groep): number {
  return groep === "jong" ? 8 : groep === "midden" ? 11 : 15;
}

export const GROEP_NAAM: Record<Groep, string> = { jong: "U6 tot U9", midden: "U10 tot U12", oud: "U13 tot U17" };

// ---------------------------------------------------------------------------
// Scores: dezelfde voor trainer en speler.

export const SCORES: Rubriek[] = [
  {
    id: "techniek",
    titel: "Techniek",
    ikTitel: "Met de bal",
    domein: "Techniek",
    opmerking: true,
    voor: "veld",
    vragen: [
      { id: "t1", soort: "score", tekst: "Balcontrole, aanname en eerste baltoets", ik: "Ik kan de bal goed aannemen en meenemen", groepen: A },
      { id: "t2", soort: "score", tekst: "Passing, kort en lang", ik: "Mijn passes komen goed aan", groepen: A },
      { id: "t3", soort: "score", tekst: "Dribbelen en 1-tegen-1", ik: "Ik durf een tegenstander uit te dagen en voorbij te gaan", groepen: A },
      { id: "t4", soort: "score", tekst: "Afwerking", ik: "Ik werk goed af op doel", groepen: A },
      { id: "t6", soort: "score", tekst: "Tweevoetigheid (links en rechts)", ik: "Ik speel met links en met rechts", groepen: A },
      { id: "t8", soort: "score", tekst: "Verdedigen in 1-tegen-1 (bal afpakken)", ik: "Ik kan de bal afpakken in een 1-tegen-1", groepen: M },
      { id: "t7", soort: "score", tekst: "Kopspel", ik: "Ik durf te koppen en kop de bal goed weg", groepen: O, vanaf: 15 },
    ],
  },
  {
    id: "keeper",
    titel: "Keeperstechniek",
    ikTitel: "Als keeper",
    domein: "Keeper",
    opmerking: true,
    voor: "keeper",
    vragen: [
      { id: "g1", soort: "score", tekst: "Vangen en klemmen", ik: "Ik vang de bal goed en laat hem niet los", groepen: A },
      { id: "g3", soort: "score", tekst: "Duiken en vallen", ik: "Ik durf te duiken en val goed", groepen: A },
      { id: "g7", soort: "score", tekst: "Voetenwerk en meevoetballen", ik: "Ik speel goed mee met mijn voeten", groepen: A },
      { id: "g2", soort: "score", tekst: "Positiekeuze en uitkomen", ik: "Ik sta goed opgesteld en kom op het juiste moment uit", groepen: M },
      { id: "g5", soort: "score", tekst: "1-tegen-1 tegen een aanvaller", ik: "Ik blijf rustig en maak me groot in een 1-tegen-1", groepen: M },
      // g4 was tot december 2026 "Uittrap en uitworp"; op vraag van de keeperstrainer gesplitst.
      { id: "g4", soort: "score", tekst: "Uittrap", ik: "Mijn uittrap komt goed aan", groepen: M },
      { id: "g11", soort: "score", tekst: "Uitworp", ik: "Mijn uitworp komt goed aan", groepen: M },
      { id: "g6", soort: "score", tekst: "Hoge ballen en voorzetten", ik: "Ik pak hoge ballen en voorzetten", groepen: O },
    ],
  },
  {
    id: "tactiek",
    titel: "Tactiek",
    ikTitel: "In de ploeg",
    domein: "Tactiek",
    opmerking: true,
    voor: "veld",
    vragen: [
      { id: "k6", soort: "score", tekst: "Samenspel: speelt de bal af aan een ploegmaat", ik: "Ik speel de bal af naar een ploegmaat", groepen: J },
      { id: "k1", soort: "score", tekst: "Spelinzicht en keuzes aan de bal", ik: "Ik maak goede keuzes als ik de bal heb", groepen: M },
      { id: "k2", soort: "score", tekst: "Positiespel en vrijlopen bij balbezit", ik: "Ik weet waar ik moet staan en loop me vrij", groepen: M },
      { id: "k3", soort: "score", tekst: "Ruimte herkennen en benutten", ik: "Ik zie waar er ruimte is en gebruik die", groepen: O },
      { id: "k4", soort: "score", tekst: "Omschakelen bij balverlies en balwinst", ik: "Ik schakel snel om als we de bal verliezen of winnen", groepen: M },
      { id: "k5", soort: "score", tekst: "Verdedigend positiespel: druk zetten en dekken", ik: "Ik zet druk en dek goed als de tegenstander de bal heeft", groepen: M },
    ],
  },
  {
    id: "keeperspel",
    titel: "Keepersspel",
    ikTitel: "Mijn spel als keeper",
    domein: "Keeper",
    opmerking: true,
    voor: "keeper",
    vragen: [
      { id: "g10", soort: "score", tekst: "Meespelen: aanspeelbaar en goed inspelen", ik: "Ik ben aanspeelbaar en speel de bal goed in naar een ploegmaat", groepen: A },
      { id: "g8", soort: "score", tekst: "Coaching van de verdediging", ik: "Ik coach mijn verdediging luid en duidelijk", groepen: M },
      { id: "g9", soort: "score", tekst: "Snel en slim herstarten na een redding", ik: "Na een redding breng ik de bal snel en goed terug in het spel", groepen: M },
    ],
  },
  {
    id: "fysiek",
    titel: "Fysiek",
    ikTitel: "Mijn lichaam",
    domein: "Fysiek",
    opmerking: true,
    vragen: [
      { id: "f4", soort: "score", tekst: "Motoriek: lopen, springen, evenwicht", ik: "Ik kan goed lopen, springen en in evenwicht blijven", groepen: J },
      { id: "f1", soort: "score", tekst: "Snelheid (start- en loopsnelheid)", ik: "Ik ben snel", groepen: A },
      { id: "f2", soort: "score", tekst: "Uithouding en wendbaarheid", ik: "Ik hou het lang vol en draai snel", groepen: M },
      { id: "f3a", soort: "score", tekst: "Coördinatie", ik: "Ik beweeg vlot en mijn lichaam doet wat ik wil", groepen: M },
      { id: "f3b", soort: "score", tekst: "Duelkracht", ik: "Ik win mijn duels", groepen: M },
      {
        id: "g12",
        soort: "score",
        tekst: "Snel rechtstaan na een redding en reageren op de tweede bal",
        ik: "Na een redding sta ik snel recht en ben ik klaar voor de tweede bal",
        groepen: A,
        voor: "keeper",
      },
      { id: "l1", soort: "score", tekst: "Leefstijl: slaap, voeding en rust voor een wedstrijd", ik: "Ik slaap genoeg, eet gezond en rust voor een wedstrijd", groepen: O },
    ],
  },
  {
    id: "mentaal",
    titel: "Mentaal en persoonlijkheid",
    ikTitel: "Ikzelf",
    domein: "Mentaal",
    opmerking: true,
    vragen: [
      { id: "m1", soort: "score", tekst: "Inzet en motivatie op training", ik: "Ik doe mijn best op elke training", groepen: A },
      { id: "m2", soort: "score", tekst: "Concentratie en omgaan met druk in de wedstrijd", ik: "Ik blijf geconcentreerd en rustig in de wedstrijd", groepen: M },
      { id: "m3", soort: "score", tekst: "Zelfvertrouwen en doorzettingsvermogen", ik: "Ik geef niet op als het moeilijk gaat", groepen: A },
      { id: "m4", soort: "score", tekst: "Coachbaarheid en leergierigheid", ik: "Ik luister naar de trainer en wil bijleren", groepen: A },
      { id: "m7", soort: "score", tekst: "Teamspirit en sociale vaardigheden", ik: "Ik help mijn ploegmaats", groepen: A },
      { id: "w1", soort: "score", tekst: "Voelt zich goed en hoort erbij in de ploeg", ik: "Ik voel me goed in de ploeg", groepen: A },
      { id: "m5", soort: "score", tekst: "Fair play, omgaan met winst en verlies", ik: "Ik speel fair en kan tegen mijn verlies", groepen: A },
      { id: "m6", soort: "score", tekst: "Zelfstandigheid, orde en stiptheid (op tijd, materiaal in orde)", ik: "Ik ben op tijd en heb mijn materiaal in orde", groepen: M },
      { id: "m8", soort: "score", tekst: "Verantwoordelijkheid en initiatief", ik: "Ik neem verantwoordelijkheid en durf initiatief te nemen", groepen: O },
      { id: "m9", soort: "score", tekst: "Communicatie en coaching op het veld", ik: "Ik praat met mijn ploegmaats en coach op het veld", groepen: O, voor: "veld" },
    ],
  },
];

// ---------------------------------------------------------------------------
// Wat enkel de trainer invult, naast de scores.

export const TRAINER_EXTRA: Rubriek[] = [
  {
    id: "posities",
    titel: "Posities",
    vragen: [
      {
        id: "pos",
        soort: "posities",
        tekst: "Waar komt de speler het best tot zijn recht?",
        groepen: A,
        vanaf: POSITIES_VANAF,
        hint: "Tik de posities aan, de belangrijkste eerst.",
        voor: "veld",
      },
      { id: "taken", soort: "taken", tekst: "Taken op de hoofdpositie", groepen: O },
    ],
  },
  {
    id: "besluit",
    titel: "Besluit",
    vragen: [
      { id: "p1", soort: "tekst", tekst: "Sterke punten", groepen: A, regels: 3 },
      { id: "p3", soort: "tekst", tekst: "Groeipotentieel en advies van de trainer", groepen: A, regels: 3 },
      {
        id: "wp",
        soort: "werkpunten",
        tekst: "Werkpunten voor het volgende halfjaar",
        groepen: A,
        hint: "Maximaal drie, samen met de speler afgesproken. Bij de volgende evaluatie staan ze bovenaan om op te volgen.",
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Wat enkel de speler invult, naast de scores.

export const SPELER_EXTRA: Rubriek[] = [
  {
    id: "mijnposities",
    titel: "Mijn posities",
    vragen: [
      { id: "pos", soort: "posities", tekst: "Op welke posities speel ik het liefst?", groepen: A, vanaf: POSITIES_VANAF, hint: "Tik aan, je liefste positie eerst.", voor: "veld" },
      { id: "taken", soort: "taken", tekst: "Hoe doe ik het op mijn hoofdpositie?", groepen: O },
    ],
  },
  {
    id: "doelen",
    titel: "Mijn doelen",
    vragen: [
      { id: "h1", soort: "tekst", tekst: "Wat is mijn doel voor dit seizoen?", groepen: O },
      { id: "h2", soort: "tekst", tekst: "Waar wil ik over twee jaar staan?", groepen: O },
      { id: "h3", soort: "tekst", tekst: "Mijn grote droom als voetballer", groepen: O },
    ],
  },
  {
    id: "woorden",
    titel: "In mijn eigen woorden",
    vragen: [
      { id: "s13", soort: "tekst", tekst: "Waar ben ik goed in, waar ben ik trots op?", groepen: A },
      { id: "s14", soort: "tekst", tekst: "Waar wil ik beter in worden?", groepen: A },
      { id: "s15", soort: "tekst", tekst: "Wat vind ik het leukst aan de training?", groepen: A },
      { id: "s23", soort: "tekst", tekst: "Wat vind ik het minst leuk aan de training?", groepen: A },
      { id: "s16", soort: "tekst", tekst: "Wat zou ik graag anders zien?", groepen: M, hint: "Bv. over de training, je speeltijd of de ploeg." },
    ],
  },
];

// ---------------------------------------------------------------------------
// Ouders: geen voetbaltechniek, wel hoe het kind zich voelt.

export const OUDERS: Rubriek[] = [
  {
    id: "kind",
    titel: "Hoe gaat het met je kind",
    vragen: [
      { id: "o1", soort: "score", tekst: "Mijn kind gaat graag naar de training", groepen: A },
      { id: "o2", soort: "score", tekst: "Mijn kind voelt zich goed in de ploeg", groepen: A },
      { id: "o3", soort: "score", tekst: "Mijn kind vertelt thuis positief over trainer en ploeg", groepen: A },
      { id: "o4", soort: "score", tekst: "Ik zie mijn kind groeien, als voetballer en als persoon", groepen: A },
      { id: "o5", soort: "score", tekst: "De combinatie met school en andere hobby's lukt goed", groepen: M },
    ],
  },
  {
    id: "club",
    titel: "Over de club",
    vragen: [
      { id: "o6", soort: "score", tekst: "De communicatie van trainer en club is duidelijk", groepen: A },
      { id: "o7", soort: "score", tekst: "Ik weet bij wie ik terechtkan met een vraag of probleem", groepen: A },
    ],
  },
  {
    id: "woorden",
    titel: "In je eigen woorden",
    vragen: [
      {
        id: "o8",
        soort: "tekst",
        tekst: "Wat merk je thuis op, of is er iets wat de trainer moet weten?",
        hint: "Bv. motivatie, vermoeidheid, kleine blessures, drukte op school",
        groepen: A,
      },
      { id: "o9", soort: "tekst", tekst: "Waarin kan je kind volgens jou nog groeien?", groepen: A },
      {
        id: "o11",
        soort: "tekst",
        tekst: "Vraag of opmerking enkel voor de jeugdcoördinator",
        hint: "Niet verplicht. Dit ziet de trainer niet.",
        invul: "Laat dit vak leeg, tenzij je de jeugdcoördinator iets wil laten weten.",
        groepen: A,
        vertrouwelijk: true,
      },
    ],
  },
];

/** Alle standaardrubrieken per rol, met de teksten zoals die rol ze leest. */
export function standaard(rol: EvalRol): Rubriek[] {
  if (rol === "ouders") return OUDERS;
  const scores =
    rol === "speler"
      ? SCORES.map((r) => ({
          ...r,
          titel: r.ikTitel ?? r.titel,
          vragen: r.vragen.map((v) => (v.soort === "score" && v.ik ? { ...v, tekst: v.ik } : v)),
        }))
      : SCORES;
  return [...scores, ...(rol === "trainer" ? TRAINER_EXTRA : SPELER_EXTRA)];
}

/** Oude ids van de zelfevaluatie, omgezet naar de trainersvraag die hetzelfde meet. */
export const OUDE_SPELER_IDS: Record<string, string> = {
  s1: "t1",
  s2: "t2",
  s3: "t3",
  s4: "t4",
  s19: "t6",
  s20: "k6",
  s5: "k2",
  s6: "k4",
  s7: "f1",
  s21: "f2",
  s8: "m1",
  s9: "m2",
  s10: "m3",
  s11: "m4",
  s22: "m7",
  s12: "w1",
  s18: "l1",
};

// ---------------------------------------------------------------------------
// Schalen

export type Schaal = { waarde: number; label: string }[];

export const SCHAAL_TRAINER: Schaal = [
  { waarde: 1, label: "Moet nog veel groeien" },
  { waarde: 2, label: "Groeit" },
  { waarde: 3, label: "Goed" },
  { waarde: 4, label: "Zeer goed" },
  { waarde: 5, label: "Uitstekend" },
];

export const SCHAAL_AKKOORD: Schaal = [
  { waarde: 1, label: "Helemaal niet" },
  { waarde: 2, label: "Eerder niet" },
  { waarde: 3, label: "Soms" },
  { waarde: 4, label: "Meestal" },
  { waarde: 5, label: "Helemaal" },
];

/** Drie gezichtjes voor de jongere spelers; waarden 1, 3 en 5 zodat ze naast de trainer passen. */
export const SCHAAL_SMILEY: Schaal = [
  { waarde: 1, label: "Nog niet zo goed" },
  { waarde: 3, label: "Gaat wel" },
  { waarde: 5, label: "Heel goed" },
];

export function schaal(rol: EvalRol, groep: Groep): { schaal: Schaal; smiley: boolean } {
  if (rol === "trainer") return { schaal: SCHAAL_TRAINER, smiley: false };
  if (rol === "speler" && groep !== "oud") return { schaal: SCHAAL_SMILEY, smiley: true };
  return { schaal: SCHAAL_AKKOORD, smiley: false };
}

// ---------------------------------------------------------------------------
// Posities (veld in 1-4-3-3, met de gebruikelijke nummers) en taken per lijn.
// De taken zijn voor KWS geschreven; de club kan ze vrij aanpassen.

export const VELD: { nr: number; naam: string; x: number; y: number; lijn: string }[] = [
  { nr: 1, naam: "Keeper", x: 50, y: 92, lijn: "keeper" },
  { nr: 2, naam: "Rechtsachter", x: 85, y: 72, lijn: "flank" },
  { nr: 3, naam: "Centrale verdediger rechts", x: 62, y: 76, lijn: "centraal" },
  { nr: 4, naam: "Centrale verdediger links", x: 38, y: 76, lijn: "centraal" },
  { nr: 5, naam: "Linksachter", x: 15, y: 72, lijn: "flank" },
  { nr: 6, naam: "Verdedigende middenvelder", x: 50, y: 58, lijn: "midden" },
  { nr: 8, naam: "Centrale middenvelder", x: 70, y: 46, lijn: "midden" },
  { nr: 10, naam: "Aanvallende middenvelder", x: 30, y: 40, lijn: "tien" },
  { nr: 7, naam: "Rechtsbuiten", x: 84, y: 24, lijn: "buiten" },
  { nr: 11, naam: "Linksbuiten", x: 16, y: 24, lijn: "buiten" },
  { nr: 9, naam: "Spits", x: 50, y: 15, lijn: "spits" },
];

/** Tot en met U13 spelen ze 8 tegen 8: zonder 4, 6 en 8. */
export const ACHT_TEGEN_ACHT_TOT = 13;

export const VELD_8: typeof VELD = [
  { nr: 1, naam: "Keeper", x: 50, y: 92, lijn: "keeper" },
  { nr: 2, naam: "Rechtsachter", x: 82, y: 72, lijn: "flank" },
  { nr: 3, naam: "Centrale verdediger", x: 50, y: 76, lijn: "centraal" },
  { nr: 5, naam: "Linksachter", x: 18, y: 72, lijn: "flank" },
  { nr: 10, naam: "Middenvelder", x: 50, y: 40, lijn: "midden" },
  { nr: 7, naam: "Rechtsbuiten", x: 83, y: 25, lijn: "buiten" },
  { nr: 11, naam: "Linksbuiten", x: 17, y: 25, lijn: "buiten" },
  { nr: 9, naam: "Spits", x: 50, y: 15, lijn: "spits" },
];

/** U8 en U9 spelen 5 tegen 5: keeper, 3, 7, 11 en 9. */
export const VIJF_TEGEN_VIJF_TOT = 9;

export const VELD_5: typeof VELD = [
  { nr: 1, naam: "Keeper", x: 50, y: 92, lijn: "keeper" },
  { nr: 3, naam: "Verdediger", x: 50, y: 70, lijn: "centraal" },
  { nr: 7, naam: "Rechtsbuiten", x: 80, y: 45, lijn: "buiten" },
  { nr: 11, naam: "Linksbuiten", x: 20, y: 45, lijn: "buiten" },
  { nr: 9, naam: "Spits", x: 50, y: 20, lijn: "spits" },
];

/**
 * Het veld voor deze leeftijd: 5 tegen 5 tot en met U9, 8 tegen 8 tot en met
 * U13, daarna (en zonder leeftijd) 11 tegen 11. Staan er al gekozen nummers
 * in die niet op dat veld passen (een oudere keuze), dan het kleinste veld
 * waar ze wel op staan, zodat ze zichtbaar blijven en uitgevinkt kunnen worden.
 */
export function veldVoor(u?: number, gekozen: number[] = []): typeof VELD {
  const velden = u === undefined ? [VELD] : u <= VIJF_TEGEN_VIJF_TOT ? [VELD_5, VELD_8, VELD] : u <= ACHT_TEGEN_ACHT_TOT ? [VELD_8, VELD] : [VELD];
  return velden.find((v) => gekozen.every((nr) => v.some((p) => p.nr === nr))) ?? VELD;
}

export const LIJNEN: Record<string, { naam: string; balbezit: string[]; balverlies: string[] }> = {
  keeper: {
    naam: "Keeper",
    balbezit: [
      "Speelt kort in naar een vrije verdediger als het kan",
      "Kiest bewust tussen kort en lang inspelen",
      "Is aanspeelbaar bij een terugspeelbal",
      "Brengt de bal snel in het spel na een redding",
    ],
    balverlies: [
      "Staat goed opgesteld tegenover bal en doel",
      "Komt op het juiste moment uit bij diepe ballen en voorzetten",
      "Coacht de verdediging luid en duidelijk",
      "Blijft rustig in een 1-tegen-1 en maakt zich groot",
    ],
  },
  centraal: {
    naam: "Centrale verdediger",
    balbezit: [
      "Maakt het veld breed bij de opbouw",
      "Speelt de bal veilig en snel in naar het middenveld",
      "Durft op te komen met de bal als er ruimte is",
      "Kiest de lange bal als de opbouw dichtzit",
    ],
    balverlies: [
      "Houdt de lijn samen met de andere verdedigers",
      "Dekt de spits kort en wint de duels",
      "Dekt de ruimte achter de andere verdedigers af",
      "Wint de hoge ballen en werkt voorzetten weg",
    ],
  },
  flank: {
    naam: "Flankverdediger",
    balbezit: [
      "Geeft breedte en biedt zich aan langs de zijlijn",
      "Schuift mee in de aanval en overlapt de buitenspeler",
      "Geeft een voorzet of trekt naar binnen op het juiste moment",
      "Speelt veilig in als er druk is",
    ],
    balverlies: [
      "Zet druk op de buitenspeler van de tegenstander",
      "Laat de tegenstander niet binnendoor",
      "Sluit naar binnen aan als de bal aan de andere kant is",
      "Komt snel terug na een aanval",
    ],
  },
  midden: {
    naam: "Middenvelder",
    balbezit: [
      "Biedt zich aan tussen de linies en vraagt de bal",
      "Draait open en speelt vooruit als het kan",
      "Verlegt het spel naar de andere kant",
      "Houdt de bal onder druk en verliest hem niet centraal",
    ],
    balverlies: [
      "Schermt de verdediging af en sluit het midden",
      "Zet meteen druk na balverlies",
      "Wint de tweede ballen",
      "Volgt zijn man mee terug",
    ],
  },
  tien: {
    naam: "Aanvallende middenvelder",
    balbezit: [
      "Zoekt de ruimte tussen middenveld en verdediging van de tegenstander",
      "Geeft de laatste pass of de steekbal",
      "Durft zelf te trappen of in te dribbelen",
      "Loopt mee in het strafschopgebied",
    ],
    balverlies: [
      "Zet als eerste druk op de opbouwende middenvelder",
      "Sluit de passlijn naar de diepe middenvelder af",
      "Werkt mee terug tot op het middenveld",
    ],
  },
  buiten: {
    naam: "Buitenspeler",
    balbezit: [
      "Houdt de breedte en staat klaar voor de diepe bal",
      "Gaat de 1-tegen-1 aan met de flankverdediger",
      "Geeft een voorzet of snijdt naar binnen voor een doelpoging",
      "Loopt in aan de tweede paal bij een voorzet van de andere kant",
    ],
    balverlies: [
      "Zet druk op de flankverdediger van de tegenstander",
      "Sluit de passlijn naar binnen af",
      "Werkt terug om de eigen flankverdediger te helpen",
    ],
  },
  spits: {
    naam: "Spits",
    balbezit: [
      "Vraagt de bal diep en in de voeten",
      "Kaatst en legt af voor opkomende ploegmaats",
      "Kiest een goede plaats in het strafschopgebied",
      "Werkt kansen rustig af",
    ],
    balverlies: [
      "Zet druk op de centrale verdedigers en de keeper",
      "Stuurt de opbouw van de tegenstander naar één kant",
      "Sluit de passlijn naar de verdedigende middenvelder af",
    ],
  },
};

export const TAAK_SCHAAL: Schaal = [
  { waarde: 1, label: "Werkpunt" },
  { waarde: 2, label: "Aandachtspunt" },
  { waarde: 3, label: "In orde" },
];

export function lijnVanNummer(nr: number | undefined, u?: number): string | undefined {
  return (veldVoor(u).find((v) => v.nr === nr) ?? VELD.find((v) => v.nr === nr))?.lijn;
}

// ---------------------------------------------------------------------------
// Antwoorden

export type Opvolging = { tekst: string; status: "gehaald" | "deels" | "niet" | ""; feedback: string };
export type Taken = { lijn: string; scores: Record<string, number> };

/** Zoals de antwoorden in de database staan: per vraag-id een waarde. */
export type Antwoorden = {
  /** Was de speler keeper bij deze evaluatie (voor de geschiedenis). */
  keeper?: boolean;
  scores?: Record<string, number>;
  teksten?: Record<string, string>;
  posities?: number[];
  taken?: Taken;
  werkpunten?: string[];
  opvolging?: Opvolging[];
  opmerkingen?: Record<string, string>;
  /** Enkel ouders: willen ze een gesprek met de trainer, en waarover. */
  gesprek?: { wil: boolean; waarover?: string };
};

/** Oude spelersantwoorden (s1, s2, ...) omzetten naar de gedeelde ids. */
export function metNieuweIds(rol: string, a: Antwoorden | null | undefined): Antwoorden {
  const x = a ?? {};
  if (rol !== "speler" || !x.scores) return x;
  const scores: Record<string, number> = {};
  for (const [id, w] of Object.entries(x.scores)) scores[OUDE_SPELER_IDS[id] ?? id] = w;
  return { ...x, scores };
}

/**
 * Een vraag die de trainer zelf toevoegt. "beide": trainer en speler, met een
 * eigen formulering voor de speler (`ik`), zodat ook die vraag in de
 * grafiek naast elkaar staat.
 */
export type EigenVraag = { id: string; rol: EvalRol | "beide"; soort: "score" | "tekst"; tekst: string; ik?: string };

/** Wat de trainer aan zijn evaluatie toevoegde. `keuze` is van vroeger en telt niet meer mee. */
export type Instellingen = { keuze?: unknown; eigen?: EigenVraag[] };

function past(v: { groepen: Groep[]; vanaf?: number; voor?: Voor }, p: Profiel, keeper: boolean): boolean {
  return v.groepen.includes(p.groep) && (!v.vanaf || p.u >= v.vanaf) && (!v.voor || v.voor === (keeper ? "keeper" : "veld"));
}

/** Is dit profiel een keeper met een eigen evaluatie (vanaf U8)? */
export function alsKeeper(p: Profiel): boolean {
  return p.keeper && p.u >= KEEPER_VANAF;
}

/** De rubrieken en vragen die gelden voor deze rol en dit profiel, met de eigen vragen van de trainer erbij. */
export function zichtbaar(rol: EvalRol, p: Profiel, inst?: Instellingen): Rubriek[] {
  const keeper = alsKeeper(p);
  const uit: Rubriek[] = standaard(rol)
    .filter((r) => !r.voor || r.voor === (keeper ? "keeper" : "veld"))
    .map((r) => ({ ...r, vragen: r.vragen.filter((v) => past(v, p, keeper)) }))
    .filter((r) => r.vragen.length > 0);
  const eigen = (inst?.eigen ?? []).filter((v) => v.rol === rol || (v.rol === "beide" && rol !== "ouders"));
  if (eigen.length) {
    uit.push({
      id: "eigen",
      titel: rol === "trainer" ? "Eigen vragen" : "Nog enkele vragen van de trainer",
      vragen: eigen.map((v) => ({ id: v.id, soort: v.soort, tekst: rol === "speler" && v.rol === "beide" ? v.ik || v.tekst : v.tekst, groepen: A })),
    });
  }
  return uit;
}

/** Wat nog ontbreekt om in te dienen: alle scores zijn verplicht, teksten niet. */
export function ontbrekend(rol: EvalRol, p: Profiel, a: Antwoorden, inst?: Instellingen): string[] {
  const mist: string[] = [];
  for (const r of zichtbaar(rol, p, inst)) {
    for (const v of r.vragen) if (v.soort === "score" && !a.scores?.[v.id]) mist.push(v.id);
  }
  return mist;
}

/** Ruwe invoer uit een formulier opschonen tot geldige antwoorden. */
export function schoonmaken(rol: EvalRol, p: Profiel, ruw: unknown, inst?: Instellingen): Antwoorden {
  const r = (ruw && typeof ruw === "object" ? ruw : {}) as Record<string, unknown>;
  const keeper = alsKeeper(p);
  const geldig = new Map<string, Vraag>();
  for (const rub of zichtbaar(rol, p, inst)) for (const v of rub.vragen) geldig.set(v.id, v);
  const tekst = (x: unknown, max = 2000) => (typeof x === "string" ? x.trim().slice(0, max) : "");
  const uit: Antwoorden = {};
  if (keeper && rol !== "ouders") uit.keeper = true;
  if (rol === "ouders" && r.gesprek && typeof r.gesprek === "object") {
    const g = r.gesprek as { wil?: unknown; waarover?: unknown };
    if (typeof g.wil === "boolean") {
      const waarover = g.wil ? tekst(g.waarover, 1000) : "";
      uit.gesprek = waarover ? { wil: g.wil, waarover } : { wil: g.wil };
    }
  }

  const { schaal: s } = schaal(rol, p.groep);
  const toegelaten = new Set(s.map((x) => x.waarde));
  const scores: Record<string, number> = {};
  for (const [id, w] of Object.entries((r.scores as Record<string, unknown>) ?? {})) {
    if (geldig.get(id)?.soort === "score" && typeof w === "number" && toegelaten.has(w)) scores[id] = w;
  }
  if (Object.keys(scores).length) uit.scores = scores;

  const teksten: Record<string, string> = {};
  for (const [id, w] of Object.entries((r.teksten as Record<string, unknown>) ?? {})) {
    const t = tekst(w);
    if (geldig.get(id)?.soort === "tekst" && t) teksten[id] = t;
  }
  if (Object.keys(teksten).length) uit.teksten = teksten;

  if (geldig.has("pos") && Array.isArray(r.posities)) {
    const nrs = new Set(VELD.map((v) => v.nr));
    const pos = [...new Set(r.posities.filter((x): x is number => typeof x === "number" && nrs.has(x)))].slice(0, 4);
    if (pos.length) uit.posities = pos;
  }

  if (geldig.has("taken") && r.taken && typeof r.taken === "object") {
    const t = r.taken as { lijn?: unknown; scores?: Record<string, unknown> };
    // Een keeper heeft altijd de taken van de keeper.
    const lijn = keeper ? "keeper" : typeof t.lijn === "string" && LIJNEN[t.lijn] ? t.lijn : undefined;
    if (lijn) {
      const sleutels = new Set([...LIJNEN[lijn].balbezit.map((_, i) => `b${i}`), ...LIJNEN[lijn].balverlies.map((_, i) => `v${i}`)]);
      const sc: Record<string, number> = {};
      for (const [k, w] of Object.entries(t.scores ?? {})) if (sleutels.has(k) && (w === 1 || w === 2 || w === 3)) sc[k] = w;
      uit.taken = { lijn, scores: sc };
    }
  }

  if (geldig.has("wp") && Array.isArray(r.werkpunten)) {
    const w = r.werkpunten.map((x) => tekst(x, 300)).filter(Boolean).slice(0, 3);
    if (w.length) uit.werkpunten = w;
  }

  if (rol === "trainer" && Array.isArray(r.opvolging)) {
    const o = r.opvolging.slice(0, 3).map((x) => {
      const y = (x ?? {}) as Record<string, unknown>;
      const status = ["gehaald", "deels", "niet"].includes(y.status as string) ? (y.status as Opvolging["status"]) : "";
      return { tekst: tekst(y.tekst, 300), status, feedback: tekst(y.feedback, 1000) };
    });
    if (o.some((x) => x.tekst)) uit.opvolging = o.filter((x) => x.tekst);
  }

  if (rol === "trainer") {
    const opm: Record<string, string> = {};
    const rubrieken = new Set(zichtbaar(rol, p, inst).filter((x) => x.opmerking).map((x) => x.id));
    for (const [id, w] of Object.entries((r.opmerkingen as Record<string, unknown>) ?? {})) {
      const t = tekst(w);
      if (rubrieken.has(id) && t) opm[id] = t;
    }
    if (Object.keys(opm).length) uit.opmerkingen = opm;
  }
  return uit;
}
