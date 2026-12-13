/** De velden van de aandachtspunten, gedeeld door de fiche en Mijn KWS. */
export const AANDACHT = [
  { naam: "allergie", label: "Allergieën en medicatie", hint: "Bv. allergisch voor noten of bijen, puffer of epipen bij zich" },
  { naam: "medisch", label: "Medisch", hint: "Bv. astma, diabetes, epilepsie, blessure of operatie" },
  { naam: "rekening", label: "Waar we rekening mee houden", hint: "Bv. bril, gehoor, concentratie, wie de speler ophaalt" },
] as const;

export type AandachtWaarden = { allergie: string | null; medisch: string | null; rekening: string | null };

/** De drie velden uit een formulier, ingekort en leeg als null. */
export function aandachtUitFormulier(form: FormData): AandachtWaarden {
  const tekst = (k: string) => String(form.get(k) ?? "").trim().slice(0, 2000) || null;
  return { allergie: tekst("allergie"), medisch: tekst("medisch"), rekening: tekst("rekening") };
}
