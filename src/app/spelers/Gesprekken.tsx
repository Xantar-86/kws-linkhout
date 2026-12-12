import Link from "next/link";
import { siteFoto } from "@/lib/jeugd/gegevens";
import type { GesprekVraag } from "@/lib/jeugd/gesprekken";
import { Portret, datumKort } from "./Onderdelen";
import { AfspraakLabel } from "@/components/jeugd/Afspraak";
import { momentLang } from "@/lib/jeugd/afspraak-tekst";

/** Eén gevraagd gesprek: wie, waarom, en of het al gehouden is. */
export function GesprekKaart({ g }: { g: GesprekVraag }) {
  const naam = `${g.speler.voornaam} ${g.speler.achternaam}`;
  return (
    <li className={`grid gap-3 rounded-xl border p-4 ${g.besproken ? "border-zand-200 bg-zand-50" : "border-amber-400 bg-white"}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={`/spelers/speler/${g.speler.id}`} className="flex items-center gap-3 hover:text-primary-700">
          <Portret foto={siteFoto(g.speler)} naam={naam} grootte={40} />
          <span className="grid leading-tight">
            <span className="font-semibold">{naam}</span>
            <span className="text-xs text-inkt-600">
              {g.ploeg} · {g.ronde.naam}
            </span>
          </span>
        </Link>
        <span className="flex flex-wrap gap-1">
          {g.trainer && <span className="rounded-md bg-inkt-900 px-2 py-0.5 text-xs font-medium text-white">trainer wil</span>}
          {g.iedereen && <span className="rounded-md bg-zand-100 px-2 py-0.5 text-xs font-medium text-inkt-700">met iedereen</span>}
          {g.ouders && <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">ouders willen</span>}
        </span>
      </div>
      {g.waarover ? (
        <p className="whitespace-pre-wrap border-l-4 border-amber-400 pl-3 text-[15px] leading-relaxed text-inkt-900">{g.waarover}</p>
      ) : (
        g.ouders && <p className="text-sm text-inkt-600">De ouders gaven niet op waarover.</p>
      )}
      {!g.besproken && <Afspraakregel g={g} />}
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {g.besproken ? (
          <span className="text-emerald-800">Besproken op {datumKort(g.besproken)}.</span>
        ) : (
          <span className="text-inkt-700">Nog niet besproken.</span>
        )}
        <Link href={`/spelers/evaluaties/${g.ronde.id}/speler/${g.speler.id}#gesprek`} className="font-medium text-primary-700 hover:underline">
          {g.besproken || g.afspraak ? "Evaluatie openen" : "Momenten voorstellen"}
        </Link>
      </div>
    </li>
  );
}

/** Wat er afgesproken is voor een gesprek dat nog moet gebeuren. */
function Afspraakregel({ g }: { g: GesprekVraag }) {
  const a = g.afspraak;
  if (!a) return <p className="text-sm text-inkt-600">Nog geen moment voorgesteld aan de ouders.</p>;
  const m = a.gekozen !== null && a.gekozen >= 0 ? a.momenten[a.gekozen] : null;
  return (
    <div className="grid gap-1 text-sm">
      <span className="flex flex-wrap items-center gap-2">
        <AfspraakLabel a={a} />
        {m && (
          <a href={`/spelers/agenda/${a.id}`} className="text-xs font-medium text-primary-700 hover:underline">
            In mijn agenda
          </a>
        )}
      </span>
      {m ? (
        <span className="text-inkt-800">
          {momentLang(m.op).replace(/^./, (c) => c.toUpperCase())} · {m.waar}
          {a.gekozen_door && <span className="text-inkt-600"> · gekozen door {a.gekozen_door}</span>}
        </span>
      ) : a.gekozen === -1 ? (
        a.antwoord && <span className="whitespace-pre-wrap text-inkt-800">“{a.antwoord}”</span>
      ) : (
        <span className="text-inkt-600">
          {a.momenten.length} {a.momenten.length === 1 ? "moment" : "momenten"} voorgesteld, de ouders kozen nog niet.
        </span>
      )}
    </div>
  );
}

/** Het blok met open en gehouden gesprekken, voor coördinator en trainer. */
export function GesprekkenSectie({ lijst, uitleg }: { lijst: GesprekVraag[]; uitleg: string }) {
  const open = lijst.filter((g) => !g.besproken);
  const gehad = lijst.filter((g) => g.besproken);
  return (
    <section id="gesprekken" className="grid scroll-mt-6 gap-4">
      <div className="grid gap-1">
        <h2 className="font-display text-2xl font-bold uppercase">Gesprekken gevraagd</h2>
        <p className="max-w-3xl text-sm text-inkt-700">{uitleg}</p>
      </div>
      {open.length ? (
        <ul className="grid gap-3 lg:grid-cols-2">
          {open.map((g) => (
            <GesprekKaart key={`${g.ronde.id}|${g.speler.id}`} g={g} />
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-zand-200 bg-white p-4 text-sm text-inkt-700">Er staan geen gesprekken open.</p>
      )}
      {gehad.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-sm font-medium text-primary-700">Gehad ({gehad.length})</summary>
          <ul className="mt-3 grid gap-3 lg:grid-cols-2">
            {gehad.map((g) => (
              <GesprekKaart key={`${g.ronde.id}|${g.speler.id}`} g={g} />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
