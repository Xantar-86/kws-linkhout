"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, MessageSquare, Send, X } from "lucide-react";
import { berichtVersturen, berichtVoorbeeld } from "./bericht-acties";
import type { Ontvanger, Voorbeeld } from "@/lib/jeugd/trainerbericht";

/**
 * Een bericht aan de ouders en/of de speler, vanuit het spelersdossier. Eerst
 * "Bekijk de mail": dat toont per ontvanger de mail zoals ze vertrekt.
 * Versturen kan enkel vanuit dat voorbeeld.
 */
export function BerichtAanThuis({
  spelerId,
  voornaam,
  ontvangers,
  eerder,
  voorstel,
  apart = false,
}: {
  spelerId: string;
  voornaam: string;
  ontvangers: Ontvanger[];
  eerder: boolean;
  /** De ouders vullen apart in (gescheiden ouders): berichten blijven per ouder. */
  apart?: boolean;
  /** Een tekst die al klaarstaat (een herinnering voor de evaluatie); het formulier staat dan meteen open. */
  voorstel?: string;
}) {
  const router = useRouter();
  const [open, zetOpen] = useState(Boolean(voorstel));
  const [gekozen, zetGekozen] = useState<Set<string>>(() => new Set(ontvangers.filter((o) => o.rol === "ouders").map((o) => o.adres)));
  const [tekst, zetTekst] = useState(voorstel ?? "");
  const [voorbeeld, zetVoorbeeld] = useState<{ mails: Voorbeeld[]; over: number } | null>(null);
  const [tab, zetTab] = useState(0);
  const [fout, zetFout] = useState<string | null>(null);
  const [ok, zetOk] = useState<string | null>(null);
  const [bezig, start] = useTransition();

  if (!ontvangers.length)
    return <p className="text-sm text-inkt-600">Er staat geen e-mailadres van de ouders of van {voornaam} in Spond. Een bericht sturen kan dus niet.</p>;

  const wissel = (adres: string) =>
    zetGekozen((g) => {
      const n = new Set(g);
      if (n.has(adres)) n.delete(adres);
      else n.add(adres);
      return n;
    });

  const bekijk = () => {
    zetFout(null);
    zetOk(null);
    start(async () => {
      const r = await berichtVoorbeeld(spelerId, [...gekozen], tekst);
      if (!r.ok) zetFout(r.bericht);
      else {
        zetTab(0);
        zetVoorbeeld({ mails: r.mails, over: r.over });
      }
    });
  };

  const verstuur = () => {
    start(async () => {
      const r = await berichtVersturen(spelerId, [...gekozen], tekst);
      if (!r.ok) {
        zetFout(r.bericht);
        zetVoorbeeld(null);
        return;
      }
      zetVoorbeeld(null);
      zetTekst("");
      zetOpen(false);
      zetOk(r.bericht);
      router.refresh();
    });
  };

  if (!open)
    return (
      <div className="grid gap-2">
        {ok && (
          <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            {ok}
          </p>
        )}
        <button
          type="button"
          onClick={() => zetOpen(true)}
          className="flex w-fit items-center gap-1.5 rounded-xl bg-inkt-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-700"
        >
          <MessageSquare className="h-4 w-4" /> {eerder ? "Nieuw bericht" : "Stuur een bericht"}
        </button>
      </div>
    );

  const huidig = voorbeeld?.mails[tab];
  return (
    <div className="grid gap-3 rounded-xl border border-zand-200 bg-zand-50 p-4">
      <fieldset className="grid gap-1.5">
        <legend className="mb-1 text-sm font-medium">Naar wie?</legend>
        {ontvangers.map((o) => (
          <label key={o.adres} className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={gekozen.has(o.adres)} onChange={() => wissel(o.adres)} className="mt-0.5 h-4 w-4 accent-primary-700" />
            <span className="min-w-0">
              <span className="font-medium">{o.rol === "speler" ? `${voornaam} zelf` : o.naam}</span>{" "}
              <span className="break-all text-inkt-600">{o.adres}</span>
            </span>
          </label>
        ))}
        <p className="text-xs text-inkt-600">
          {apart
            ? `De ouders vullen apart in: elke ouder ziet in Mijn KWS enkel wat naar hem of haar ging, plus wat je naar ${voornaam} stuurt. De jeugdcoördinator leest mee.`
            : `De ouders zien het gesprek altijd in Mijn KWS, ook als je enkel ${voornaam} aanduidt. De jeugdcoördinator leest mee.`}
        </p>
      </fieldset>
      <label className="grid gap-1">
        <span className="text-sm font-medium">Je bericht</span>
        <textarea
          value={tekst}
          onChange={(e) => zetTekst(e.target.value)}
          rows={6}
          maxLength={4000}
          placeholder="Typ gewoon je tekst. De aanhef, je handtekening en de knop om te antwoorden komen er vanzelf bij."
          className="w-full rounded-xl border border-zand-300 bg-white px-3 py-2.5 text-[15px] leading-relaxed outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-100"
        />
      </label>
      {fout && <p className="rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-800">{fout}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={bekijk}
          disabled={bezig || tekst.trim().length < 2 || gekozen.size === 0}
          className="flex items-center gap-1.5 rounded-xl bg-primary-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-800 disabled:opacity-60"
        >
          <Eye className="h-4 w-4" /> {bezig && !voorbeeld ? "Even geduld…" : "Bekijk de mail"}
        </button>
        <button type="button" onClick={() => zetOpen(false)} className="text-sm font-medium text-inkt-600 hover:underline">
          Annuleren
        </button>
      </div>

      {voorbeeld && huidig && (
        <div role="dialog" aria-modal="true" aria-label="Voorbeeld van de mail" className="fixed inset-0 z-50 grid place-items-center bg-inkt-900/60 p-3 sm:p-6">
          <div className="grid max-h-full w-full max-w-3xl grid-rows-[auto_auto_1fr_auto] overflow-hidden rounded-2xl bg-white shadow-opgetild">
            <div className="flex items-center justify-between gap-3 border-b border-zand-200 px-5 py-3">
              <h3 className="font-display text-xl font-bold uppercase">Zo ziet de mail eruit</h3>
              <button type="button" onClick={() => zetVoorbeeld(null)} aria-label="Sluiten" className="rounded-lg p-1.5 text-inkt-600 hover:bg-zand-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid gap-2 border-b border-zand-200 px-5 py-3 text-sm">
              {voorbeeld.mails.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {voorbeeld.mails.map((m, i) => (
                    <button
                      key={m.adres}
                      type="button"
                      onClick={() => zetTab(i)}
                      className={`rounded-lg px-3 py-1.5 text-sm font-medium ${i === tab ? "bg-inkt-900 text-white" : "bg-zand-100 text-inkt-800 hover:bg-zand-200"}`}
                    >
                      {m.rol === "speler" ? `${voornaam} zelf` : m.naam}
                    </button>
                  ))}
                </div>
              )}
              <p>
                <span className="text-inkt-600">Aan:</span> {huidig.rol === "speler" ? `${voornaam} zelf` : huidig.naam} <span className="break-all text-inkt-600">({huidig.adres})</span>
              </p>
              <p>
                <span className="text-inkt-600">Onderwerp:</span> {huidig.onderwerp}
              </p>
              <p className="text-inkt-600">Van: KWS Linkhout (info@kwslinkhout.be). Elke ontvanger krijgt een eigen mail met een eigen knop om te antwoorden.</p>
            </div>
            <iframe title="Voorbeeld van de mail" srcDoc={huidig.html} sandbox="" className="h-[55vh] w-full bg-[#f4f1ec]" />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zand-200 px-5 py-3">
              <span className="text-xs text-inkt-600">
                {voorbeeld.mails.length === 1 ? "1 mail" : `${voorbeeld.mails.length} mails`}; vandaag kan de club er nog {voorbeeld.over} versturen.
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => zetVoorbeeld(null)} className="text-sm font-medium text-inkt-600 hover:underline">
                  Nog aanpassen
                </button>
                <button
                  type="button"
                  onClick={verstuur}
                  disabled={bezig || voorbeeld.over < voorbeeld.mails.length}
                  className="flex items-center gap-1.5 rounded-xl bg-primary-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-800 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" /> {bezig ? "Versturen…" : voorbeeld.mails.length === 1 ? "Verstuur" : `Verstuur naar ${voorbeeld.mails.length}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
