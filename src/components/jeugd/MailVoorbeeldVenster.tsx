"use client";

import { useState } from "react";
import { Send, X } from "lucide-react";

export type MailVoorbeeld = { aan: string; onderwerp: string; html: string };

/**
 * Het venster "Zo ziet de mail eruit": per ontvanger de opgemaakte mail, met
 * onderaan "Nog aanpassen" en "Verstuur". Versturen gebeurt enkel van hieruit.
 */
export function MailVoorbeeldVenster({
  mails,
  bezig,
  onVerstuur,
  onSluit,
  uitleg = "Van: KWS Linkhout (info@kwslinkhout.be).",
}: {
  mails: MailVoorbeeld[];
  bezig: boolean;
  onVerstuur: () => void;
  onSluit: () => void;
  uitleg?: string;
}) {
  const [tab, zetTab] = useState(0);
  const huidig = mails[Math.min(tab, mails.length - 1)];
  if (!huidig) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Voorbeeld van de mail" className="fixed inset-0 z-50 grid place-items-center bg-inkt-900/60 p-3 sm:p-6">
      {/* Kolom die nooit hoger wordt dan het scherm: het voorbeeld krimpt, de knoppen onderaan blijven altijd zichtbaar. */}
      <div className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white text-left shadow-opgetild">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-zand-200 px-5 py-3">
          <h3 className="font-display text-xl font-bold uppercase">Zo ziet de mail eruit</h3>
          <button type="button" onClick={onSluit} aria-label="Sluiten" className="rounded-lg p-1.5 text-inkt-600 hover:bg-zand-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid shrink-0 gap-2 border-b border-zand-200 px-5 py-3 text-sm">
          {mails.length > 1 && (
            <div className="flex max-h-28 flex-wrap gap-2 overflow-y-auto">
              {mails.map((m, i) => (
                <button
                  key={`${m.aan}-${i}`}
                  type="button"
                  onClick={() => zetTab(i)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium ${i === tab ? "bg-inkt-900 text-white" : "bg-zand-100 text-inkt-800 hover:bg-zand-200"}`}
                >
                  {m.aan}
                </button>
              ))}
            </div>
          )}
          <p className="break-words">
            <span className="text-inkt-600">Aan:</span> {huidig.aan}
          </p>
          <p>
            <span className="text-inkt-600">Onderwerp:</span> {huidig.onderwerp}
          </p>
          <p className="text-inkt-600">{uitleg}</p>
        </div>
        <iframe title="Voorbeeld van de mail" srcDoc={huidig.html} sandbox="" className="min-h-32 w-full shrink grow basis-[55vh] bg-[#f4f1ec]" />
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-zand-200 px-5 py-3">
          <button type="button" onClick={onSluit} className="text-sm font-medium text-inkt-600 hover:underline">
            Nog aanpassen
          </button>
          <button
            type="button"
            onClick={onVerstuur}
            disabled={bezig}
            className="flex items-center gap-1.5 rounded-xl bg-primary-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-800 disabled:opacity-60"
          >
            <Send className="h-4 w-4" /> {bezig ? "Versturen…" : mails.length > 1 ? `Verstuur naar ${mails.length}` : "Verstuur"}
          </button>
        </div>
      </div>
    </div>
  );
}
