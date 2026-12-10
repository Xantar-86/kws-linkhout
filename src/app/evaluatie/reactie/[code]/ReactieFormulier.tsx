"use client";

import { useActionState, useState } from "react";
import { reactieBewaren } from "../acties";

type Staat = { fout?: string; ok?: string } | null;

export function ReactieFormulier({ code, naam }: { code: string; naam: string }) {
  const [tekst, setTekst] = useState("");
  const [wie, setWie] = useState(naam);
  const [staat, verstuur, bezig] = useActionState<Staat, FormData>(async (vorige, form) => {
    const uit = await reactieBewaren(vorige, form);
    if (uit?.ok) setTekst("");
    return uit;
  }, null);
  const veld =
    "w-full rounded-lg border border-zand-300 bg-white px-3 py-2.5 text-[15px] text-inkt-900 outline-none focus:border-primary-700 focus:ring-2 focus:ring-primary-700/15";

  return (
    <form action={verstuur} className="grid gap-4 rounded-xl border border-zand-200 bg-white p-5">
      <input type="hidden" name="code" value={code} />
      <h2 className="font-display text-xl font-bold uppercase">Reageer</h2>
      <label className="grid gap-1">
        <span className="text-sm font-medium">Je reactie</span>
        <textarea name="tekst" rows={6} maxLength={4000} required value={tekst} onChange={(e) => setTekst(e.target.value)} className={veld} />
      </label>
      <label className="grid gap-1">
        <span className="text-sm font-medium">Je naam (niet verplicht)</span>
        <input name="naam" maxLength={80} value={wie} onChange={(e) => setWie(e.target.value)} className={veld} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          disabled={bezig || tekst.trim().length < 2}
          className="inline-flex items-center justify-center rounded-lg bg-primary-700 px-5 py-3 text-base font-semibold text-white hover:bg-primary-800 disabled:opacity-60"
        >
          {bezig ? "Versturen..." : "Verstuur"}
        </button>
        <span className="text-sm text-inkt-600">De jeugdcoördinatoren krijgen een melding.</span>
      </div>
      {staat?.fout && <p className="rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-800">{staat.fout}</p>}
      {staat?.ok && (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {staat.ok}
        </p>
      )}
    </form>
  );
}
