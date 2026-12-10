import type { ReactNode } from "react";
import { LIJNEN, TAAK_SCHAAL, type Antwoorden, type Instellingen, type Profiel } from "@/lib/jeugd/vragen";
import { Veld, positieNamen } from "./Veld";
import { ANTWOORD, OPVOLGING, VRAAG, Verslag } from "./Verslag";

/**
 * De evaluatie van de trainer en die van de speler zelf naast elkaar, per
 * onderwerp op een rij: posities naast posities, taken in een tabel, sterke
 * punten naast "waar ben ik goed in". Op een smal scherm onder elkaar.
 */

type Kant = { a: Antwoorden; profiel: Profiel };

/** Wat hier per rij getoond wordt; de rest komt onderaan via Verslag. */
const TRAINER_HIER = ["pos", "taken", "p1", "p3", "wp", "opvolging"];
const SPELER_HIER = ["pos", "taken", "s13", "s14"];

const KLEUR: Record<number, string> = {
  1: "bg-primary-50 text-primary-800",
  2: "bg-amber-50 text-amber-800",
  3: "bg-emerald-50 text-emerald-800",
};

function Label({ waarde }: { waarde?: number }) {
  if (!waarde) return <span className="text-xs text-inkt-400">-</span>;
  return (
    <span className={`inline-block rounded px-1.5 py-0.5 text-xs font-medium ${KLEUR[waarde]}`}>{TAAK_SCHAAL.find((s) => s.waarde === waarde)?.label}</span>
  );
}

function Leeg() {
  return <p className="text-sm text-inkt-400">Niets ingevuld.</p>;
}

function Tekst({ t }: { t?: string }) {
  return t ? <p className={`${ANTWOORD} text-sm`}>{t}</p> : <Leeg />;
}

/** Dezelfde kleuren als in de grafieken: blauw is de trainer, oranje de speler. */
const KANT = {
  trainer: { naam: "Trainer", chip: "bg-[#2a78d6] text-white", vak: "border-t-[#2a78d6] bg-[#2a78d6]/[0.03]" },
  speler: { naam: "Speler zelf", chip: "bg-[#eb6834] text-white", vak: "border-t-[#eb6834] bg-[#eb6834]/[0.03]" },
} as const;

export function Chip({ kant }: { kant: keyof typeof KANT }) {
  return <span className={`inline-block w-fit rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${KANT[kant].chip}`}>{KANT[kant].naam}</span>;
}

function Vak({ kant, children }: { kant: keyof typeof KANT; children: ReactNode }) {
  return (
    <div className={`grid content-start gap-2 rounded-lg border border-t-4 border-zand-200 p-3 ${KANT[kant].vak}`}>
      <Chip kant={kant} />
      {children}
    </div>
  );
}

/** Een rij met een titel en twee vakken: links de trainer (blauw), rechts de speler (oranje). */
function Rij({ titel, trainer, speler }: { titel: string; trainer: ReactNode; speler: ReactNode }) {
  return (
    <section className="grid gap-2 border-t border-zand-200 pt-3">
      <h5 className="text-xs font-semibold uppercase tracking-wide text-inkt-600">{titel}</h5>
      <div className="grid gap-3 @lg:grid-cols-2">
        <Vak kant="trainer">{trainer}</Vak>
        <Vak kant="speler">{speler}</Vak>
      </div>
    </section>
  );
}

function Posities({ a, u }: { a?: Antwoorden; u?: number }) {
  if (!a?.posities?.length) return <Leeg />;
  return (
    <div className="grid grid-cols-[auto_1fr] items-center gap-3">
      <Veld gekozen={a.posities} klein u={u} />
      <span className={`${ANTWOORD} text-sm`}>{positieNamen(a.posities, u)}</span>
    </div>
  );
}

function takenLijst(a?: Antwoorden) {
  const L = a?.taken?.lijn ? LIJNEN[a.taken.lijn] : undefined;
  if (!L || !a?.taken || !Object.keys(a.taken.scores).length) return null;
  return {
    lijn: a.taken.lijn,
    naam: L.naam.toLowerCase(),
    rijen: [...L.balbezit.map((t, i) => ({ t, k: `b${i}` })), ...L.balverlies.map((t, i) => ({ t, k: `v${i}` }))],
    scores: a.taken.scores,
  };
}

function TakenApart({ a }: { a?: Antwoorden }) {
  const l = takenLijst(a);
  if (!l) return <Leeg />;
  return (
    <div className="grid gap-1 text-sm">
      <span className={VRAAG}>Als {l.naam}</span>
      <ul className="grid gap-1">
        {l.rijen
          .filter((x) => l.scores[x.k])
          .map((x) => (
            <li key={x.k} className="flex items-center justify-between gap-3">
              <span>{x.t}</span>
              <Label waarde={l.scores[x.k]} />
            </li>
          ))}
      </ul>
    </div>
  );
}

/** Zelfde positie: een tabel met de trainer en de speler als kolommen, verschillen vallen meteen op. */
function Taken({ trainer, speler }: { trainer?: Antwoorden; speler?: Antwoorden }) {
  const t = takenLijst(trainer);
  const s = takenLijst(speler);
  if (!t && !s) return null;
  if (t && s && t.lijn !== s.lijn) {
    return <Rij titel="Taken op de hoofdpositie" trainer={<TakenApart a={trainer} />} speler={<TakenApart a={speler} />} />;
  }
  const l = (t ?? s)!;
  return (
    <section className="grid gap-2 border-t border-zand-200 pt-3">
      <h5 className="text-xs font-semibold uppercase tracking-wide text-inkt-600">Taken als {l.naam}</h5>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase text-inkt-500">
            <th className="pb-1 font-semibold">Taak</th>
            <th className="w-28 pb-1 text-center">
              <Chip kant="trainer" />
            </th>
            <th className="w-28 pb-1 text-center">
              <Chip kant="speler" />
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zand-100">
          {l.rijen
            .filter((x) => t?.scores[x.k] || s?.scores[x.k])
            .map((x) => {
              const tw = t?.scores[x.k];
              const sw = s?.scores[x.k];
              return (
                <tr key={x.k} className={tw && sw && tw !== sw ? "bg-zand-50" : undefined}>
                  <td className="py-1 pr-2">{x.t}</td>
                  <td className="py-1 text-center">
                    <Label waarde={tw} />
                  </td>
                  <td className="py-1 text-center">
                    <Label waarde={sw} />
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>
      {t && s && <p className="text-xs text-inkt-600">Een grijze rij: trainer en speler zien het anders.</p>}
    </section>
  );
}

function Werkpunten({ a }: { a: Antwoorden }) {
  if (!a.werkpunten?.length) return null;
  return (
    <div className="grid gap-1 text-sm">
      <span className={VRAAG}>Werkpunten voor het volgende halfjaar</span>
      <ol className="grid gap-1 font-medium">
        {a.werkpunten.map((w, i) => (
          <li key={i} className="flex gap-2">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-inkt-900 text-[11px] font-bold text-white">{i + 1}</span>
            {w}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function NaastElkaar({
  trainer,
  speler,
  inst,
  trainerNaam,
}: {
  trainer?: Kant;
  speler?: Kant;
  inst?: Instellingen;
  trainerNaam?: string | null;
}) {
  const ta = trainer?.a;
  const sa = speler?.a;
  return (
    <div className="@container grid gap-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-inkt-700">
        <span className="inline-flex items-center gap-2">
          <Chip kant="trainer" /> {trainerNaam ?? "trainer"}
        </span>
        <span className="inline-flex items-center gap-2">
          <Chip kant="speler" /> de speler over zichzelf
        </span>
      </div>
      {!trainer && <p className="text-sm text-inkt-600">De trainer vulde deze evaluatie nog niet in.</p>}
      {!speler && <p className="text-sm text-inkt-600">De speler vulde deze evaluatie nog niet in.</p>}

      {ta?.opvolging && ta.opvolging.length > 0 && (
        <section className="grid gap-2 border-t border-zand-200 pt-3">
          <h5 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-inkt-600">
            Werkpunten van de vorige keer <Chip kant="trainer" />
          </h5>
          <ul className="grid gap-2">
            {ta.opvolging.map((o, i) => (
              <li key={i} className="grid gap-0.5 text-sm">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{o.tekst}</span>
                  {o.status && <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${OPVOLGING[o.status].kleur}`}>{OPVOLGING[o.status].tekst}</span>}
                </span>
                {o.feedback && <span className="whitespace-pre-line text-inkt-700">{o.feedback}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {Boolean(ta?.posities?.length || sa?.posities?.length) && <Rij titel="Posities" trainer={<Posities a={ta} u={trainer?.profiel.u} />} speler={<Posities a={sa} u={speler?.profiel.u} />} />}
      <Taken trainer={ta} speler={sa} />
      {Boolean(ta?.teksten?.p1 || sa?.teksten?.s13) && (
        <Rij
          titel="Sterk in"
          trainer={
            <>
              <span className={VRAAG}>Sterke punten</span>
              <Tekst t={ta?.teksten?.p1} />
            </>
          }
          speler={
            <>
              <span className={VRAAG}>Waar ben ik goed in, waar ben ik trots op?</span>
              <Tekst t={sa?.teksten?.s13} />
            </>
          }
        />
      )}
      {Boolean(ta?.teksten?.p3 || ta?.werkpunten?.length || sa?.teksten?.s14) && (
        <Rij
          titel="Groeien"
          trainer={
            <div className="grid gap-2">
              <span className={VRAAG}>Groeipotentieel en advies</span>
              <Tekst t={ta?.teksten?.p3} />
              {ta && <Werkpunten a={ta} />}
            </div>
          }
          speler={
            <>
              <span className={VRAAG}>Waar wil ik beter in worden?</span>
              <Tekst t={sa?.teksten?.s14} />
            </>
          }
        />
      )}
      <Rij
        titel="Verder"
        trainer={trainer ? <Verslag rol="trainer" profiel={trainer.profiel} inst={inst} a={trainer.a} zonderScores zonder={TRAINER_HIER} /> : <Leeg />}
        speler={speler ? <Verslag rol="speler" profiel={speler.profiel} inst={inst} a={speler.a} zonderScores zonder={SPELER_HIER} /> : <Leeg />}
      />
    </div>
  );
}
