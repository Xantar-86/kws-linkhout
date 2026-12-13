"use client";

import { useActionState, useState } from "react";
import { HeartPulse } from "lucide-react";
import { AANDACHT, type AandachtWaarden } from "@/lib/jeugd/aandacht-velden";
import { aandachtInvullen, type Staat } from "./acties";

const veld =
  "w-full rounded-xl border border-zand-300 bg-white px-3 py-2.5 text-[15px] font-normal leading-relaxed outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-100";

/** De aandachtspunten van een speler, in te vullen en aan te passen door een ouder. */
export function AandachtInvullen({
  spelerId,
  voornaam,
  waarden,
  naam,
}: {
  spelerId: string;
  voornaam: string;
  waarden: AandachtWaarden | null;
  /** De naam van de ouder zoals die in Spond staat, als voorstel. */
  naam: string;
}) {
  const [open, zet] = useState(false);
  const [staat, actie, bezig] = useActionState(async (vorige: Staat, form: FormData) => {
    const r = await aandachtInvullen(vorige, form);
    if (r?.ok) zet(false);
    return r;
  }, null);
  const leeg = !waarden || !(waarden.allergie || waarden.medisch || waarden.rekening);

  if (!open)
    return (
      <div className="grid gap-3">
        {leeg ? (
          <div className="flex items-start gap-3">
            <HeartPulse className="mt-0.5 h-5 w-5 shrink-0 text-primary-700" />
            <p className="text-sm text-inkt-700">
              Heeft {voornaam} een allergie, medicatie of iets waar de trainers rekening mee moeten houden? Vul het hier in, dan weten ze het.
            </p>
          </div>
        ) : (
          <dl className="grid gap-3">
            {AANDACHT.map((v) =>
              waarden?.[v.naam] ? (
                <div key={v.naam} className="grid gap-0.5 text-sm">
                  <dt className="font-medium text-inkt-900">{v.label}</dt>
                  <dd className="whitespace-pre-line text-inkt-700">{waarden[v.naam]}</dd>
                </div>
              ) : null,
            )}
          </dl>
        )}
        {staat?.ok && <p className="text-sm font-medium text-emerald-800">{staat.ok}</p>}
        <button
          type="button"
          onClick={() => zet(true)}
          className="w-fit rounded-xl bg-inkt-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-700"
        >
          {leeg ? "Invullen" : "Aanpassen"}
        </button>
      </div>
    );

  return (
    <form action={actie} className="grid gap-3">
      <input type="hidden" name="speler" value={spelerId} />
      {AANDACHT.map((v) => (
        <label key={v.naam} className="grid gap-1 text-sm font-medium text-inkt-900">
          {v.label}
          <textarea name={v.naam} rows={2} maxLength={2000} defaultValue={waarden?.[v.naam] ?? ""} placeholder={v.hint} className={veld} />
        </label>
      ))}
      <label className="grid gap-1 text-sm font-medium text-inkt-900">
        Je naam
        <input name="naam" maxLength={80} defaultValue={naam} placeholder="Bv. Mama van ..." className={veld} />
      </label>
      <label className="flex items-start gap-2.5 text-sm text-inkt-700">
        <input type="checkbox" name="toestemming" value="ja" className="mt-0.5 h-4 w-4 shrink-0 accent-primary-700" />
        <span>
          Ik geef KWS Linkhout de toestemming om deze info te bewaren en te tonen aan de trainers, de jeugdcoördinator en het bestuur van de
          ploeg van {voornaam}. Ik kan ze altijd aanpassen of wissen.
        </span>
      </label>
      <p className="text-xs text-inkt-600">Alles wissen? Maak de velden leeg en bewaar.</p>
      {staat?.fout && <p className="text-sm font-medium text-primary-800">{staat.fout}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button
          disabled={bezig}
          className="rounded-xl bg-primary-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-800 disabled:opacity-60"
        >
          {bezig ? "Bewaren…" : "Bewaren"}
        </button>
        <button type="button" onClick={() => zet(false)} className="text-sm font-medium text-inkt-600 hover:underline">
          Annuleren
        </button>
      </div>
    </form>
  );
}
