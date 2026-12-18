/**
 * Punten, reeksen en badges van de stabiliteitstraining. Puur rekenwerk op
 * de dagen van een speler, zodat de server (klassement) en de gsm (live na
 * elk vinkje) precies hetzelfde uitkomen.
 *
 * - Punten: 1 per vinkje, 10 extra voor een volledige training.
 * - Een dag telt als trainingsdag (voor reeks en badges) vanaf de helft van
 *   de training. Eén vinkje per dag is dus geen reeks.
 */

export type DagStand = { datum: string; gedaan: number; totaal: number };

export const BONUS_VOLLEDIG = 10;

export const volledig = (d: DagStand) => d.totaal > 0 && d.gedaan >= d.totaal;
export const telt = (d: DagStand) => d.gedaan > 0 && d.gedaan * 2 >= d.totaal;
export const puntenVan = (d: DagStand) => d.gedaan + (volledig(d) ? BONUS_VOLLEDIG : 0);

const dagMs = 864e5;
const naarMs = (iso: string) => new Date(`${iso}T12:00:00Z`).getTime();
const naarIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const plusDagen = (iso: string, n: number) => naarIso(naarMs(iso) + n * dagMs);
/** 0 = maandag ... 6 = zondag. */
const weekdag = (iso: string) => (new Date(naarMs(iso)).getUTCDay() + 6) % 7;

/** Maandag van de week van een datum. */
export const maandagVan = (iso: string) => plusDagen(iso, -weekdag(iso));

/** Punten van deze week (vanaf maandag) en deze maand. */
export function puntenPeriode(dagen: DagStand[], nu: string) {
  const ma = maandagVan(nu);
  const maand = nu.slice(0, 7);
  let week = 0;
  let maandP = 0;
  for (const d of dagen) {
    if (d.datum > nu) continue;
    const p = puntenVan(d);
    if (d.datum >= ma) week += p;
    if (d.datum.startsWith(maand)) maandP += p;
  }
  return { week, maand: maandP };
}

/** Trainingsdagen op rij tot vandaag (of gisteren, als vandaag nog niet telt). */
export function reeksNu(dagen: DagStand[], nu: string): number {
  const met = new Set(dagen.filter(telt).map((d) => d.datum));
  let dag = met.has(nu) ? nu : plusDagen(nu, -1);
  let n = 0;
  while (met.has(dag)) {
    n++;
    dag = plusDagen(dag, -1);
  }
  return n;
}

export type Niveau = "brons" | "zilver" | "goud" | "legende";
export type Icoon = "voet" | "ster" | "vlam" | "kalender" | "kroon" | "weekend" | "comeback" | "schild";

type Teller = { dagen: number; vol: number; maxReeks: number; weekends: number; perfecteWeken: number; comebacks: number };

export type BadgeDef = { id: string; naam: string; uitleg: string; icoon: Icoon; niveau: Niveau; doel: number; maat: (t: Teller) => number; eenheid: string };

export const BADGES: BadgeDef[] = [
  { id: "eerste", naam: "Eerste stap", uitleg: "Je eerste trainingsdag", icoon: "voet", niveau: "brons", doel: 1, maat: (t) => t.dagen, eenheid: "trainingsdag" },
  { id: "volle-bak", naam: "Volle bak", uitleg: "Een training helemaal afgewerkt", icoon: "ster", niveau: "brons", doel: 1, maat: (t) => t.vol, eenheid: "volledige training" },
  { id: "reeks-3", naam: "Op dreef", uitleg: "3 dagen op rij getraind", icoon: "vlam", niveau: "brons", doel: 3, maat: (t) => t.maxReeks, eenheid: "dagen op rij" },
  { id: "weekend", naam: "Weekendkrijger", uitleg: "Zaterdag en zondag getraind", icoon: "weekend", niveau: "brons", doel: 1, maat: (t) => t.weekends, eenheid: "weekend" },
  { id: "comeback", naam: "Comeback", uitleg: "Terug aan de slag na een week pauze", icoon: "comeback", niveau: "brons", doel: 1, maat: (t) => t.comebacks, eenheid: "comeback" },
  { id: "dagen-10", naam: "Doorzetter", uitleg: "10 trainingsdagen", icoon: "kalender", niveau: "brons", doel: 10, maat: (t) => t.dagen, eenheid: "trainingsdagen" },
  { id: "reeks-7", naam: "Weekstrijder", uitleg: "7 dagen op rij getraind", icoon: "vlam", niveau: "zilver", doel: 7, maat: (t) => t.maxReeks, eenheid: "dagen op rij" },
  { id: "vol-10", naam: "Perfectionist", uitleg: "10 volledige trainingen", icoon: "ster", niveau: "zilver", doel: 10, maat: (t) => t.vol, eenheid: "volledige trainingen" },
  { id: "dagen-25", naam: "Harde werker", uitleg: "25 trainingsdagen", icoon: "kalender", niveau: "zilver", doel: 25, maat: (t) => t.dagen, eenheid: "trainingsdagen" },
  { id: "perfecte-week", naam: "Perfecte week", uitleg: "Elke dag van maandag tot zondag getraind", icoon: "schild", niveau: "goud", doel: 1, maat: (t) => t.perfecteWeken, eenheid: "perfecte week" },
  { id: "reeks-14", naam: "Onstuitbaar", uitleg: "14 dagen op rij getraind", icoon: "vlam", niveau: "goud", doel: 14, maat: (t) => t.maxReeks, eenheid: "dagen op rij" },
  { id: "vol-25", naam: "Topfit", uitleg: "25 volledige trainingen", icoon: "ster", niveau: "goud", doel: 25, maat: (t) => t.vol, eenheid: "volledige trainingen" },
  { id: "dagen-50", naam: "Machine", uitleg: "50 trainingsdagen", icoon: "kalender", niveau: "goud", doel: 50, maat: (t) => t.dagen, eenheid: "trainingsdagen" },
  { id: "reeks-30", naam: "IJzeren wil", uitleg: "30 dagen op rij getraind", icoon: "vlam", niveau: "legende", doel: 30, maat: (t) => t.maxReeks, eenheid: "dagen op rij" },
  { id: "dagen-100", naam: "Legende", uitleg: "100 trainingsdagen", icoon: "kroon", niveau: "legende", doel: 100, maat: (t) => t.dagen, eenheid: "trainingsdagen" },
];

export const badgeDef = (id: string) => BADGES.find((b) => b.id === id)!;

export type BadgeStand = { id: string; behaald: string | null; stand: number; doel: number };

/** Alle badges met de dag waarop ze behaald werden (of null) en de stand. */
export function badgesVan(dagen: DagStand[], nu: string): BadgeStand[] {
  const lijst = dagen.filter((d) => d.datum <= nu).sort((a, b) => a.datum.localeCompare(b.datum));
  const t: Teller = { dagen: 0, vol: 0, maxReeks: 0, weekends: 0, perfecteWeken: 0, comebacks: 0 };
  const behaald = new Map<string, string>();
  let vorige: string | null = null;
  let reeks = 0;
  for (const d of lijst) {
    if (volledig(d)) t.vol++;
    if (telt(d)) {
      t.dagen++;
      const gat = vorige ? Math.round((naarMs(d.datum) - naarMs(vorige)) / dagMs) : 0;
      reeks = gat === 1 ? reeks + 1 : 1;
      if (gat > 7) t.comebacks++;
      t.maxReeks = Math.max(t.maxReeks, reeks);
      if (weekdag(d.datum) === 6 && gat === 1) t.weekends++;
      if (weekdag(d.datum) === 6 && reeks >= 7) t.perfecteWeken++;
      vorige = d.datum;
    }
    for (const b of BADGES) if (!behaald.has(b.id) && b.maat(t) >= b.doel) behaald.set(b.id, d.datum);
  }
  return BADGES.map((b) => ({ id: b.id, behaald: behaald.get(b.id) ?? null, stand: Math.min(b.doel, b.maat(t)), doel: b.doel }));
}

/** De niet-behaalde badge waar de speler het verst mee staat, voor "nog x tot ...". */
export function volgendeBadge(standen: BadgeStand[]): (BadgeStand & { def: BadgeDef }) | null {
  let beste: (BadgeStand & { def: BadgeDef }) | null = null;
  const deel = (x: BadgeStand) => x.stand / x.doel;
  for (const s of standen) {
    // Een comeback is geen doel om naartoe te werken.
    if (s.behaald || s.id === "comeback") continue;
    if (!beste || deel(s) > deel(beste) || (deel(s) === deel(beste) && s.doel - s.stand < beste.doel - beste.stand)) beste = { ...s, def: badgeDef(s.id) };
  }
  return beste;
}

export type KlassementRij = {
  id: string;
  naam: string;
  ik: boolean;
  /** Staat de speler zelf uit het klassement (enkel zichtbaar voor hemzelf en de trainer). */
  verborgen: boolean;
  week: number;
  maand: number;
  reeks: number;
  badges: number;
  /** De laatst behaalde badges, nieuwste eerst. */
  laatste: string[];
};

/** Een rij van het klassement uit de dagen van een speler. */
export function klassementRij(basis: Pick<KlassementRij, "id" | "naam" | "ik" | "verborgen">, dagen: DagStand[], nu: string): KlassementRij {
  const p = puntenPeriode(dagen, nu);
  const b = badgesVan(dagen, nu).filter((x) => x.behaald);
  return {
    ...basis,
    week: p.week,
    maand: p.maand,
    reeks: reeksNu(dagen, nu),
    badges: b.length,
    laatste: b
      .sort((x, y) => y.behaald!.localeCompare(x.behaald!) || BADGES.findIndex((d) => d.id === y.id) - BADGES.findIndex((d) => d.id === x.id))
      .slice(0, 3)
      .map((x) => x.id),
  };
}

/** Korte namen: voornaam, met de eerste letter van de achternaam als twee spelers dezelfde voornaam hebben. */
export function korteNamen(spelers: { id: string; voornaam: string; achternaam: string }[]): Map<string, string> {
  const tel = new Map<string, number>();
  for (const s of spelers) tel.set(s.voornaam.trim().toLowerCase(), (tel.get(s.voornaam.trim().toLowerCase()) ?? 0) + 1);
  return new Map(
    spelers.map((s) => {
      const dubbel = (tel.get(s.voornaam.trim().toLowerCase()) ?? 0) > 1;
      const a = s.achternaam.trim()[0];
      return [s.id, dubbel && a ? `${s.voornaam} ${a.toUpperCase()}.` : s.voornaam];
    }),
  );
}
