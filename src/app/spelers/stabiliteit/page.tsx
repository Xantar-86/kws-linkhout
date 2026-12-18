import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarDays, Dumbbell, ExternalLink, Flame, Pencil, Smartphone, Trophy, Users } from "lucide-react";
import { vereisGebruiker, type Gebruiker } from "@/lib/jeugd/toegang";
import { siteFoto, zichtbarePloegen } from "@/lib/jeugd/gegevens";
import { schemaVolledig } from "@/lib/stabiliteit/schema";
import { dagenTot, historiekSpeler, klassementPloeg, overzichtPloeg, type Dag } from "@/lib/stabiliteit/voortgang";
import { BONUS_VOLLEDIG, badgeDef } from "@/lib/stabiliteit/beloning";
import { Medaille } from "@/components/stabiliteit/Beloning";
import { Figuur } from "@/components/stabiliteit/Figuur";
import { KopieerAlles } from "@/components/jeugd/Formulieren";
import { Portret } from "../Onderdelen";
import { BlokFormulier, IcoonActie, OefeningFormulier, PincodeFormulier } from "./Bewerken";
import {
  blokAanpassen,
  blokToevoegen,
  blokVerwijderen,
  oefeningAanpassen,
  oefeningToevoegen,
  oefeningVerwijderen,
  pincodeZetten,
  spelerAfmelden,
  verbergWissel,
} from "../stabiliteit-acties";

export const metadata = { title: "Stabiliteitstraining" };

/**
 * De stabiliteitstraining vanuit het dossier: per ploeg de voortgang van de
 * spelers, het schema (clubschema met eigen extra's) en de aanmelding. Een
 * trainer ziet en past enkel zijn eigen ploegen aan.
 */

type Zoek = { ploeg?: string; tab?: string; dag?: string; speler?: string; club?: string };

const DAG = ["zo", "ma", "di", "wo", "do", "vr", "za"];
const dagKort = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return `${DAG[d.getUTCDay()]} ${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
};
const dagLang = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-BE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

function wanneer(iso: string | null, nu: string): string {
  if (!iso) return "nog nooit";
  if (iso === nu) return "vandaag";
  const dagen = Math.round((new Date(`${nu}T12:00:00Z`).getTime() - new Date(`${iso}T12:00:00Z`).getTime()) / 864e5);
  if (dagen === 1) return "gisteren";
  if (dagen < 7) return `${dagen} dagen geleden`;
  return dagKort(iso);
}

/** Kleur van een dag volgens hoeveel er gedaan is. */
function vak(d: Dag): string {
  if (!d.gedaan) return "bg-zand-200";
  const p = d.totaal ? d.gedaan / d.totaal : 1;
  if (p >= 1) return "bg-emerald-500";
  if (p >= 0.5) return "bg-emerald-300";
  return "bg-amber-300";
}

function magAanpassen(g: Gebruiker, ploegId: string): boolean {
  return g.beheerder || (g.rol === "trainer" && g.ploegen.includes(ploegId));
}

function Tegel({ icoon, getal, label, nadruk }: { icoon: React.ReactNode; getal: string; label: string; nadruk?: boolean }) {
  return (
    <div className={`flex items-center gap-3 rounded-2xl border bg-white p-4 shadow-zacht ${nadruk ? "border-emerald-300" : "border-zand-200"}`}>
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${nadruk ? "bg-emerald-50 text-emerald-700" : "bg-zand-100 text-inkt-700"}`}>{icoon}</span>
      <span className="grid leading-tight">
        <span className="font-display text-2xl font-bold tabular-nums">{getal}</span>
        <span className="text-xs text-inkt-700">{label}</span>
      </span>
    </div>
  );
}

export default async function Stabiliteit({ searchParams }: { searchParams: Promise<Zoek> }) {
  const ik = await vereisGebruiker();
  const zoek = await searchParams;
  const ploegen = await zichtbarePloegen(ik);
  if (!ploegen.length) {
    return (
      <div className="grid gap-2">
        <h1 className="font-display text-3xl font-bold uppercase">Stabiliteitstraining</h1>
        <p className="text-inkt-700">Er zijn nog geen ploegen aan je account gekoppeld.</p>
      </div>
    );
  }
  // Eigen ploegen eerst; bestuur en beheerder zien alle ploegen.
  const eigen = ploegen.filter((p) => ik.ploegen.includes(p.id));
  const ploeg = ploegen.find((p) => p.id === zoek.ploeg) ?? eigen[0] ?? ploegen[0];
  const tab = zoek.tab === "oefeningen" || zoek.tab === "spelers" || zoek.tab === "klassement" ? zoek.tab : "voortgang";
  const aanpassen = magAanpassen(ik, ploeg.id);
  const club = ik.beheerder && zoek.club === "1";
  const url = (extra: Partial<Zoek>) => {
    const p = new URLSearchParams();
    const alles = { ploeg: ploeg.id, tab, ...extra };
    for (const [k, v] of Object.entries(alles)) if (v) p.set(k, String(v));
    if (alles.tab === "voortgang") p.delete("tab");
    return `/spelers/stabiliteit?${p}`;
  };

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <Link href="/spelers/trainer" className="text-sm text-inkt-600 hover:text-inkt-900">
            ← Trainer
          </Link>
          <h1 className="font-display text-3xl font-bold uppercase">Stabiliteitstraining</h1>
          <p className="text-sm text-inkt-700">Thuisoefeningen voor de spelers. Het clubschema geldt voor elke ploeg; je kan er voor je eigen ploeg oefeningen aan toevoegen of uit verbergen.</p>
        </div>
        <Link
          href={`/spelers/stabiliteit/voorbeeld?ploeg=${ploeg.id}`}
          className="inline-flex items-center gap-2 rounded-xl bg-inkt-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-inkt-800"
        >
          <Smartphone className="h-4 w-4" /> Bekijk als speler
        </Link>
      </div>

      {ploegen.length > 1 && (
        <nav className="flex flex-wrap gap-2" aria-label="Ploeg">
          {ploegen.map((p) => (
            <Link
              key={p.id}
              href={url({ ploeg: p.id, dag: undefined, speler: undefined })}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold ${p.id === ploeg.id ? "bg-primary-700 text-white" : "border border-zand-300 bg-white text-inkt-800 hover:border-inkt-600"}`}
            >
              {p.kort}
            </Link>
          ))}
        </nav>
      )}

      <nav className="flex gap-1 rounded-2xl border border-zand-200 bg-white p-1 shadow-zacht sm:w-fit" aria-label="Onderdeel">
        {(
          [
            ["voortgang", "Voortgang", <CalendarDays key="v" className="h-4 w-4" />],
            ["klassement", "Klassement", <Trophy key="k" className="h-4 w-4" />],
            ["oefeningen", "Oefeningen", <Dumbbell key="o" className="h-4 w-4" />],
            ["spelers", "Spelers", <Users key="s" className="h-4 w-4" />],
          ] as const
        ).map(([k, label, icoon]) => (
          <Link
            key={k}
            href={url({ tab: k, dag: undefined, speler: undefined, club: undefined })}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold sm:flex-none ${tab === k ? "bg-inkt-900 text-white" : "text-inkt-700 hover:bg-zand-100"}`}
          >
            {icoon}
            {label}
          </Link>
        ))}
      </nav>

      {tab === "voortgang" && <Voortgang ploegId={ploeg.id} ploegKort={ploeg.kort} zoek={zoek} url={url} />}
      {tab === "oefeningen" && <Oefeningen ploegId={ploeg.id} ploegKort={ploeg.kort} aanpassen={aanpassen} club={club} beheerder={ik.beheerder} url={url} />}
      {tab === "spelers" && <Spelers ploegId={ploeg.id} aanpassen={aanpassen} />}
      {tab === "klassement" && <Klassement ploegId={ploeg.id} />}
    </div>
  );
}

async function Voortgang({ ploegId, ploegKort, zoek, url }: { ploegId: string; ploegKort: string; zoek: Zoek; url: (e: Partial<Zoek>) => string }) {
  const o = await overzichtPloeg(ploegId, zoek.dag);
  const vandaag = o.datum === o.vandaag;
  const vorige = dagenTot(o.datum, 2)[0];
  const volgende = new Date(new Date(`${o.datum}T12:00:00Z`).getTime() + 864e5).toISOString().slice(0, 10);
  const getraind = o.spelers.filter((s) => s.dag.gedaan > 0);
  const volledig = o.spelers.filter((s) => s.dag.totaal > 0 && s.dag.gedaan >= s.dag.totaal);
  const weekActief = o.spelers.filter((s) => s.week.some((d) => d.gedaan > 0));
  const rijen = [...o.spelers].sort((a, b) => b.dag.gedaan - a.dag.gedaan || b.actief30 - a.actief30 || a.voornaam.localeCompare(b.voornaam, "nl"));
  const detail = zoek.speler ? o.spelers.find((s) => s.id === zoek.speler) : null;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={url({ dag: vorige, speler: zoek.speler })} aria-label="Vorige dag" className="grid h-10 w-10 place-items-center rounded-xl border border-zand-300 bg-white hover:border-inkt-600">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-44 text-center">
            <div className="font-display text-lg font-bold uppercase leading-tight first-letter:uppercase">{vandaag ? "Vandaag" : dagLang(o.datum)}</div>
            {vandaag && <div className="text-xs text-inkt-600 first-letter:uppercase">{dagLang(o.datum)}</div>}
          </div>
          {vandaag ? (
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-zand-200 text-zand-300">
              <ArrowRight className="h-4 w-4" />
            </span>
          ) : (
            <Link href={url({ dag: volgende === o.vandaag ? undefined : volgende, speler: zoek.speler })} aria-label="Volgende dag" className="grid h-10 w-10 place-items-center rounded-xl border border-zand-300 bg-white hover:border-inkt-600">
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
        <p className="text-sm text-inkt-700">
          {o.totaal} vinkjes per dag in het schema van {ploegKort}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tegel icoon={<Dumbbell className="h-5 w-5" />} getal={`${getraind.length}/${o.spelers.length}`} label={vandaag ? "spelers trainden vandaag" : "spelers trainden die dag"} />
        <Tegel icoon={<Trophy className="h-5 w-5" />} getal={String(volledig.length)} label="deden alles" nadruk={volledig.length > 0} />
        <Tegel icoon={<Flame className="h-5 w-5" />} getal={`${weekActief.length}/${o.spelers.length}`} label="actief in de laatste 7 dagen" />
        <Tegel
          icoon={<CalendarDays className="h-5 w-5" />}
          getal={o.spelers.length ? (o.spelers.reduce((n, s) => n + s.actief30, 0) / o.spelers.length).toLocaleString("nl-BE", { maximumFractionDigits: 1 }) : "0"}
          label="trainingsdagen per speler (30 dagen)"
        />
      </div>

      {detail && <SpelerDetail id={detail.id} naam={`${detail.voornaam} ${detail.achternaam}`} ploegId={ploegId} sluit={url({ dag: zoek.dag, speler: undefined })} />}

      <section className="overflow-hidden rounded-2xl border border-zand-200 bg-white shadow-zacht">
        <div className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1.4fr)_auto_minmax(0,1fr)] items-center gap-4 border-b border-zand-200 px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-inkt-600 md:grid">
          <span>Speler</span>
          <span>{vandaag ? "Vandaag" : dagKort(o.datum)}</span>
          <span className="w-[13.5rem]">Laatste 7 dagen</span>
          <span className="text-right">Laatst getraind</span>
        </div>
        <ul className="divide-y divide-zand-200">
          {rijen.map((s) => {
            const p = s.dag.totaal ? Math.min(1, s.dag.gedaan / s.dag.totaal) : 0;
            return (
              <li key={s.id}>
                <Link
                  href={url({ dag: zoek.dag, speler: s.id })}
                  scroll={false}
                  className={`grid items-center gap-x-4 gap-y-2 px-5 py-3 hover:bg-zand-50 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.4fr)_auto_minmax(0,1fr)] ${zoek.speler === s.id ? "bg-zand-50" : ""}`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Portret foto={siteFoto({ id: s.id, voornaam: s.voornaam, achternaam: s.achternaam })} naam={`${s.voornaam} ${s.achternaam}`} grootte={38} />
                    <span className="grid min-w-0">
                      <span className="truncate font-semibold">
                        {s.voornaam} {s.achternaam}
                      </span>
                      {!s.akkoord && <span className="text-xs text-inkt-600">{s.aangemeld ? "nog geen akkoord gegeven" : "nog niet aangemeld"}</span>}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-zand-200">
                      <span className={`block h-full rounded-full ${p >= 1 ? "bg-emerald-500" : "bg-primary-600"}`} style={{ width: `${p * 100}%` }} />
                    </span>
                    <span className="w-14 text-right text-sm tabular-nums text-inkt-700">
                      {s.dag.gedaan}/{s.dag.totaal || o.totaal}
                    </span>
                  </span>
                  <span className="flex gap-1">
                    {s.week.map((d) => (
                      <span
                        key={d.datum}
                        title={`${dagKort(d.datum)}: ${d.gedaan ? `${d.gedaan} van ${d.totaal}` : "niets"}`}
                        className={`grid h-7 w-7 place-items-center rounded-md text-[10px] font-semibold ${vak(d)} ${d.gedaan && d.totaal && d.gedaan >= d.totaal ? "text-white" : "text-inkt-700/70"}`}
                      >
                        {DAG[new Date(`${d.datum}T12:00:00Z`).getUTCDay()][0]}
                      </span>
                    ))}
                  </span>
                  <span className="text-sm text-inkt-700 md:text-right">
                    {wanneer(s.laatste, o.vandaag)}
                    {s.volledig30 > 0 && <span className="text-inkt-600"> · {s.volledig30}× alles</span>}
                  </span>
                </Link>
              </li>
            );
          })}
          {!rijen.length && <li className="px-5 py-6 text-center text-sm text-inkt-600">Geen spelers in deze ploeg.</li>}
        </ul>
      </section>
      <p className="text-xs text-inkt-600">Klik op een speler voor zijn historiek. Groen is alles gedaan, lichtgroen minstens de helft, geel een deel.</p>
    </div>
  );
}

async function SpelerDetail({ id, naam, ploegId, sluit }: { id: string; naam: string; ploegId: string; sluit: string }) {
  const h = await historiekSpeler(id, ploegId);
  const per = new Map(h.dagen.map((d) => [d.datum, d]));
  // Acht weken, van maandag tot zondag.
  const nu = new Date(`${h.vandaag}T12:00:00Z`);
  const totZondag = (7 - nu.getUTCDay()) % 7;
  const laatsteDag = new Date(nu.getTime() + totZondag * 864e5).toISOString().slice(0, 10);
  const raster = dagenTot(laatsteDag, 56);
  const vinkjes = new Set(h.vinkjes.map((v) => `${v.oefening_id}:${v.ronde}`));
  return (
    <section className="grid gap-5 rounded-2xl border border-inkt-900/15 bg-white p-5 shadow-zacht">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold uppercase">{naam}</h2>
          <p className="text-sm text-inkt-700">
            {h.dagen.length ? `${h.dagen.length} ${h.dagen.length === 1 ? "trainingsdag" : "trainingsdagen"}, laatst ${dagLang(h.dagen[0].datum)}` : "Nog niet getraind"}
          </p>
        </div>
        <Link href={sluit} scroll={false} className="rounded-lg border border-zand-300 px-3 py-1.5 text-sm hover:border-inkt-600">
          Sluiten
        </Link>
      </div>
      <div className="grid gap-5 lg:grid-cols-[auto_1fr]">
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-inkt-600">Laatste 8 weken</h3>
          <div className="grid grid-flow-col grid-rows-7 gap-1">
            {raster.map((d) => {
              const x = per.get(d) ?? { datum: d, gedaan: 0, totaal: 0 };
              const toekomst = d > h.vandaag;
              return <span key={d} title={`${dagKort(d)}: ${x.gedaan ? `${x.gedaan} van ${x.totaal}` : "niets"}`} className={`h-5 w-5 rounded ${toekomst ? "bg-transparent" : vak(x)} ${d === h.vandaag ? "ring-2 ring-inkt-900" : ""}`} />;
            })}
          </div>
        </div>
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-inkt-600">Vandaag</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {h.schema.map((b) => (
              <div key={b.id} className="rounded-xl border border-zand-200 p-3">
                <div className="text-sm font-semibold">{b.titel}</div>
                <ul className="mt-1.5 grid gap-1">
                  {b.oefeningen.map((oef) => (
                    <li key={oef.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate text-inkt-800">{oef.naam}</span>
                      <span className="flex shrink-0 gap-1">
                        {[...Array(b.rondes)].map((_, i) => (
                          <span key={i} className={`h-3.5 w-3.5 rounded-full ${vinkjes.has(`${oef.id}:${i + 1}`) ? "bg-emerald-500" : "bg-zand-200"}`} />
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

async function Oefeningen({
  ploegId,
  ploegKort,
  aanpassen,
  club,
  beheerder,
  url,
}: {
  ploegId: string;
  ploegKort: string;
  aanpassen: boolean;
  club: boolean;
  beheerder: boolean;
  url: (e: Partial<Zoek>) => string;
}) {
  // In de modus clubschema ziet de beheerder enkel het clubschema.
  const blokken = await schemaVolledig(club ? null : ploegId);
  const voor = club ? "club" : ploegId;
  const kanBlok = (b: { ploeg_id: string | null }) => (b.ploeg_id === null ? club : aanpassen && !club);
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zand-200 bg-white p-4 shadow-zacht">
        <p className="max-w-2xl text-sm text-inkt-700">
          {club ? (
            <>
              <strong>Clubschema bewerken.</strong> Wijzigingen gelden voor elke ploeg die het onderdeel niet verborg.
            </>
          ) : aanpassen ? (
            <>
              Onderdelen met <span className="rounded bg-zand-100 px-1.5 py-0.5 text-xs font-semibold">Club</span> komen uit het clubschema: verberg ze als {ploegKort} ze niet doet. Wat je zelf toevoegt, zien enkel de spelers van {ploegKort}.
            </>
          ) : (
            <>Dit is het schema van {ploegKort}. Enkel de trainers van de ploeg passen het aan.</>
          )}
        </p>
        {beheerder && (
          <Link href={url({ tab: "oefeningen", club: club ? undefined : "1" })} className="inline-flex items-center gap-1.5 rounded-xl border border-zand-300 px-3 py-2 text-sm font-semibold hover:border-inkt-600">
            <Pencil className="h-4 w-4" /> {club ? `Terug naar ${ploegKort}` : "Clubschema bewerken"}
          </Link>
        )}
      </div>

      {blokken.map((b) => {
        const eigenBlok = b.ploeg_id !== null;
        return (
          <section key={b.id} className={`overflow-hidden rounded-2xl border bg-white shadow-zacht ${b.verborgen ? "border-dashed border-zand-300 opacity-60" : "border-zand-200"}`}>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zand-200 px-5 py-4">
              <div className="grid gap-0.5">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-lg font-bold uppercase tracking-wide">{b.titel}</h2>
                  <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${eigenBlok ? "bg-primary-50 text-primary-800" : "bg-zand-100 text-inkt-700"}`}>{eigenBlok ? `Eigen ${ploegKort}` : "Club"}</span>
                  {b.verborgen && <span className="text-xs font-semibold text-inkt-600">Verborgen voor {ploegKort}</span>}
                </div>
                <p className="text-sm text-inkt-700">
                  {b.rondes > 1 ? `${b.rondes} rondes` : "1 ronde"}
                  {b.notitie ? ` · ${b.notitie}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-1">
                {kanBlok(b) && (
                  <>
                    <BlokFormulier actie={blokAanpassen} voor={voor} waarden={b} knopTekst="Bewaren" label={<Pencil className="h-4 w-4" />} licht />
                    <IcoonActie actie={blokVerwijderen} id={b.id} soort="weg" vraag="Blok verwijderen?" />
                  </>
                )}
                {!club && !eigenBlok && aanpassen && <IcoonActie actie={verbergWissel} id={`${ploegId}|${b.id}`} soort={b.verborgen ? "toon" : "verberg"} />}
              </div>
            </div>
            {!b.verborgen && (
              <ul className="divide-y divide-zand-200">
                {b.oefeningen.map((oef) => {
                  const eigenOef = oef.ploeg_id !== null;
                  const kan = eigenOef ? aanpassen && !club : club;
                  return (
                    <li key={oef.id} className={`grid gap-3 px-5 py-3 ${oef.verborgen ? "opacity-50" : ""}`}>
                      <div className="flex items-center gap-4">
                        <span className="grid h-14 w-20 shrink-0 place-items-center rounded-xl bg-zand-100 text-inkt-900">{oef.figuur && <Figuur k={oef.figuur} className="w-16" accent="#dc2626" />}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`font-semibold ${oef.verborgen ? "line-through" : ""}`}>{oef.naam}</span>
                            <span className="rounded-full bg-zand-100 px-2 py-0.5 text-xs text-inkt-700">{oef.dosering || "geen hoeveelheid"}</span>
                            {eigenOef && !eigenBlok && <span className="rounded bg-primary-50 px-1.5 py-0.5 text-[11px] font-semibold text-primary-800">Eigen {ploegKort}</span>}
                          </div>
                          {oef.beschrijving && <p className="mt-0.5 line-clamp-2 text-sm text-inkt-700">{oef.beschrijving}</p>}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {!club && !eigenOef && aanpassen && <IcoonActie actie={verbergWissel} id={`${ploegId}|${oef.id}`} soort={oef.verborgen ? "toon" : "verberg"} />}
                          {kan && <IcoonActie actie={oefeningVerwijderen} id={oef.id} soort="weg" vraag="Verwijderen?" />}
                        </div>
                      </div>
                      {kan && <OefeningFormulier actie={oefeningAanpassen} voor={voor} waarden={oef} knopTekst="Bewaren" label={<><Pencil className="h-3.5 w-3.5" /> Aanpassen</>} licht />}
                    </li>
                  );
                })}
                {(club || aanpassen) && (
                  <li className="px-5 py-3">
                    <OefeningFormulier
                      actie={oefeningToevoegen}
                      voor={voor}
                      blok={b.id}
                      knopTekst="Toevoegen"
                      label={<>+ Oefening toevoegen{!club && !eigenBlok ? ` voor ${ploegKort}` : ""}</>}
                    />
                  </li>
                )}
              </ul>
            )}
          </section>
        );
      })}

      {(club || aanpassen) && (
        <div className="rounded-2xl border border-dashed border-zand-300 p-5">
          <BlokFormulier actie={blokToevoegen} voor={voor} knopTekst="Blok toevoegen" label={<>+ {club ? "Blok toevoegen aan het clubschema" : `Eigen blok toevoegen voor ${ploegKort}`}</>} />
        </div>
      )}
    </div>
  );
}

async function Spelers({ ploegId, aanpassen }: { ploegId: string; aanpassen: boolean }) {
  const o = await overzichtPloeg(ploegId);
  const link = "https://www.kwslinkhout.be/stabiliteitstraining";
  const bericht = `💪 *Stabiliteitstraining KWS Linkhout*\n\nThuis je core en stabiliteit trainen met de oefeningen van de club, met timer en tekeningen.\n\n👉 ${link}\n\n🔑 Aanmelden met je voornaam en je pincode: dat is je verjaardag (15 juli = 1507).\n📱 Ouders met Mijn KWS kunnen ook daar op Stabiliteitstraining tikken.\n\nVeel succes! 🔴⚪`;
  return (
    <div className="grid gap-5">
      <section className="grid gap-3 rounded-2xl border border-zand-200 bg-white p-5 shadow-zacht">
        <h2 className="font-display text-lg font-bold uppercase">Zo melden je spelers zich aan</h2>
        <ol className="grid gap-1.5 text-sm text-inkt-800">
          <li>
            1. Ze gaan naar{" "}
            <a href="/stabiliteitstraining" target="_blank" className="inline-flex items-center gap-1 font-semibold text-primary-700 underline">
              kwslinkhout.be/stabiliteitstraining <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </li>
          <li>2. Ze typen hun voornaam en hun pincode: hun verjaardag als DDMM (15 juli = 1507), tenzij je hieronder een andere zet.</li>
          <li>3. Of ouders tikken in Mijn KWS op Stabiliteitstraining, dan hoeven ze niets te typen.</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <KopieerAlles tekst={bericht} label="Bericht voor WhatsApp kopiëren" />
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-zand-200 bg-white shadow-zacht">
        <ul className="divide-y divide-zand-200">
          {o.spelers.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <span className="flex min-w-0 items-center gap-3">
                <Portret foto={siteFoto({ id: s.id, voornaam: s.voornaam, achternaam: s.achternaam })} naam={`${s.voornaam} ${s.achternaam}`} grootte={36} />
                <span className="grid">
                  <span className="font-semibold">
                    {s.voornaam} {s.achternaam}
                  </span>
                  <span className="text-xs text-inkt-600">
                    {s.eigenPin ? "eigen pincode" : s.verjaardag ? "pincode = verjaardag" : "geen geboortedatum: zet een pincode"}
                  </span>
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.akkoord ? "bg-emerald-50 text-emerald-800" : "bg-zand-100 text-inkt-700"}`}>
                  {s.akkoord ? "akkoord" : s.aangemeld ? "nog geen akkoord" : "nog niet aangemeld"}
                </span>
                {aanpassen && (
                  <>
                    <PincodeFormulier actie={pincodeZetten} speler={s.id} eigen={s.eigenPin} />
                    {s.aangemeld && <IcoonActie actie={spelerAfmelden} id={s.id} soort="afmelden" vraag="Overal afmelden?" />}
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

async function Klassement({ ploegId }: { ploegId: string }) {
  const rijen = (await klassementPloeg(ploegId, { trainer: true })).sort(
    (a, b) => Number(a.verborgen) - Number(b.verborgen) || b.week - a.week || b.reeks - a.reeks || a.naam.localeCompare(b.naam),
  );
  return (
    <div className="grid gap-4">
      <p className="text-sm text-inkt-700">
        Wat de spelers zelf in hun app zien. Punten: 1 per vinkje, {BONUS_VOLLEDIG} extra voor een volledige training. Een dag telt mee voor de reeks en de badges vanaf
        de helft van de training. Spelers die niet meedoen, zien hun ploegmaats niet staan.
      </p>
      <section className="overflow-hidden rounded-2xl border border-zand-200 bg-white shadow-zacht">
        {rijen.length ? (
          <table className="w-full text-sm">
            <thead className="bg-zand-50 text-left text-xs uppercase tracking-wider text-inkt-600">
              <tr>
                <th className="px-4 py-3">Speler</th>
                <th className="px-2 py-3 text-right">Week</th>
                <th className="hidden px-2 py-3 text-right sm:table-cell">Maand</th>
                <th className="px-2 py-3 text-right">Reeks</th>
                <th className="px-4 py-3">Badges</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zand-100">
              {rijen.map((r) => (
                <tr key={r.id} className={r.verborgen ? "text-inkt-500" : ""}>
                  <td className="px-4 py-3">
                    <span className="font-semibold">{r.naam}</span>
                    {r.verborgen && <span className="ml-2 rounded-full bg-zand-100 px-2 py-0.5 text-[11px] font-semibold">doet niet mee</span>}
                  </td>
                  <td className="px-2 py-3 text-right font-bold tabular-nums">{r.week}</td>
                  <td className="hidden px-2 py-3 text-right tabular-nums sm:table-cell">{r.maand}</td>
                  <td className="px-2 py-3 text-right tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Flame className={`h-3.5 w-3.5 ${r.reeks ? "text-orange-500" : "text-inkt-300"}`} />
                      {r.reeks}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2">
                      <span className="w-5 text-right font-semibold tabular-nums">{r.badges}</span>
                      <span className="flex -space-x-1.5">
                        {r.laatste.map((b) => (
                          <span key={b} title={badgeDef(b).naam}>
                            <Medaille id={b} behaald grootte={22} />
                          </span>
                        ))}
                      </span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="p-6 text-center text-inkt-700">Nog niemand van deze ploeg is gestart.</p>
        )}
      </section>
    </div>
  );
}
