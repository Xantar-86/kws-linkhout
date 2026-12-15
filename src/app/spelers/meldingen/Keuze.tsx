"use client";

import { useActionState } from "react";
import { evaluatieKeuzeBewaren } from "../meldingen-acties";

/** Hoe de trainer meldingen over ingevulde evaluaties wil krijgen. */
export function EvaluatieKeuze({ huidig, keuzes }: { huidig: string; keuzes: Record<string, string> }) {
  const [staat, actie, bezig] = useActionState(evaluatieKeuzeBewaren, null);
  return (
    <form action={actie} className="grid gap-2">
      {Object.entries(keuzes).map(([k, tekst]) => (
        <label key={k} className="flex items-center gap-2 text-sm">
          <input type="radio" name="keuze" value={k} defaultChecked={k === huidig} className="h-4 w-4 accent-primary-700" />
          {tekst}
        </label>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={bezig} className="w-fit rounded-xl bg-inkt-900 px-4 py-2 text-sm font-bold text-white hover:bg-primary-700 disabled:opacity-60">
          {bezig ? "Bewaren…" : "Bewaar"}
        </button>
        {staat?.ok && <span className="text-sm font-medium text-emerald-800">{staat.ok}</span>}
        {staat?.fout && <span className="text-sm font-medium text-primary-800">{staat.fout}</span>}
      </div>
    </form>
  );
}
