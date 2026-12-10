"use client";

import { useActionState, useState } from "react";
import { HandHeart } from "lucide-react";
import { vrijwilligerAanmelden, type Staat } from "./acties";

const TAKEN = ["Opbouw", "Bar of kantine", "Keuken", "Kassa of inschrijvingen", "Afbraak en opruimen", "Waar nodig"];
const veld = "w-full rounded-xl border border-zand-300 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-100";

/** "Ik help mee": voor een evenement of, zonder evenement, in het algemeen. */
export function Vrijwilliger({ evenement, naam, knop, licht = false }: { evenement?: string; naam: string; knop: string; licht?: boolean }) {
  const [open, zet] = useState(false);
  const [staat, actie, bezig] = useActionState(async (vorige: Staat, form: FormData) => {
    const r = await vrijwilligerAanmelden(vorige, form);
    if (r?.ok) zet(false);
    return r;
  }, null);

  if (!open)
    return (
      <div className="grid gap-2">
        {staat?.ok ? (
          <p className="text-sm font-medium text-emerald-800">{staat.ok}</p>
        ) : (
          <button
            type="button"
            onClick={() => zet(true)}
            className={`flex w-fit items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition ${licht ? "border border-zand-300 bg-white text-inkt-900 hover:border-primary-600 hover:text-primary-700" : "bg-inkt-900 text-white hover:bg-primary-700"}`}
          >
            <HandHeart className="h-4 w-4" /> {knop}
          </button>
        )}
      </div>
    );

  return (
    <form action={actie} className="grid gap-3 rounded-xl border border-zand-200 bg-zand-50 p-4">
      {evenement && <input type="hidden" name="evenement" value={evenement} />}
      <p className="text-sm font-medium">{evenement ? `Meehelpen bij ${evenement}` : "Meehelpen bij de club"}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Naam</span>
          <input name="naam" required minLength={2} maxLength={120} defaultValue={naam} autoComplete="name" className={veld} />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Telefoon (niet verplicht)</span>
          <input name="telefoon" type="tel" maxLength={40} autoComplete="tel" className={veld} />
        </label>
      </div>
      <fieldset className="grid gap-1 text-sm">
        <legend className="mb-1 font-medium">Waar help je graag?</legend>
        <div className="flex flex-wrap gap-2">
          {TAKEN.map((t) => (
            <label key={t} className="flex cursor-pointer items-center gap-2 rounded-xl border border-zand-300 bg-white px-3 py-2 has-[:checked]:border-primary-600 has-[:checked]:bg-primary-50">
              <input type="checkbox" name="taak" value={t} className="accent-primary-700" /> {t}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="grid gap-1 text-sm">
        <span className="font-medium">Opmerking (niet verplicht)</span>
        <textarea name="opmerking" maxLength={2000} rows={2} placeholder="Bv. enkel op zaterdag, of samen met iemand" className={veld} />
      </label>
      <p className="text-xs text-inkt-600">Je aanmelding gaat naar info@kwslinkhout.be. De club neemt contact met je op via je e-mailadres.</p>
      {staat?.fout && <p className="text-sm font-medium text-primary-800">{staat.fout}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={bezig} className="rounded-xl bg-primary-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-800 disabled:opacity-60">
          {bezig ? "Versturen…" : "Ik help mee"}
        </button>
        <button type="button" onClick={() => zet(false)} className="text-sm font-medium text-inkt-600 hover:underline">
          Annuleren
        </button>
      </div>
    </form>
  );
}
