/**
 * Momenten voor een gesprek met de trainer: opmaak en de agenda (.ics).
 * Geen database hier, zodat ook de formulieren in de browser dit kunnen gebruiken.
 *
 * Een moment is een tijdstip in Belgische tijd zonder tijdzone ("2026-12-17T19:00"),
 * zoals de trainer het intikt. De agenda krijgt de tijdzone Europe/Brussels mee.
 */

export type Moment = { op: string; waar: string };

export const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
export const MAX_MOMENTEN = 4;
export const DUREN = [15, 20, 30, 45, 60] as const;
export const PLAATSEN = ["Kantine KWS Linkhout", "Aan het veld na de training", "Telefonisch", "Videogesprek"];

/** Nu in Belgische tijd, in dezelfde vorm als een moment. */
export function nuInBelgie(): string {
  // sv-SE geeft "2026-12-17 19:00".
  return new Date().toLocaleString("sv-SE", { timeZone: "Europe/Brussels", hour12: false }).slice(0, 16).replace(" ", "T");
}

export function voorbij(op: string): boolean {
  return op <= nuInBelgie();
}

function alsDatum(op: string): Date {
  // Als UTC lezen en als UTC tonen: zo verschuift er niets door de tijdzone van server of gsm.
  return new Date(`${op}:00Z`);
}

function uur(op: string): string {
  const [u, m] = op.slice(11, 16).split(":");
  return `${Number(u)}u${m}`;
}

/** "donderdag 17 december om 19u00" */
export function momentLang(op: string): string {
  const d = alsDatum(op).toLocaleDateString("nl-BE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return `${d} om ${uur(op)}`;
}

/** "do 17 dec · 19u00" */
export function momentKort(op: string): string {
  const d = alsDatum(op)
    .toLocaleDateString("nl-BE", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .replace(/\./g, "");
  return `${d} · ${uur(op)}`;
}

/** Het gekozen moment, of null als er (nog) niets gekozen is of niets past. */
export function gekozenMoment(a: { momenten: Moment[]; gekozen: number | null }): Moment | null {
  return a.gekozen !== null && a.gekozen >= 0 ? (a.momenten[a.gekozen] ?? null) : null;
}

// ---------------------------------------------------------------------------
// Beschikbaarheid van de trainer: blokken opdelen in momenten

/** Een blok waarin de trainer tijd heeft voor gesprekken, bv. dinsdag 18u00 tot 20u00 in de kantine. */
export type Blok = { id: string; datum: string; van: string; tot: string; waar: string };
/** Een gesprek dat al vaststaat: daar kan geen ander gesprek meer. */
export type Bezet = { op: string; duur: number };

/** Minuten sinds 1970 voor een moment, zonder tijdzone (zoals alsDatum). */
export function minuten(op: string): number {
  return Date.parse(`${op}:00Z`) / 60000;
}

function alsOp(min: number): string {
  return new Date(min * 60000).toISOString().slice(0, 16);
}

export function overlapt(a: Bezet, b: Bezet): boolean {
  const a0 = minuten(a.op);
  const b0 = minuten(b.op);
  return a0 < b0 + b.duur && b0 < a0 + a.duur;
}

/**
 * De vrije momenten in de blokken van de trainer: elk blok in stukken van de
 * duur van het gesprek, zonder wat voorbij is en zonder wat overlapt met een
 * gesprek dat al vaststaat.
 */
export function vrijeMomenten(blokken: Blok[], duur: number, bezet: Bezet[], nu = nuInBelgie()): Moment[] {
  const uit = new Map<string, Moment>();
  for (const b of blokken) {
    const begin = minuten(`${b.datum}T${b.van.slice(0, 5)}`);
    const einde = minuten(`${b.datum}T${b.tot.slice(0, 5)}`);
    for (let t = begin; t + duur <= einde; t += duur) {
      const op = alsOp(t);
      if (op <= nu || uit.has(op)) continue;
      if (bezet.some((x) => overlapt({ op, duur }, x))) continue;
      uit.set(op, { op, waar: b.waar });
    }
  }
  return [...uit.values()].sort((a, b) => a.op.localeCompare(b.op));
}

/** Wat we vooraf aanvinken: eerst het eerste moment van elke dag, dan de vroegste. */
export function voorstelUitAgenda(vrij: Moment[], max = 3): Moment[] {
  const gekozen: Moment[] = [];
  const dagen = new Set<string>();
  for (const m of vrij) {
    if (gekozen.length >= max) break;
    if (dagen.has(m.op.slice(0, 10))) continue;
    dagen.add(m.op.slice(0, 10));
    gekozen.push(m);
  }
  for (const m of vrij) {
    if (gekozen.length >= max) break;
    if (!gekozen.includes(m)) gekozen.push(m);
  }
  return gekozen.sort((a, b) => a.op.localeCompare(b.op));
}

/** "dinsdag 15 december" */
export function dagLang(datum: string): string {
  return alsDatum(`${datum}T12:00`).toLocaleDateString("nl-BE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}

/** "18u00" */
export function uurKort(op: string): string {
  return uur(op);
}

// ---------------------------------------------------------------------------
// Agenda (iCalendar, RFC 5545)

const TIJDZONE = [
  "BEGIN:VTIMEZONE",
  "TZID:Europe/Brussels",
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "TZNAME:CEST",
  "DTSTART:19700329T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "TZNAME:CET",
  "DTSTART:19701025T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];

function icsTekst(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Lange regels vouwen op 75 bytes, zoals de standaard vraagt. */
const bytes = (s: string) => new TextEncoder().encode(s).length;

function vouw(regel: string): string {
  const uit: string[] = [];
  let rest = regel;
  let eerste = true;
  while (bytes(rest) > (eerste ? 75 : 74)) {
    let n = eerste ? 75 : 74;
    // Niet midden in een teken met meerdere bytes knippen.
    while (bytes(rest.slice(0, n)) > (eerste ? 75 : 74)) n--;
    uit.push((eerste ? "" : " ") + rest.slice(0, n));
    rest = rest.slice(n);
    eerste = false;
  }
  uit.push((eerste ? "" : " ") + rest);
  return uit.join("\r\n");
}

function lokaal(op: string): string {
  return op.replace(/[-:]/g, "") + "00";
}

function plusMinuten(op: string, min: number): string {
  return new Date(alsDatum(op).getTime() + min * 60_000).toISOString().slice(0, 16);
}

export function agenda(o: {
  uid: string;
  volgnummer: number;
  moment: Moment;
  duur: number;
  titel: string;
  beschrijving: string;
}): string {
  const stempel = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const regels = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//KWS Linkhout//Spelersevaluatie//NL",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...TIJDZONE,
    "BEGIN:VEVENT",
    `UID:${o.uid}@kwslinkhout.be`,
    `SEQUENCE:${o.volgnummer}`,
    `DTSTAMP:${stempel}`,
    `DTSTART;TZID=Europe/Brussels:${lokaal(o.moment.op)}`,
    `DTEND;TZID=Europe/Brussels:${lokaal(plusMinuten(o.moment.op, o.duur))}`,
    `SUMMARY:${icsTekst(o.titel)}`,
    `LOCATION:${icsTekst(o.moment.waar)}`,
    `DESCRIPTION:${icsTekst(o.beschrijving)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:-PT1H",
    `DESCRIPTION:${icsTekst(o.titel)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return regels.map(vouw).join("\r\n") + "\r\n";
}
