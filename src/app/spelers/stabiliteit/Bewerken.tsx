"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff, LogOut, Pencil, Plus, Trash2 } from "lucide-react";
import { Figuur } from "@/components/stabiliteit/Figuur";
import { FIGUURNAMEN } from "@/lib/stabiliteit/figuren";
import { knop, knopLicht, veld } from "@/components/jeugd/Formulieren";

type Staat = { fout?: string; ok?: string } | null;
type Actie = (vorige: Staat, form: FormData) => Promise<Staat>;

function Bericht({ staat }: { staat: Staat }) {
  if (!staat) return null;
  return staat.fout ? (
    <p className="rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-800">{staat.fout}</p>
  ) : (
    <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{staat.ok}</p>
  );
}

/** Keuze van de lijntekening, als raster met voorbeeldjes. */
function FiguurKiezer({ gekozen }: { gekozen: string }) {
  const [k, setK] = useState(gekozen);
  return (
    <fieldset className="grid gap-1.5">
      <legend className="text-sm font-medium text-inkt-800">Tekening</legend>
      <input type="hidden" name="figuur" value={k} />
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
        <button
          type="button"
          onClick={() => setK("")}
          className={`grid aspect-[4/3] place-items-center rounded-lg border text-xs ${k === "" ? "border-primary-700 bg-primary-50 text-primary-800" : "border-zand-300 bg-white text-inkt-600"}`}
        >
          Geen
        </button>
        {Object.entries(FIGUURNAMEN).map(([sleutel, naam]) => (
          <button
            key={sleutel}
            type="button"
            title={naam}
            aria-label={naam}
            aria-pressed={k === sleutel}
            onClick={() => setK(sleutel)}
            className={`grid aspect-[4/3] place-items-center rounded-lg border p-1 ${k === sleutel ? "border-primary-700 bg-primary-50 text-primary-800" : "border-zand-300 bg-white text-inkt-800 hover:border-inkt-600"}`}
          >
            <Figuur k={sleutel} className="w-full" accent="#dc2626" />
          </button>
        ))}
      </div>
      {k && <span className="text-xs text-inkt-600">Gekozen: {FIGUURNAMEN[k]}</span>}
    </fieldset>
  );
}

type OefWaarden = { id?: string; naam: string; dosering: string; beschrijving: string; figuur: string };

/** Formulier voor een nieuwe of bestaande oefening. */
export function OefeningFormulier({
  actie,
  voor,
  blok,
  waarden,
  knopTekst,
  label,
  licht = false,
}: {
  actie: Actie;
  voor: string;
  blok?: string;
  waarden?: OefWaarden;
  knopTekst: string;
  label: React.ReactNode;
  licht?: boolean;
}) {
  const [open, setOpen] = useState(false);
  // Na een geslaagde nieuwe oefening klapt het formulier dicht.
  const [staat, verstuur, bezig] = useActionState(async (vorige: Staat, form: FormData) => {
    const uit = await actie(vorige, form);
    if (uit?.ok && !waarden) setOpen(false);
    return uit;
  }, null);
  if (!open)
    return (
      <div className="grid gap-2">
        <button type="button" onClick={() => setOpen(true)} className={licht ? "inline-flex items-center gap-1 text-xs font-medium text-inkt-600 hover:text-inkt-900" : `${knopLicht} gap-1.5`}>
          {label}
        </button>
        {!waarden && staat?.ok && <Bericht staat={staat} />}
      </div>
    );
  return (
    <form action={verstuur} className="grid gap-3 rounded-xl border border-zand-300 bg-zand-50 p-4">
      <input type="hidden" name="voor" value={voor} />
      {blok && <input type="hidden" name="blok" value={blok} />}
      {waarden?.id && <input type="hidden" name="id" value={waarden.id} />}
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <label className="grid gap-1 text-sm font-medium text-inkt-800">
          Naam
          <input name="naam" required maxLength={80} defaultValue={waarden?.naam} placeholder="bv. Plank op één arm" className={veld} />
        </label>
        <label className="grid gap-1 text-sm font-medium text-inkt-800">
          Hoeveel
          <input name="dosering" maxLength={40} defaultValue={waarden?.dosering} placeholder="45 sec, 1 min of 20 keer" className={veld} />
        </label>
      </div>
      <p className="-mt-1 text-xs text-inkt-600">Met een tijd (sec of min) krijgen de spelers een timer en kunnen ze pas afvinken als die gelopen heeft.</p>
      <label className="grid gap-1 text-sm font-medium text-inkt-800">
        Uitleg
        <textarea name="beschrijving" maxLength={400} rows={2} defaultValue={waarden?.beschrijving} placeholder="Hoe voer je de oefening goed uit?" className={veld} />
      </label>
      <FiguurKiezer gekozen={waarden?.figuur ?? ""} />
      <Bericht staat={staat} />
      <div className="flex flex-wrap gap-2">
        <button className={knop} disabled={bezig}>
          {bezig ? "Even bewaren..." : knopTekst}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={knopLicht}>
          Sluiten
        </button>
      </div>
    </form>
  );
}

type BlokWaarden = { id?: string; titel: string; rondes: number; notitie: string };

export function BlokFormulier({ actie, voor, waarden, knopTekst, label, licht = false }: { actie: Actie; voor: string; waarden?: BlokWaarden; knopTekst: string; label: React.ReactNode; licht?: boolean }) {
  const [open, setOpen] = useState(false);
  const [staat, verstuur, bezig] = useActionState(actie, null);
  if (!open)
    return (
      <div className="grid gap-2">
        <button type="button" onClick={() => setOpen(true)} className={licht ? "inline-flex items-center gap-1 text-xs font-medium text-inkt-600 hover:text-inkt-900" : `${knopLicht} gap-1.5`}>
          {label}
        </button>
        {staat?.ok && !waarden && <Bericht staat={staat} />}
      </div>
    );
  return (
    <form action={verstuur} className="grid gap-3 rounded-xl border border-zand-300 bg-zand-50 p-4">
      <input type="hidden" name="voor" value={voor} />
      {waarden?.id && <input type="hidden" name="id" value={waarden.id} />}
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <label className="grid gap-1 text-sm font-medium text-inkt-800">
          Naam van het blok
          <input name="titel" required maxLength={80} defaultValue={waarden?.titel} placeholder="bv. Extra keepers" className={veld} />
        </label>
        <label className="grid gap-1 text-sm font-medium text-inkt-800">
          Rondes
          <select name="rondes" defaultValue={waarden?.rondes ?? 1} className={veld}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="grid gap-1 text-sm font-medium text-inkt-800">
        Opmerking voor de spelers
        <input name="notitie" maxLength={300} defaultValue={waarden?.notitie} placeholder="bv. Doe de hele reeks twee keer." className={veld} />
      </label>
      <Bericht staat={staat} />
      <div className="flex flex-wrap gap-2">
        <button className={knop} disabled={bezig}>
          {knopTekst}
        </button>
        <button type="button" onClick={() => (setOpen(false), staat?.ok && waarden && location.reload())} className={knopLicht}>
          Sluiten
        </button>
      </div>
    </form>
  );
}

/** Kleine knop met een icoon (verbergen, verwijderen), eventueel met bevestiging. */
export function IcoonActie({ actie, id, soort, vraag }: { actie: Actie; id: string; soort: "verberg" | "toon" | "weg" | "afmelden"; vraag?: string }) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  const [zeker, setZeker] = useState(false);
  const icoon = soort === "verberg" ? <EyeOff className="h-4 w-4" /> : soort === "toon" ? <Eye className="h-4 w-4" /> : soort === "afmelden" ? <LogOut className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />;
  const tekst = soort === "verberg" ? "Verbergen voor mijn ploeg" : soort === "toon" ? "Terug tonen" : soort === "afmelden" ? "Overal afmelden" : "Verwijderen";
  return (
    <form action={verstuur} className="inline-flex items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      {vraag && !zeker ? (
        <button type="button" onClick={() => setZeker(true)} title={tekst} aria-label={tekst} className="grid h-8 w-8 place-items-center rounded-lg text-inkt-600 hover:bg-zand-100 hover:text-primary-700">
          {icoon}
        </button>
      ) : vraag ? (
        <>
          <span className="text-xs text-inkt-700">{vraag}</span>
          <button className="text-xs font-semibold text-primary-700" disabled={bezig}>
            Ja
          </button>
          <button type="button" onClick={() => setZeker(false)} className="text-xs text-inkt-600">
            Nee
          </button>
        </>
      ) : (
        <button title={tekst} aria-label={tekst} disabled={bezig} className={`grid h-8 w-8 place-items-center rounded-lg hover:bg-zand-100 ${soort === "toon" ? "text-primary-700" : "text-inkt-600 hover:text-inkt-900"}`}>
          {icoon}
        </button>
      )}
      {staat?.fout && <span className="text-xs text-primary-700">{staat.fout}</span>}
    </form>
  );
}

export function PincodeFormulier({ actie, speler, eigen }: { actie: Actie; speler: string; eigen: boolean }) {
  const [open, setOpen] = useState(false);
  const [staat, verstuur, bezig] = useActionState(actie, null);
  if (!open)
    return (
      <div className="grid justify-items-end gap-1">
        <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-xs font-medium text-inkt-600 hover:text-inkt-900">
          <Pencil className="h-3.5 w-3.5" /> Pincode
        </button>
        {staat?.ok && <span className="text-xs text-emerald-800">{staat.ok}</span>}
      </div>
    );
  return (
    <form action={verstuur} className="flex flex-wrap items-center justify-end gap-2">
      <input type="hidden" name="speler" value={speler} />
      <input name="pincode" inputMode="numeric" pattern="\d{4}" maxLength={4} placeholder="4 cijfers" className={`${veld} w-28 py-1.5`} />
      <button className={`${knop} px-3 py-1.5`} disabled={bezig}>
        Bewaren
      </button>
      {eigen && (
        <button name="pincode" value="" className="text-xs text-inkt-600 underline" disabled={bezig}>
          Terug naar verjaardag
        </button>
      )}
      <button type="button" onClick={() => setOpen(false)} className="text-xs text-inkt-600">
        Annuleren
      </button>
      {staat?.fout && <span className="w-full text-right text-xs text-primary-700">{staat.fout}</span>}
    </form>
  );
}

export const PlusIcoon = () => <Plus className="h-4 w-4" />;
