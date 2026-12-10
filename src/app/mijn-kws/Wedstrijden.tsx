"use client";

import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import type { SeizoenWedstrijd } from "@/lib/rbfa";
import { haalWedstrijden, type PloegWedstrijden, type WedstrijdBron } from "@/lib/mijn-kws/wedstrijd-keuze";

/**
 * Wedstrijden, uitslagen en klassement van de ploeg(en) van een speler. De
 * bond laat enkel browsers toe, dus dit blok haalt alles zelf op.
 */

function useWedstrijden(bron: WedstrijdBron, metKlassement: boolean): PloegWedstrijden[] | null {
  const [lijst, zet] = useState<PloegWedstrijden[] | null>(null);
  const sleutel = JSON.stringify(bron);
  useEffect(() => {
    let weg = false;
    haalWedstrijden(JSON.parse(sleutel) as WedstrijdBron, metKlassement)
      .then((l) => !weg && zet(l))
      .catch(() => !weg && zet([]));
    return () => {
      weg = true;
    };
  }, [sleutel, metKlassement]);
  return lijst;
}

/** Hetzelfde kader als Blok in Onderdelen, dat geen clientcomponent is. */
function Kader({ children }: { children: React.ReactNode }) {
  return (
    <section className="grid min-w-0 grid-cols-1 content-start gap-4 rounded-2xl border border-zand-200 bg-white p-5 shadow-zacht">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-bold uppercase tracking-wide">Wedstrijden</h2>
        <span className="text-xs text-inkt-600">volgens de voetbalbond</span>
      </div>
      {children}
    </section>
  );
}

const TZ = "Europe/Brussels";
const dagTekst = (iso: string) => new Date(iso).toLocaleDateString("nl-BE", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
const uur = (iso: string) => new Date(iso).toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const tegen = (w: SeizoenWedstrijd) => (w.eigenThuis ? w.uitNaam : w.thuisNaam);

function routeLink(w: SeizoenWedstrijd): string | null {
  if (!w.veld) return null;
  const adres = [w.veld.straat, w.veld.gemeente].filter(Boolean).join(", ") || w.veld.naam;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adres)}`;
}

const RESULTAAT: Record<"W" | "G" | "V", { tekst: string; kleur: string }> = {
  W: { tekst: "W", kleur: "bg-emerald-600 text-white" },
  G: { tekst: "G", kleur: "bg-zand-300 text-inkt-900" },
  V: { tekst: "V", kleur: "bg-primary-700 text-white" },
};

/** De eerstvolgende wedstrijd, voor op de spelerskaart. Toont niets zolang er niets is. */
export function VolgendeWedstrijd({ bron, children }: { bron: WedstrijdBron; children?: React.ReactNode }) {
  const lijst = useWedstrijden(bron, false);
  const kandidaten = (lijst ?? []).flatMap((p) => p.komend.slice(0, 1).map((w) => ({ w, ploeg: p.ploeg })));
  const eerste = kandidaten.sort((a, b) => a.w.start.localeCompare(b.w.start))[0];
  const meerPloegen = (lijst?.length ?? 0) > 1;
  let inhoud: React.ReactNode;
  if (bron.ploegen.length === 0) inhoud = <span className="text-white/60">Geen competitiewedstrijden bij de bond.</span>;
  else if (lijst === null) inhoud = <span className="text-white/60">Even ophalen bij de voetbalbond…</span>;
  else if (!eerste) inhoud = <span className="text-white/60">Nog geen wedstrijd gepland.</span>;
  else
    inhoud = (
      <span>
        <span className="font-semibold capitalize text-white">
          {dagTekst(eerste.w.start)} {uur(eerste.w.start)}
        </span>{" "}
        · {eerste.w.eigenThuis ? "thuis" : "op verplaatsing"} tegen {tegen(eerste.w)}
        {meerPloegen && <span className="text-white/60"> ({eerste.ploeg})</span>}
      </span>
    );
  return (
    <div className="relative grid gap-1 rounded-2xl bg-white/[0.06] px-3.5 py-2.5 text-sm text-white/85 ring-1 ring-white/10">
      <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-primary-300">
        {children}
        Volgende wedstrijd
      </span>
      {inhoud}
    </div>
  );
}

export function WedstrijdenBlok({ bron }: { bron: WedstrijdBron }) {
  const lijst = useWedstrijden(bron, true);
  if (bron.ploegen.length === 0) return null;
  if (lijst === null)
    return (
      <Kader>
        <p className="text-sm text-inkt-600">Wedstrijden ophalen bij de voetbalbond…</p>
      </Kader>
    );
  if (lijst.length === 0)
    return (
      <Kader>
        <p className="text-sm text-inkt-600">De voetbalbond geeft op dit moment geen wedstrijden door.</p>
      </Kader>
    );
  const meer = lijst.length > 1;
  return (
    <Kader>
      <div className="grid gap-6">
        {lijst.map((p) => (
          <div key={p.slug} className="grid gap-4">
            {meer && <h3 className="font-display text-base font-bold uppercase text-primary-700">{p.ploeg}</h3>}

            <div className="grid gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-inkt-600">Komende wedstrijden</h4>
              {p.komend.length === 0 ? (
                <p className="text-sm text-inkt-600">Er staan nog geen wedstrijden gepland.</p>
              ) : (
                <ul className="grid gap-2">
                  {p.komend.map((w) => {
                    const route = routeLink(w);
                    return (
                      <li key={w.id} className="grid gap-1 rounded-xl border border-zand-200 p-3 text-sm">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <span className="font-semibold capitalize">
                            {dagTekst(w.start)} · {uur(w.start)}
                          </span>
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${w.eigenThuis ? "bg-primary-50 text-primary-800" : "bg-zand-100 text-inkt-700"}`}>
                            {w.toestand === "uitgesteld" ? "uitgesteld" : w.eigenThuis ? "thuis" : "uit"}
                          </span>
                        </div>
                        <span>tegen {tegen(w)}</span>
                        {w.beker && <span className="text-xs text-inkt-600">{w.reeks}</span>}
                        {w.veld && (
                          <span className="flex flex-wrap items-center gap-x-2 text-xs text-inkt-600">
                            <MapPin className="h-3.5 w-3.5" />
                            {w.veld.naam}
                            {w.veld.gemeente && <>, {w.veld.gemeente}</>}
                            {route && !w.eigenThuis && (
                              <a href={route} target="_blank" rel="noopener" className="font-semibold text-primary-700 underline">
                                route
                              </a>
                            )}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {p.gespeeld.length > 0 && (
              <div className="grid gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-inkt-600">Laatste uitslagen</h4>
                <ul className="grid grid-cols-1 divide-y divide-zand-100 text-sm">
                  {p.gespeeld.map((w) => (
                    <li key={w.id} className="flex items-center gap-3 py-2">
                      <span className="w-16 shrink-0 tabular-nums text-inkt-600">{dagTekst(w.start)}</span>
                      <span className="min-w-0 flex-1 truncate">
                        {w.eigenThuis ? "thuis" : "uit"} tegen {tegen(w)}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {w.thuisScore} - {w.uitScore}
                      </span>
                      {w.resultaat && (
                        <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-md text-xs font-bold ${RESULTAAT[w.resultaat].kleur}`}>
                          {RESULTAAT[w.resultaat].tekst}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {p.klassement && (
              <div className="grid gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-inkt-600">
                  Klassement · {p.klassement.wij.plaats}e van {p.klassement.aantal}
                </h4>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-inkt-600">
                      <th className="w-8 py-1 font-medium">#</th>
                      <th className="py-1 font-medium">Ploeg</th>
                      <th className="w-10 py-1 text-right font-medium">M</th>
                      <th className="w-10 py-1 text-right font-medium">Ptn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.klassement.venster.map((r) => (
                      <tr key={r.teamId} className={r.wij ? "bg-primary-50 font-semibold text-primary-900" : ""}>
                        <td className="py-1.5 pl-1 tabular-nums">{r.plaats}</td>
                        <td className="max-w-0 truncate py-1.5">{r.naam}</td>
                        <td className="py-1.5 text-right tabular-nums">{r.gespeeld}</td>
                        <td className="py-1.5 pr-1 text-right tabular-nums">{r.punten}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <a href={p.klassement.link} target="_blank" rel="noopener" className="w-fit text-xs font-semibold text-primary-700 underline">
                  Volledig klassement
                </a>
              </div>
            )}
          </div>
        ))}
      </div>
    </Kader>
  );
}
