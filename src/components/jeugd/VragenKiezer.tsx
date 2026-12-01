"use client";

import { useActionState, useState } from "react";
import { OUDERS, SCORES, SPELER_EXTRA, TRAINER_EXTRA, type EigenVraag, type Groep, type Rubriek, type Vraag } from "@/lib/jeugd/vragen";

type Staat = { fout?: string; ok?: string } | null;

type Tab = "samen" | "trainer" | "speler" | "ouders";
const TABS: { id: Tab; naam: string; uitleg: string }[] = [
  {
    id: "samen",
    naam: "Trainer en speler",
    uitleg:
      "Dezelfde scores voor trainer en speler: de trainer leest de vakterm, de speler dezelfde vraag in ik-taal. Zo staat elke vraag in de grafiek trainer naast speler. Keepers (vanaf U8) krijgen keeperstechniek en keepersspel in plaats van techniek en tactiek.",
  },
  { id: "trainer", naam: "Enkel trainer", uitleg: "Posities, sterke punten, advies en de werkpunten voor het volgende halfjaar." },
  { id: "speler", naam: "Enkel speler", uitleg: "Posities, doelen en open vragen in de eigen woorden van de speler. Tot U12 met gezichtjes, vanaf U13 met scores." },
  { id: "ouders", naam: "Ouders", uitleg: "Geen voetbaltechniek: hoe hun kind zich voelt en wat ze thuis merken." },
];

const EIGEN_ROL: { id: EigenVraag["rol"]; naam: string }[] = [
  { id: "beide", naam: "Trainer en speler" },
  { id: "trainer", naam: "Enkel trainer" },
  { id: "speler", naam: "Enkel speler" },
  { id: "ouders", naam: "Ouders" },
];

/** Welke knop ingedrukt werd, in een verborgen veld (React geeft de knop zelf niet mee). */
function zetVeld(knop: HTMLButtonElement, naam: string, waarde: string) {
  const veld = knop.form?.elements.namedItem(naam);
  if (veld instanceof HTMLInputElement) veld.value = waarde;
}

function leeftijd(v: Vraag): string | null {
  if (v.vanaf) return `vanaf U${v.vanaf}`;
  const g = v.groepen;
  if (g.length === 3) return null;
  if (g.length === 1 && g[0] === "jong") return "U6 tot U9";
  if (g.length === 1 && g[0] === "oud") return "vanaf U13";
  if (g.includes("midden") && g.includes("oud")) return "vanaf U10";
  return null;
}

function soortLabel(v: Vraag): string {
  switch (v.soort) {
    case "score":
      return "score";
    case "tekst":
      return "open vraag";
    case "posities":
      return "veld";
    case "taken":
      return "taken per positie";
    default:
      return "3 werkpunten";
  }
}

function Lijst({ rubrieken, groepen, samen }: { rubrieken: Rubriek[]; groepen: Groep[]; samen?: boolean }) {
  return (
    <>
      {rubrieken
        .map((r) => ({ ...r, vragen: r.vragen.filter((v) => v.groepen.some((g) => groepen.includes(g))) }))
        .filter((r) => r.vragen.length)
        .map((r) => (
          <section key={r.id} className="grid gap-2 rounded-xl border border-zand-200 bg-white p-4 shadow-zacht">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-lg font-bold uppercase tracking-wide">{r.titel}</h3>
              {r.voor === "keeper" && <span className="rounded bg-inkt-900 px-1.5 py-0.5 text-[11px] font-semibold text-white">enkel keepers</span>}
              {r.voor === "veld" && <span className="rounded bg-zand-100 px-1.5 py-0.5 text-[11px] text-inkt-700">veldspelers</span>}
            </div>
            <ul className="grid divide-y divide-zand-100">
              {r.vragen.map((v) => (
                <li key={v.id} className="grid gap-0.5 py-1.5">
                  <span className="text-inkt-900">{v.tekst}</span>
                  {samen && v.soort === "score" && v.ik && <span className="text-sm text-inkt-600">Speler: “{v.ik}”</span>}
                  <span className="flex flex-wrap gap-1 text-[11px] text-inkt-600">
                    <span className="rounded bg-zand-100 px-1.5">{soortLabel(v)}</span>
                    {leeftijd(v) && <span className="rounded bg-zand-100 px-1.5">{leeftijd(v)}</span>}
                    {"voor" in v && v.voor === "veld" && <span className="rounded bg-zand-100 px-1.5">niet voor keepers</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </>
  );
}

export function VragenKiezer({
  rondeId,
  groepen,
  start,
  actie,
}: {
  rondeId: string;
  groepen: Groep[];
  start: { eigen: EigenVraag[] };
  actie: (vorige: Staat, form: FormData) => Promise<Staat>;
}) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  const [tab, setTab] = useState<Tab>("samen");
  const [eigen, setEigen] = useState<EigenVraag[]>(start.eigen);
  const [nieuweRol, setNieuweRol] = useState<EigenVraag["rol"]>("beide");
  const [nieuweTekst, setNieuweTekst] = useState("");
  const [nieuweIk, setNieuweIk] = useState("");
  const [nieuweSoort, setNieuweSoort] = useState<"score" | "tekst">("score");
  const uitleg = TABS.find((t) => t.id === tab)!.uitleg;

  return (
    <form action={verstuur} className="grid gap-5">
      <input type="hidden" name="id" value={rondeId} />
      <input type="hidden" name="instellingen" value={JSON.stringify({ eigen })} />
      <input type="hidden" name="verder" defaultValue="0" />

      <div role="tablist" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === t.id ? "bg-inkt-900 text-white" : "border border-zand-300 bg-white text-inkt-800"}`}
          >
            {t.naam}
          </button>
        ))}
      </div>
      <p className="max-w-3xl text-sm text-inkt-700">{uitleg}</p>

      {tab === "samen" && <Lijst rubrieken={SCORES} groepen={groepen} samen />}
      {tab === "trainer" && <Lijst rubrieken={TRAINER_EXTRA} groepen={groepen} />}
      {tab === "speler" && <Lijst rubrieken={SPELER_EXTRA} groepen={groepen} />}
      {tab === "ouders" && <Lijst rubrieken={OUDERS} groepen={groepen} />}

      <section className="grid gap-3 rounded-xl border-2 border-dashed border-zand-300 bg-white p-4">
        <div className="grid gap-1">
          <h3 className="font-display text-lg font-bold uppercase tracking-wide">Eigen vragen</h3>
          <p className="text-sm text-inkt-700">
            Bovenop de standaardvragen. Een score voor trainer en speler komt mee in de grafiek; geef de speler dan gerust een eigen
            formulering in ik-taal.
          </p>
        </div>
        {eigen.length === 0 && <p className="text-sm text-inkt-600">Nog geen eigen vragen.</p>}
        <ul className="grid gap-2">
          {eigen.map((e, i) => (
            <li key={i} className="grid gap-2 rounded-lg bg-zand-50 px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-inkt-900 px-1.5 py-0.5 text-[11px] font-semibold text-white">{EIGEN_ROL.find((x) => x.id === e.rol)?.naam}</span>
                <span className="rounded bg-zand-100 px-1.5 text-[11px] text-inkt-600">{e.soort === "score" ? "score" : "open vraag"}</span>
                <button type="button" onClick={() => setEigen((l) => l.filter((_, j) => j !== i))} className="ml-auto text-sm text-primary-700">
                  Weg
                </button>
              </div>
              <input
                value={e.tekst}
                maxLength={200}
                aria-label="Vraag"
                onChange={(x) => setEigen((l) => l.map((y, j) => (j === i ? { ...y, tekst: x.target.value } : y)))}
                className="min-w-0 rounded-md border border-zand-300 bg-white px-2 py-1.5 text-sm"
              />
              {e.rol === "beide" && (
                <input
                  value={e.ik ?? ""}
                  maxLength={200}
                  aria-label="Voor de speler"
                  placeholder="Voor de speler, in ik-taal (niet verplicht)"
                  onChange={(x) => setEigen((l) => l.map((y, j) => (j === i ? { ...y, ik: x.target.value } : y)))}
                  className="min-w-0 rounded-md border border-zand-300 bg-white px-2 py-1.5 text-sm"
                />
              )}
            </li>
          ))}
        </ul>
        <div className="grid gap-2 rounded-lg border border-zand-200 p-3">
          <div className="flex flex-wrap gap-2">
            <select value={nieuweRol} onChange={(e) => setNieuweRol(e.target.value as EigenVraag["rol"])} aria-label="Voor wie" className="rounded-lg border border-zand-300 bg-white px-2 py-2 text-sm">
              {EIGEN_ROL.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.naam}
                </option>
              ))}
            </select>
            <select value={nieuweSoort} onChange={(e) => setNieuweSoort(e.target.value as "score" | "tekst")} aria-label="Soort" className="rounded-lg border border-zand-300 bg-white px-2 py-2 text-sm">
              <option value="score">Score</option>
              <option value="tekst">Open vraag</option>
            </select>
          </div>
          <input
            value={nieuweTekst}
            maxLength={200}
            onChange={(e) => setNieuweTekst(e.target.value)}
            placeholder={nieuweRol === "ouders" ? "Bv. Mijn kind eet goed voor een wedstrijd" : nieuweRol === "speler" ? "Bv. Ik kom graag naar de wedstrijden" : "Bv. Neemt de leiding in de groep"}
            className="rounded-lg border border-zand-300 bg-white px-3 py-2 text-sm"
          />
          {nieuweRol === "beide" && (
            <input
              value={nieuweIk}
              maxLength={200}
              onChange={(e) => setNieuweIk(e.target.value)}
              placeholder="Voor de speler, bv. Ik neem de leiding in de groep"
              className="rounded-lg border border-zand-300 bg-white px-3 py-2 text-sm"
            />
          )}
          <div>
            <button
              type="button"
              disabled={!nieuweTekst.trim() || eigen.length >= 20}
              onClick={() => {
                setEigen((l) => [
                  ...l,
                  { id: "", rol: nieuweRol, soort: nieuweSoort, tekst: nieuweTekst.trim(), ...(nieuweRol === "beide" && nieuweIk.trim() ? { ik: nieuweIk.trim() } : {}) },
                ]);
                setNieuweTekst("");
                setNieuweIk("");
              }}
              className="rounded-lg bg-inkt-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Toevoegen
            </button>
          </div>
        </div>
      </section>

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-2 border-t border-zand-200 bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        {staat?.fout && <p className="w-full rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-800">{staat.fout}</p>}
        {staat?.ok && <p className="text-sm text-emerald-800">{staat.ok}</p>}
        <span className="mr-auto text-sm text-inkt-600">{eigen.length === 1 ? "1 eigen vraag" : `${eigen.length} eigen vragen`}</span>
        <button onClick={(e) => zetVeld(e.currentTarget, "verder", "0")} disabled={bezig} className="rounded-lg border border-zand-300 bg-white px-4 py-2.5 text-sm font-medium">
          Bewaren
        </button>
        <button onClick={(e) => zetVeld(e.currentTarget, "verder", "1")} disabled={bezig} className="rounded-lg bg-primary-700 px-4 py-2.5 text-sm font-semibold text-white">
          {bezig ? "Even geduld..." : "Bewaren en overzicht bekijken"}
        </button>
      </div>
    </form>
  );
}
