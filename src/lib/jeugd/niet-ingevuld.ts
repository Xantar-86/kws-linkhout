/**
 * Een evaluatie afsluiten zonder in te vullen, bijvoorbeeld omdat de speler
 * langdurig gekwetst is. De trainer (of keeperstrainer) kiest een reden.
 * "ingediend" blijft leeg, dus er volgt geen verslag. Speler en ouders kunnen
 * nog invullen, maar krijgen geen herinneringen meer.
 */
export const REDENEN = [
  { id: "gekwetst", tekst: "Langdurig gekwetst" },
  { id: "afwezig", tekst: "Te weinig aanwezig geweest" },
  { id: "nieuw", tekst: "Nog maar pas bij de ploeg" },
  { id: "gestopt", tekst: "Gestopt of vertrokken" },
  { id: "andere", tekst: "Andere reden" },
] as const;

export type RedenId = (typeof REDENEN)[number]["id"];

export const UITLEG_MAX = 200;
