import { bouwMail } from "./uitnodiging";

/**
 * De evaluatiemails die de club zelf verstuurt vanaf info@kwslinkhout.be.
 *
 * Per speler en per mailadres vertrekt er precies één mail, met alle links
 * die voor dat adres bedoeld zijn:
 * - heeft de speler een eigen mailadres, dan krijgt hij zijn eigen link;
 * - zonder eigen adres gaat de link van de speler naar de ouders, samen met
 *   de vragen voor de ouders in dezelfde mail;
 * - de ouders krijgen de vragen voor de ouders, maar enkel de eerste ouder met
 *   een mailadres (eerst Spond, dan wie op de fiche toegevoegd werd).
 * Zo blijft het aantal mails zo klein mogelijk (Resend telt per mail).
 *
 * Vullen de ouders apart in (gescheiden ouders, zie lib/jeugd/apart), dan
 * krijgt elke ouder een eigen mail met een eigen link voor de ouders, en
 * beiden de link van de speler als die niet zelf meedoet.
 */

export const MAILS_PER_DAG = 80;
export const CLUB_ADRES = "info@kwslinkhout.be";

export type Groep = "jong" | "midden" | "oud";
export type Gesprek = "iedereen" | "kiezen" | "verplicht";

export type ClubMailPlan = {
  spelerId: string;
  voornaam: string;
  adres: string;
  /** Voornaam voor de aanhef; leeg = "Dag,". */
  aan: string;
  /** Het eigen adres van de speler (niet dat van een ouder). */
  naarSpeler: boolean;
  groep: Groep;
  gesprek: Gesprek;
  links: { speler?: string; ouders?: string };
  /** De ouders vullen apart in: de mail zegt dat de andere ouder een eigen link kreeg. */
  apart?: boolean;
};

export type ClubMailContext = { ploeg: string; ronde: string; tot: string; basis: string; vertrouwelijk: boolean };

type Persoon = { naam: string; email: string | null };

const GELDIG = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function adres(e: string | null | undefined): string | null {
  const a = e?.trim().toLowerCase();
  return a && GELDIG.test(a) ? a : null;
}

/**
 * Welke mails een speler nodig heeft. Adressen die voor deze speler al een
 * mail kregen (of krijgen), worden overgeslagen.
 *
 * De speler krijgt zijn link enkel zelf als hij zelf meedoet (vanaf U15, zie
 * lib/jeugd/zelf) en een eigen adres heeft. Anders gaat zijn link mee in de
 * mail naar de ouder, naast de link voor de ouders. Staat er geen ouder in
 * Spond, dan gaat de link naar het adres van de speler, gericht aan de ouder.
 */
export function planVoorSpeler(o: {
  spelerId: string;
  voornaam: string;
  email: string | null;
  /** Doet de speler zelf mee (oud genoeg)? */
  zelf: boolean;
  ouders: Persoon[];
  groep: Groep;
  gesprek: Gesprek;
  spelerLink?: string;
  oudersLink?: string;
  /** Apart invullen: de link voor de ouders per adres. Dan krijgt elke ouder hier een mail. */
  oudersLinks?: Map<string, string>;
  al: Set<string>;
}): { mails: ClubMailPlan[]; zonderAdres: boolean } {
  const eigen = o.zelf ? adres(o.email) : null;
  const apart = Boolean(o.oudersLinks?.size);
  const ouders = new Map<string, string>();
  for (const p of o.ouders) {
    const a = adres(p.email);
    // Zonder echte voornaam (bv. "Ouder" of "Mama") gewoon "Dag,".
    const voornaam = (p.naam ?? "").trim().split(/\s+/)[0] ?? "";
    const aan = /^(ouder|mama|papa|moeder|vader|mams|paps)$/i.test(voornaam) ? "" : voornaam;
    if (!a || ouders.has(a)) continue;
    // Apart: elke ouder met een eigen link. Anders maar één ouder per speler (de eerste met een
    // mailadres): zo blijft het aantal mails laag. Deelt de speler zijn adres met die ouder, dan
    // komen beide links in dezelfde mail.
    if (apart ? o.oudersLinks!.has(a) : !ouders.size) ouders.set(a, aan);
  }
  const perAdres = new Map<string, ClubMailPlan>();
  const voeg = (a: string, aan: string, naarSpeler: boolean, soort: "speler" | "ouders", link: string) => {
    const m = perAdres.get(a) ?? { spelerId: o.spelerId, voornaam: o.voornaam, adres: a, aan, naarSpeler, groep: o.groep, gesprek: o.gesprek, links: {}, apart };
    m.links[soort] = link;
    perAdres.set(a, m);
  };
  if (o.spelerLink) {
    if (eigen) voeg(eigen, o.voornaam, true, "speler", o.spelerLink);
    else if (ouders.size) for (const [a, aan] of ouders) voeg(a, aan, false, "speler", o.spelerLink);
    else {
      // Een jonge speler zonder ouder in Spond: zijn eigen adres is het enige dat we hebben (meestal
      // dat van een ouder). De mail spreekt dan de ouder aan, niet de speler.
      const enig = adres(o.email);
      if (enig) voeg(enig, "", false, "speler", o.spelerLink);
    }
  }
  if (apart) for (const [a, aan] of ouders) voeg(a, aan, false, "ouders", o.oudersLinks!.get(a)!);
  else if (o.oudersLink) for (const [a, aan] of ouders) voeg(a, aan, false, "ouders", o.oudersLink);
  const nodig = [...perAdres.values()];
  return {
    mails: nodig.filter((m) => !o.al.has(`${o.spelerId}|${m.adres}`)),
    zonderAdres: nodig.length === 0 && Boolean(o.spelerLink || o.oudersLink || apart),
  };
}

const STAPPEN_EIND = [
  "Niet in één keer klaar? Klik op Tussentijds bewaren en ga later verder via dezelfde link.",
  "Klik op Versturen als alles ingevuld is. Tot de einddatum kan je nog aanpassen.",
];
const VERTROUWELIJK = " Eén vak is enkel voor de jeugdcoördinator: wat je daar schrijft, krijgt de trainer niet te zien.";
const APART = "Jullie vullen de vragen voor de ouders elk apart in. Ook de andere ouder kreeg een eigen mail en link, en wat jij invult, ziet de andere ouder niet.";

export function maakClubMail(m: ClubMailPlan, c: ClubMailContext): { onderwerp: string; html: string; tekst: string } {
  const v = m.voornaam;
  const g = m.gesprek;
  const groet = m.aan ? `Dag ${m.aan},` : "Dag,";
  const jong = m.groep === "jong";
  const basis = { ploeg: c.ploeg, ronde: c.ronde, tot: c.tot, basis: c.basis, naam: "De jeugdwerking van KWS Linkhout", functie: `Spelersevaluatie ${c.ploeg}` };
  const verslag = "Daarna staat het verslag bovenaan dezelfde link.";

  // De speler zelf, met een eigen mailadres (niet bij de jongsten: daar leest een ouder mee).
  if (m.links.speler && !m.links.ouders && m.naarSpeler && !jong) {
    return bouwMail({
      ...basis,
      onderwerp: `Jouw evaluatie bij KWS Linkhout (${c.ploeg})`,
      titel: `Jouw evaluatie, ${v}`,
      groet: `Dag ${v},`,
      intro: [
        "Een paar keer per seizoen staan we bij KWS Linkhout even stil bij hoe het met elke speler gaat. Je trainer vult een evaluatie over jou in, en we zijn benieuwd hoe jij het zelf ziet.",
        "Er zijn geen goede of foute antwoorden: zeg gewoon eerlijk wat je denkt. Daar leren jij en je trainer het meest van.",
      ],
      knoppen: [{ tekst: "Mijn evaluatie invullen", link: m.links.speler }],
      stappen: ["Klik op de knop. Aanmelden is niet nodig.", "Beantwoord de vragen. Neem je tijd: het duurt een paar minuten.", ...STAPPEN_EIND],
      daarna:
        g === "iedereen"
          ? "Je trainer legt jouw antwoorden naast de eigen evaluatie en bespreekt ze samen met jou. Daarna vind je het verslag en je werkpunten bovenaan dezelfde link terug."
          : g === "verplicht"
            ? "Je trainer legt jouw antwoorden naast de eigen evaluatie en wil ze graag samen met jou en je ouders bespreken. De trainer neemt daarvoor zelf contact op. Daarna vind je het verslag en je werkpunten bovenaan dezelfde link terug."
            : "Je trainer legt jouw antwoorden naast de eigen evaluatie. Daarna vind je het verslag en je werkpunten bovenaan dezelfde link terug. Wil je er graag over praten? Spreek je trainer gerust aan.",
      persoonlijk: "Deze link is enkel voor jou: stuur hem niet door.",
      vraag: "Vragen? Antwoord gewoon op deze mail of spreek je trainer aan op training.",
    });
  }

  const spelerUitleg = jong
    ? `Met gezichtjes en korte vragen. Lees ze gerust samen met ${v}, maar laat ${v} zelf kiezen: het gaat om wat ${v} ervan vindt.`
    : `Laat ${v} de vragen zelf invullen, met wat hulp waar nodig. Er zijn geen goede of foute antwoorden.`;

  // De ouders krijgen beide links in één mail.
  if (m.links.speler && m.links.ouders) {
    return bouwMail({
      ...basis,
      onderwerp: `Evaluatie van ${v} bij KWS Linkhout (${c.ploeg})`,
      titel: `De evaluatie van ${v}`,
      groet,
      intro: [
        `Een paar keer per seizoen staan we bij KWS Linkhout even stil bij hoe het met elke speler gaat. De trainer vult een evaluatie over ${v} in. We zijn benieuwd hoe ${v} het zelf ziet, en hoe jij het als ouder ziet.`,
        `Daarom krijg je twee links: een vragenlijst die ${v} zelf invult, en een paar vragen voor de ouders.`,
        ...(m.apart
          ? [`${APART} De vragenlijst van ${v} vult ${v} maar één keer in, bij een van jullie: staat ze al ingevuld, dan is dat in orde.`]
          : []),
      ],
      knoppen: [
        { label: `1. Voor ${v}`, uitleg: spelerUitleg, tekst: `${v} vult zelf in`, link: m.links.speler },
        {
          label: "2. Voor de ouders",
          uitleg: `Niet over voetbaltechniek, wel over hoe ${v} zich voelt bij de ploeg en de club, wat je thuis hoort en waar we rekening mee kunnen houden.`,
          tekst: "Vragen voor de ouders invullen",
          link: m.links.ouders,
        },
      ],
      stappen: [
        "Klik op de knoppen. Aanmelden is niet nodig.",
        "Elke vragenlijst duurt een paar minuten.",
        ...(g === "kiezen" ? ["Duid onderaan de vragen voor de ouders aan of je graag een gesprek met de trainer hebt."] : []),
        ...STAPPEN_EIND,
      ],
      daarna:
        (g === "iedereen"
          ? `De trainer legt de antwoorden naast de eigen evaluatie en bespreekt ze met ${v}. ${verslag}`
          : g === "verplicht"
            ? `De trainer legt de antwoorden naast de eigen evaluatie en plant graag een gesprek met jullie. De trainer neemt daarvoor zelf contact op. ${verslag}`
            : `De trainer legt de antwoorden naast de eigen evaluatie. Wil je graag een gesprek? Duid dat aan bij de vragen voor de ouders, dan neemt de trainer contact op. ${verslag}`) +
        (c.vertrouwelijk ? VERTROUWELIJK : ""),
      persoonlijk: `Deze links horen bij ${v}: stuur ze niet door.`,
      vraag: "Vragen? Antwoord gewoon op deze mail of spreek de trainer aan aan het veld.",
    });
  }

  // Enkel de link die de speler zelf invult (bv. een eigen adres bij de jongsten).
  if (m.links.speler) {
    return bouwMail({
      ...basis,
      onderwerp: `Evaluatie van ${v} bij KWS Linkhout (${c.ploeg})`,
      titel: `${v} vult zelf in`,
      groet,
      intro: [
        `Een paar keer per seizoen staan we bij KWS Linkhout even stil bij hoe het met elke speler gaat. De trainer vult een evaluatie over ${v} in, en we zijn benieuwd hoe ${v} het zelf ziet.`,
        spelerUitleg,
      ],
      knoppen: [{ tekst: `Evaluatie van ${v} invullen`, link: m.links.speler }],
      stappen: ["Klik op de knop. Aanmelden is niet nodig.", jong ? `Bij de meeste vragen kiest ${v} een gezichtje.` : "Het duurt een paar minuten.", ...STAPPEN_EIND],
      daarna:
        g === "verplicht"
          ? `De trainer legt de antwoorden naast de eigen evaluatie en plant graag een gesprek. De trainer neemt daarvoor zelf contact op. ${verslag}`
          : `De trainer legt de antwoorden naast de eigen evaluatie. ${verslag}`,
      persoonlijk: `Deze link is enkel voor ${v}: stuur hem niet door.`,
      vraag: "Vragen? Antwoord gewoon op deze mail of spreek de trainer aan op training.",
    });
  }

  // Enkel de vragen voor de ouders (de speler kreeg zijn eigen mail).
  return bouwMail({
    ...basis,
    onderwerp: `Evaluatie van ${v}: vragen voor de ouders (${c.ploeg})`,
    titel: "Hoe zie jij het, als ouder?",
    groet,
    intro: [
      `Een paar keer per seizoen staan we bij KWS Linkhout even stil bij hoe het met elke speler gaat. De trainer vult een evaluatie over ${v} in, ${v} kreeg een eigen link om dat zelf te doen, en we horen graag hoe jij het als ouder ziet.`,
      `Het gaat niet over voetbaltechniek, wel over hoe ${v} zich voelt bij de ploeg en de club, wat je thuis hoort en waar we rekening mee kunnen houden.`,
      ...(m.apart ? [APART] : []),
    ],
    knoppen: [{ tekst: "Vragen voor de ouders invullen", link: m.links.ouders! }],
    stappen: [
      "Klik op de knop. Aanmelden is niet nodig.",
      "Beantwoord de vragen. Het duurt een vijftal minuten.",
      ...(g === "kiezen" ? ["Duid onderaan aan of je graag een gesprek met de trainer hebt."] : []),
      ...STAPPEN_EIND,
    ],
    daarna:
      (g === "iedereen"
        ? `De trainer neemt je antwoorden mee in het gesprek met ${v}. ${verslag}`
        : g === "verplicht"
          ? `De trainer plant graag een gesprek met jullie over ${v} en neemt daarvoor zelf contact op. ${verslag}`
          : `De trainer neemt je antwoorden mee in de evaluatie van ${v}. Wil je graag een gesprek? Duid dat onderaan aan, dan neemt de trainer contact op. ${verslag}`) +
      (c.vertrouwelijk ? VERTROUWELIJK : ""),
    persoonlijk: `Deze link hoort bij ${v}: stuur hem niet door.`,
    vraag: "Vragen? Antwoord gewoon op deze mail of spreek de trainer aan aan het veld.",
  });
}

/**
 * De mail als het verslag van de trainer klaarstaat. Die vertrekt pas als de
 * trainer het verslag vrijgaf én de speler zijn eigen evaluatie doorstuurde
 * (de ouders hoeven niet eerst in te vullen). Het gaat over de evaluatie van de speler, dus er gaat
 * één mail naar wie de link van de speler kreeg: de speler zelf als hij een
 * eigen adres heeft, anders de ouder die voor hem invulde. De link is die van
 * de speler: daar staan de scores naast elkaar en het verslag eronder.
 */
export function maakVerslagMail(m: { voornaam: string; aan: string; naarSpeler: boolean; link: string; ploeg: string; ronde: string; basis: string }) {
  const v = m.voornaam;
  const vast = {
    ploeg: m.ploeg,
    ronde: m.ronde,
    tot: "",
    basis: m.basis,
    naam: "De jeugdwerking van KWS Linkhout",
    functie: `Spelersevaluatie ${m.ploeg}`,
    koppen: { ondertitel: `${m.ronde} · ${m.ploeg}`, voorKnop: "Het verslag:", stappen: "Wat je er vindt", daarna: "Vragen?" },
    vraag: "",
  };
  if (m.naarSpeler) {
    return bouwMail({
      ...vast,
      onderwerp: `Je verslag bij KWS Linkhout staat klaar (${m.ploeg})`,
      titel: `Je verslag staat klaar, ${v}`,
      groet: `Dag ${v},`,
      intro: [
        "Je trainer en jij hebben de evaluatie ingevuld. Bedankt daarvoor!",
        "Je trainer heeft het verslag nu vrijgegeven. Je vindt het via dezelfde link waarmee je je evaluatie invulde.",
      ],
      knoppen: [{ tekst: "Mijn verslag bekijken", link: m.link }],
      stappen: [
        "Klik op de knop. Aanmelden is niet nodig.",
        "Bovenaan zie je jouw scores naast die van je trainer.",
        "Daaronder staat het verslag van je trainer, met je werkpunten.",
      ],
      daarna: "Vragen over je verslag, of wil je er graag eens over praten? Spreek je trainer gerust aan op training, of antwoord op deze mail.",
      persoonlijk: "Deze link is enkel voor jou: stuur hem niet door.",
    });
  }
  return bouwMail({
    ...vast,
    onderwerp: `Het verslag van ${v} staat klaar (${m.ploeg})`,
    titel: `Het verslag van ${v} staat klaar`,
    groet: m.aan ? `Dag ${m.aan},` : "Dag,",
    intro: [
      `De trainer en ${v} hebben de evaluatie ingevuld. Bedankt daarvoor!`,
      `De trainer heeft het verslag nu vrijgegeven. Je vindt het via dezelfde link waarmee ${v} de eigen evaluatie invulde.`,
    ],
    knoppen: [{ tekst: `Verslag van ${v} bekijken`, link: m.link }],
    stappen: [
      "Klik op de knop. Aanmelden is niet nodig.",
      `Bovenaan zie je de scores van ${v} naast die van de trainer.`,
      "Daaronder staat het verslag van de trainer, met de werkpunten.",
    ],
    daarna: `Vragen over het verslag, of wil je er graag eens over praten? Spreek de trainer gerust aan aan het veld, of antwoord op deze mail.`,
    persoonlijk: `Deze link hoort bij ${v}: stuur hem niet door.`,
  });
}

// ---------------------------------------------------------------------------
// Gesprek met de trainer: momenten voorstellen en bevestigen

type GesprekBasis = { voornaam: string; aan: string; ploeg: string; ronde: string; basis: string; link: string; trainer: string };

function gesprekVast(m: Pick<GesprekBasis, "ploeg" | "ronde" | "basis">, naam: string, functie: string) {
  return { ploeg: m.ploeg, ronde: m.ronde, tot: "", basis: m.basis, naam, functie, vraag: "" };
}

/** Naar de ouders: de trainer stelt een paar momenten voor. */
export function maakVoorstelMail(m: GesprekBasis & { momenten: { op: string; waar: string }[]; uitleg: string | null; lang: (op: string) => string }) {
  const v = m.voornaam;
  const meer = m.momenten.length > 1;
  return bouwMail({
    ...gesprekVast(m, m.trainer, `Trainer ${m.ploeg}, KWS Linkhout`),
    koppen: { ondertitel: `${m.ronde} · ${m.ploeg}`, voorKnop: meer ? "Kies het moment dat jullie het best past:" : "Laat weten of dit moment past:", stappen: "Zo werkt het", daarna: "Past er geen?" },
    onderwerp: `Gesprek over ${v}: kies een moment (${m.ploeg})`,
    titel: `Een gesprek over ${v}`,
    groet: m.aan ? `Dag ${m.aan},` : "Dag,",
    intro: [
      `Ik praat graag even met jullie over hoe het gaat met ${v}. ${meer ? "Deze momenten stel ik voor:" : "Dit moment stel ik voor:"}`,
      ...m.momenten.map((x) => `• ${m.lang(x.op)}, ${x.waar}`),
      ...(m.uitleg ? [m.uitleg] : []),
    ],
    knoppen: [{ tekst: meer ? "Moment kiezen" : "Moment bevestigen", link: m.link }],
    stappen: [
      "Klik op de knop. Aanmelden is niet nodig.",
      meer ? "Duid het moment aan dat jullie past." : "Bevestig dat het moment jullie past.",
      "Je krijgt meteen een bevestiging met een agenda-uitnodiging.",
    ],
    daarna: `Kies dan via dezelfde knop "Geen enkel moment past" en schrijf erbij wanneer het wel lukt. Dan zoek ik een ander moment.`,
    persoonlijk: `Deze link hoort bij ${v}: stuur hem niet door.`,
  });
}

/** Naar de ouders na hun keuze, met de agenda-uitnodiging als bijlage. */
export function maakBevestigingMail(m: GesprekBasis & { moment: { op: string; waar: string }; duur: number; lang: (op: string) => string }) {
  const v = m.voornaam;
  return bouwMail({
    ...gesprekVast(m, "De jeugdwerking van KWS Linkhout", `Spelersevaluatie ${m.ploeg}`),
    koppen: { ondertitel: `${m.ronde} · ${m.ploeg}`, voorKnop: "De afspraak bekijken of wijzigen:", stappen: "In je agenda", daarna: "Vragen?" },
    onderwerp: `Afgesproken: gesprek over ${v} op ${m.lang(m.moment.op)}`,
    titel: `Het gesprek over ${v} staat vast`,
    groet: m.aan ? `Dag ${m.aan},` : "Dag,",
    intro: [`Bedankt om een moment te kiezen. Het gesprek met ${m.trainer}, de trainer van ${v}, staat vast:`, `• ${m.lang(m.moment.op)} (ongeveer ${m.duur} minuten)`, `• ${m.moment.waar}`],
    knoppen: [{ tekst: "Afspraak bekijken", link: m.link }],
    stappen: [
      "In de bijlage zit een agenda-uitnodiging (gesprek.ics). Open ze om het gesprek in je agenda te zetten.",
      "Toch een ander moment nodig? Via de knop kies je opnieuw, zolang het gesprek niet begonnen is.",
    ],
    daarna: "Antwoord gerust op deze mail, of spreek de trainer aan aan het veld.",
    persoonlijk: `Deze link hoort bij ${v}: stuur hem niet door.`,
  });
}

/** Naar de trainer: wat de ouders kozen. */
export function maakKeuzeMail(m: {
  voornaam: string;
  naam: string;
  aan: string;
  ploeg: string;
  ronde: string;
  basis: string;
  link: string;
  moment: { op: string; waar: string } | null;
  antwoord: string | null;
  door: string | null;
  duur: number;
  lang: (op: string) => string;
}) {
  const wie = m.door ? `${m.door} (ouders van ${m.voornaam})` : `De ouders van ${m.voornaam}`;
  const vast = gesprekVast(m, "De jeugdwerking van KWS Linkhout", "Spelersevaluatie");
  if (m.moment)
    return bouwMail({
      ...vast,
      koppen: { ondertitel: `${m.ronde} · ${m.ploeg}`, voorKnop: "De evaluatie van de speler:", stappen: "In je agenda", daarna: "Na het gesprek" },
      onderwerp: `Afgesproken: gesprek over ${m.naam} op ${m.lang(m.moment.op)}`,
      titel: `Gesprek over ${m.voornaam} staat vast`,
      groet: m.aan ? `Dag ${m.aan},` : "Dag,",
      intro: [`${wie} kozen een moment:`, `• ${m.lang(m.moment.op)} (ongeveer ${m.duur} minuten)`, `• ${m.moment.waar}`],
      knoppen: [{ tekst: "Evaluatie openen", link: m.link }],
      stappen: [
        "In de bijlage zit een agenda-uitnodiging (gesprek.ics). Open ze om het gesprek in je agenda te zetten.",
        "In het overzicht van je ploeg zie je bij elk gesprek wat er afgesproken is.",
      ],
      daarna: "Duid in de evaluatie aan dat het besproken is. De datum van het gesprek staat er al klaar.",
      persoonlijk: "Kiezen de ouders later een ander moment, dan krijg je opnieuw een mail.",
    });
  return bouwMail({
    ...vast,
    koppen: { ondertitel: `${m.ronde} · ${m.ploeg}`, voorKnop: "Nieuwe momenten voorstellen:", stappen: "Wat nu?", daarna: "Liever bellen?" },
    onderwerp: `Geen moment past voor het gesprek over ${m.naam}`,
    titel: `Geen moment past voor ${m.voornaam}`,
    groet: m.aan ? `Dag ${m.aan},` : "Dag,",
    intro: [`${wie} lieten weten dat geen van de voorgestelde momenten past.`, ...(m.antwoord ? [`Ze schrijven: "${m.antwoord}"`] : [])],
    knoppen: [{ tekst: "Andere momenten voorstellen", link: m.link }],
    stappen: ["Open de evaluatie van de speler.", "Stel bij Gesprek nieuwe momenten voor. De ouders krijgen opnieuw een mail."],
    daarna: "Je kan de ouders natuurlijk ook gewoon bellen en het moment samen afspreken.",
    persoonlijk: "",
  });
}

// ---------------------------------------------------------------------------
// Herinnering: de evaluatie van de speler of de vragen voor de ouders staan nog open

export type HerinneringPlan = {
  spelerId: string;
  voornaam: string;
  adres: string;
  /** Voornaam voor de aanhef; leeg = "Dag,". */
  aan: string;
  naarSpeler: boolean;
  groep: Groep;
  /** Enkel de links die nog open staan. */
  links: { speler?: string; ouders?: string };
  apart: boolean;
};

/**
 * De herinnering naar wie de evaluatiemail kreeg en nog iets moet invullen.
 * Er staan enkel de links in die nog open staan; wat al verstuurd is, niet.
 */
export function maakHerinneringMail(m: HerinneringPlan, c: Omit<ClubMailContext, "vertrouwelijk">) {
  const v = m.voornaam;
  const basis = { ploeg: c.ploeg, ronde: c.ronde, tot: c.tot, basis: c.basis, naam: "De jeugdwerking van KWS Linkhout", functie: `Spelersevaluatie ${c.ploeg}` };
  const stappen = ["Klik op de knop. Aanmelden is niet nodig.", "Al begonnen? Via dezelfde link vind je terug wat je bewaarde.", ...STAPPEN_EIND];
  const nogNietVerstuurd = "Alles al ingevuld maar nog niet op Versturen geklikt? Open de link en klik onderaan op Versturen: pas dan komen de antwoorden bij de trainer.";

  if (m.naarSpeler && m.groep !== "jong" && m.links.speler && !m.links.ouders) {
    return bouwMail({
      ...basis,
      onderwerp: `Herinnering: jouw evaluatie bij KWS Linkhout (${c.ploeg})`,
      titel: `Nog even invullen, ${v}?`,
      groet: `Dag ${v},`,
      intro: [
        `Een vriendelijke herinnering: je evaluatie staat nog open. Je trainer is benieuwd hoe jij het zelf ziet. Invullen kan nog tot en met ${c.tot}.`,
        "Het duurt maar een paar minuten, en er zijn geen goede of foute antwoorden.",
      ],
      knoppen: [{ tekst: "Mijn evaluatie invullen", link: m.links.speler }],
      stappen,
      daarna: nogNietVerstuurd,
      persoonlijk: "Deze link is enkel voor jou: stuur hem niet door.",
      vraag: "Vragen? Antwoord gewoon op deze mail of spreek je trainer aan op training.",
    });
  }

  const beide = Boolean(m.links.speler && m.links.ouders);
  const wat = beide
    ? `de vragenlijst die ${v} zelf invult en de vragen voor de ouders staan nog open`
    : m.links.speler
      ? `de vragenlijst die ${v} zelf invult, staat nog open`
      : `de vragen voor de ouders over ${v} staan nog open`;
  const knoppen = [
    ...(m.links.speler ? [{ label: beide ? `Voor ${v}` : undefined, tekst: `${v} vult zelf in`, link: m.links.speler }] : []),
    ...(m.links.ouders ? [{ label: beide ? "Voor de ouders" : undefined, tekst: "Vragen voor de ouders invullen", link: m.links.ouders }] : []),
  ];
  return bouwMail({
    ...basis,
    onderwerp: `Herinnering: evaluatie van ${v} (${c.ploeg})`,
    titel: `Nog even invullen voor ${v}?`,
    groet: m.aan ? `Dag ${m.aan},` : "Dag,",
    intro: [
      `Een vriendelijke herinnering: ${wat}. Invullen kan nog tot en met ${c.tot}.`,
      `Het duurt maar een paar minuten. De trainer legt de antwoorden naast de eigen evaluatie, en daar hebben ${v} en de trainer het meest aan als iedereen meedoet.`,
      ...(m.apart && m.links.ouders ? ["Jullie vullen de vragen voor de ouders elk apart in: deze link is enkel voor jou."] : []),
      ...(m.apart && m.links.speler ? [`De vragenlijst van ${v} vult ${v} maar één keer in, bij een van jullie.`] : []),
    ],
    knoppen,
    stappen,
    daarna: nogNietVerstuurd,
    persoonlijk: `${knoppen.length > 1 ? "Deze links horen" : "Deze link hoort"} bij ${v}: stuur ${knoppen.length > 1 ? "ze" : "hem"} niet door.`,
    vraag: "Vragen? Antwoord gewoon op deze mail of spreek de trainer aan aan het veld.",
  });
}
