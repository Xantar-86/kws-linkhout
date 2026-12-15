"use client";

import { useActionState, useState } from "react";
import type { Staat } from "./acties";

/**
 * Voor gescheiden ouders: "wij vullen apart in". Eerst uitleg en een
 * bevestiging; daarna kan enkel de jeugdcoördinator het terugzetten.
 */
export function OudersApartKnop({ actie, speler, voornaam }: { actie: (v: Staat, f: FormData) => Promise<Staat>; speler: string; voornaam: string }) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  const [open, zetOpen] = useState(false);
  if (staat?.ok) return <p className="text-sm text-emerald-900">{staat.ok}</p>;
  return (
    <div className="grid gap-2 text-sm text-inkt-700">
      {!open ? (
        <button type="button" onClick={() => zetOpen(true)} className="w-fit text-left font-medium text-primary-700 hover:underline">
          Vullen jullie de vragen voor de ouders liever elk apart in?
        </button>
      ) : (
        <form action={verstuur} className="grid gap-2">
          <input type="hidden" name="speler" value={speler} />
          <p>
            Bijvoorbeeld als jullie niet samenwonen. Dan krijgt elke ouder een eigen mail en link voor de vragen over {voornaam}, en ziet de ene ouder
            niet wat de andere invult. Ook de berichten met de trainer en de jeugdcoördinator blijven dan per ouder.
          </p>
          <p className="text-xs text-inkt-600">
            {voornaam} vult de eigen vragenlijst maar één keer in, bij een van jullie. Terugzetten kan via de jeugdcoördinator.
          </p>
          <span className="flex flex-wrap gap-2">
            <button disabled={bezig} className="rounded-lg bg-primary-700 px-4 py-2 font-semibold text-white hover:bg-primary-800 disabled:opacity-60">
              Ja, wij vullen apart in
            </button>
            <button type="button" onClick={() => zetOpen(false)} className="rounded-lg border border-zand-300 px-4 py-2 text-inkt-800">
              Annuleren
            </button>
          </span>
          {staat?.fout && <p className="text-primary-800">{staat.fout}</p>}
        </form>
      )}
    </div>
  );
}
