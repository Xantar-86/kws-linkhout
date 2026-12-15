"use client";

import { useActionState, useState } from "react";
import { MessageSquare, Send } from "lucide-react";
import { berichtSturen, trainerBerichtSturen, type Staat } from "./acties";

/** Het formulier om de jeugdcoördinator (of met `naarTrainer` de trainer) te schrijven, of te reageren op een gesprek. */
export function BerichtFormulier({
  spelerId,
  evaluatieId,
  knop,
  open = false,
  naarTrainer = false,
}: {
  spelerId: string;
  evaluatieId?: string;
  knop: string;
  open?: boolean;
  naarTrainer?: boolean;
}) {
  const [zichtbaar, zet] = useState(open);
  const [sleutel, nieuw] = useState(0);
  const [staat, actie, bezig] = useActionState(async (vorige: Staat, form: FormData) => {
    const r = await (naarTrainer ? trainerBerichtSturen : berichtSturen)(vorige, form);
    if (r?.ok) {
      nieuw((x) => x + 1);
      if (!open) zet(false);
    }
    return r;
  }, null);

  if (!zichtbaar)
    return (
      <div className="grid gap-2">
        {staat?.ok && <p className="text-sm font-medium text-emerald-800">{staat.ok}</p>}
        <button
          type="button"
          onClick={() => zet(true)}
          className="flex w-fit items-center gap-1.5 rounded-xl bg-inkt-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-700"
        >
          <MessageSquare className="h-4 w-4" /> {knop}
        </button>
      </div>
    );

  return (
    <form key={sleutel} action={actie} className="grid gap-2">
      <input type="hidden" name="speler" value={spelerId} />
      {evaluatieId && <input type="hidden" name="evaluatie" value={evaluatieId} />}
      <textarea
        name="tekst"
        required
        minLength={2}
        maxLength={4000}
        rows={4}
        placeholder="Schrijf je bericht…"
        className="w-full rounded-xl border border-zand-300 bg-white px-3 py-2.5 text-[15px] leading-relaxed outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-100"
      />
      {staat?.fout && <p className="text-sm font-medium text-primary-800">{staat.fout}</p>}
      {staat?.ok && <p className="text-sm font-medium text-emerald-800">{staat.ok}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button
          disabled={bezig}
          className="flex items-center gap-1.5 rounded-xl bg-primary-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-800 disabled:opacity-60"
        >
          <Send className="h-4 w-4" /> {bezig ? "Versturen…" : "Versturen"}
        </button>
        {!open && (
          <button type="button" onClick={() => zet(false)} className="text-sm font-medium text-inkt-600 hover:underline">
            Annuleren
          </button>
        )}
      </div>
    </form>
  );
}
