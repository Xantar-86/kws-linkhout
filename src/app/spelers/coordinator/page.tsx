import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { vereisGebruiker } from "@/lib/jeugd/toegang";
import { aandachtVoorSpelers, aanwezigheid, periodes, siteFoto, zichtbarePloegen, type Speler } from "@/lib/jeugd/gegevens";
import { evaluatiesVanRonde, gesprekVoor, isOpen, rondes, status, type Evaluatie, type Ronde, type Status } from "@/lib/jeugd/evaluatie";
import { leestVertrouwelijk, opmerkingen, type Opmerking } from "@/lib/jeugd/vertrouwelijk";
import { Afhandelen, Beantwoorden } from "@/components/jeugd/Formulieren";
import { vertrouwelijkAfhandelen, vertrouwelijkBeantwoorden } from "../evaluatie-acties";
import { antwoordenVoor, functieVan, ontvangers, type Antwoord, type Ontvanger } from "@/lib/jeugd/antwoord";
import { Kaart, Portret, Procent, datumKort, tijdstip } from "../Onderdelen";
import { GesprekkenSectie } from "../Gesprekken";
import { gevraagdeGesprekken, laatsteRondes } from "@/lib/jeugd/gesprekken";

/**
 * De pagina van de jeugdcoördinator (en het bestuur): de vertrouwelijke
 * opmerkingen van ouders, en per ploeg een overzicht van elke speler met
 * aanwezigheid, de laatste evaluatie, gesprek en verslag.
 */

const STATUS: Record<Status, { kleur: string; tekst: string }> = {
  leeg: { kleur: "bg-zand-100 text-inkt-600", tekst: "nog niet" },
  bezig: { kleur: "bg-amber-100 text-amber-900", tekst: "bezig" },
  ingediend: { kleur: "bg-emerald-100 text-emerald-900", tekst: "ingevuld" },
};

function Drie({ v }: { v: Partial<Record<Evaluatie["rol"], Evaluatie>> }) {
  return (
    <span className="flex gap-1">
      {(
        [
          ["trainer", "T"],
          ["speler", "S"],
          ["ouders", "O"],
        ] as const
      ).map(([rol, letter]) => {
        const st = status(v[rol]);
        return (
          <span
            key={rol}
            title={`${rol}: ${STATUS[st].tekst}`}
            className={`grid h-6 w-6 place-items-center rounded-md text-[11px] font-bold ${STATUS[st].kleur}`}
          >
            {letter}
          </span>
        );
      })}
    </span>
  );
}

function Gesprek({ r, spelerId, ouders }: { r: Ronde; spelerId: string; ouders?: Evaluatie }) {
  const modus = gesprekVoor(r, spelerId);
  if (modus === "iedereen") return <span className="text-inkt-600">met iedereen</span>;
  if (modus === "verplicht") return <span className="rounded-md bg-inkt-900 px-2 py-0.5 text-xs font-medium text-white">trainer wil</span>;
  const g = ouders?.ingediend ? ouders.antwoorden?.gesprek : undefined;
  if (g?.wil)
    return (
      <span title={g.waarover ?? undefined} className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
        ouders willen
      </span>
    );
  if (g) return <span className="text-inkt-600">niet nodig</span>;
  if (ouders?.ingediend) return <span className="text-inkt-500">niet aangeduid</span>;
  return <span className="text-inkt-500">nog geen antwoord</span>;
}

function Tegel({ getal, label, nadruk, href }: { getal: number | string; label: string; nadruk?: boolean; href?: string }) {
  const inhoud = (
    <>
      <span className={`font-display text-3xl font-bold tabular-nums ${nadruk ? "text-primary-700" : "text-inkt-900"}`}>{getal}</span>
      <span className="text-sm text-inkt-700">{label}</span>
    </>
  );
  const klasse = `grid gap-0.5 rounded-xl border bg-white p-4 shadow-zacht ${nadruk ? "border-primary-600" : "border-zand-200"}`;
  return href ? (
    <a href={href} className={`${klasse} hover:border-inkt-600`}>
      {inhoud}
    </a>
  ) : (
    <div className={klasse}>{inhoud}</div>
  );
}

function OpmerkingKaart({
  o,
  naam,
  foto,
  ploeg,
  ronde,
  naar,
  antwoorden,
  ik,
}: {
  o: Opmerking;
  naam: string;
  foto: { klein: string } | null;
  ploeg: string;
  ronde: string;
  naar: Ontvanger[];
  antwoorden: Antwoord[];
  ik: { naam: string; functie: string };
}) {
  // Per verzending één regel, ook als ze naar twee adressen ging.
  const verzonden = new Map<string, { door: string | null; op: string; naar: string[] }>();
  for (const a of antwoorden) {
    const k = `${a.door}|${a.aangemaakt.slice(0, 16)}`;
    const x = verzonden.get(k) ?? { door: a.door, op: a.aangemaakt, naar: [] };
    x.naar.push(a.adres);
    verzonden.set(k, x);
  }
  return (
    <li className={`grid content-start gap-3 rounded-xl border p-4 ${o.afgehandeld ? "border-zand-200 bg-zand-50" : "border-primary-600 bg-white"}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={`/spelers/speler/${o.speler_id}`} className="flex items-center gap-3 hover:text-primary-700">
          <Portret foto={foto} naam={naam} grootte={40} />
          <span className="grid leading-tight">
            <span className="font-semibold">{naam}</span>
            <span className="text-xs text-inkt-600">
              {ploeg} · {ronde}
            </span>
          </span>
        </Link>
        <span className="text-xs text-inkt-600">
          {o.ingevuld_door ? `${o.ingevuld_door}, ` : ""}
          {tijdstip(o.ingediend)}
        </span>
      </div>
      <p className="whitespace-pre-wrap border-l-4 border-primary-600 pl-3 text-[15px] leading-relaxed text-inkt-900">{o.tekst}</p>
      {verzonden.size > 0 && (
        <ul className="grid gap-1">
          {[...verzonden.values()].map((v) => (
            <li key={v.op} className="flex flex-wrap items-center gap-x-2 text-sm text-emerald-900">
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-semibold">Beantwoord</span>
              <span>
                {v.door ? `door ${v.door} ` : ""}op {datumKort(v.op)} naar <span className="break-all">{v.naar.join(", ")}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <Beantwoorden actie={vertrouwelijkBeantwoorden} id={o.id} ontvangers={naar} naam={ik.naam} functie={ik.functie} eerder={verzonden.size > 0} />
      <div className="flex flex-wrap items-center gap-3">
        {o.afgehandeld && (
          <span className="text-sm text-inkt-700">
            Afgehandeld{o.afgehandeld_door ? ` door ${o.afgehandeld_door}` : ""} op {datumKort(o.afgehandeld)}.
          </span>
        )}
        <Afhandelen actie={vertrouwelijkAfhandelen} id={o.id} af={Boolean(o.afgehandeld)} />
      </div>
    </li>
  );
}

export default async function Coordinator() {
  const ik = await vereisGebruiker();
  if (!leestVertrouwelijk(ik)) redirect("/spelers");

  const ploegen = await zichtbarePloegen(ik);
  const ploegIds = ploegen.map((p) => p.id);
  const [{ data: spelersData }, alleRondes, lijst] = await Promise.all([
    ploegIds.length
      ? db().from("jeugd_spelers").select("id, voornaam, achternaam, ploegen, geboortedatum, extra").eq("actief", true).overlaps("ploegen", ploegIds).order("voornaam").order("achternaam").range(0, 4999)
      : Promise.resolve({ data: [] }),
    rondes(),
    opmerkingen(ik),
  ]);
  const spelers = (spelersData ?? []) as Pick<Speler, "id" | "voornaam" | "achternaam" | "ploegen" | "geboortedatum" | "extra">[];
  const ids = spelers.map((s) => s.id);
  const [seizoen] = periodes();

  // De laatste verstuurde evaluatie per ploeg.
  const verstuurd = alleRondes
    .filter((r) => r.status === "verstuurd")
    .sort((a, b) => (b.verstuurd ?? b.aangemaakt).localeCompare(a.verstuurd ?? a.aangemaakt));
  const laatste = new Map<string, Ronde>();
  for (const p of ploegIds) {
    const r = verstuurd.find((x) => x.ploegen.includes(p));
    if (r) laatste.set(p, r);
  }
  const rondeIds = [...new Set([...laatste.values()].map((r) => r.id))];

  const [aanw, aandacht, evalLijsten] = await Promise.all([
    aanwezigheid(seizoen.van, seizoen.tot, ids),
    aandachtVoorSpelers(ids),
    Promise.all(rondeIds.map((id) => evaluatiesVanRonde(id))),
  ]);
  const perRonde = new Map<string, Map<string, Partial<Record<Evaluatie["rol"], Evaluatie>>>>();
  rondeIds.forEach((id, i) => {
    const m = new Map<string, Partial<Record<Evaluatie["rol"], Evaluatie>>>();
    for (const e of evalLijsten[i]) m.set(e.speler_id, { ...m.get(e.speler_id), [e.rol]: e });
    perRonde.set(id, m);
  });

  // Namen voor de opmerkingen (ook van spelers die niet meer actief zijn).
  const namen = new Map(spelers.map((s) => [s.id, s]));
  const ontbreekt = [...new Set(lijst.map((o) => o.speler_id).filter((id) => !namen.has(id)))];
  if (ontbreekt.length) {
    const { data } = await db().from("jeugd_spelers").select("id, voornaam, achternaam, ploegen, geboortedatum, extra").in("id", ontbreekt);
    for (const s of (data ?? []) as typeof spelers) namen.set(s.id, s);
  }
  const kort = new Map(ploegen.map((p) => [p.id, p.kort]));
  const rondeNaam = new Map(alleRondes.map((r) => [r.id, r.naam]));
  const open = lijst.filter((o) => !o.afgehandeld);
  const klaar = lijst.filter((o) => o.afgehandeld);
  const openPerSpeler = new Set(open.map((o) => o.speler_id));
  const lopend = verstuurd.filter((r) => isOpen(r) && r.ploegen.some((p) => ploegIds.includes(p))).length;
  const gevraagd = await gevraagdeGesprekken(await laatsteRondes(ploegen));
  const [antwoorden, ...naarLijsten] = await Promise.all([antwoordenVoor(lijst.map((o) => o.id)), ...lijst.map((o) => ontvangers(o))]);
  const naarPer = new Map(lijst.map((o, i) => [o.id, naarLijsten[i]]));
  const ondertekening = { naam: ik.naam, functie: functieVan(ik) };
  const gesprekken = gevraagd.length;
  const gesprekOpen = gevraagd.filter((g) => !g.besproken);

  const opmerkingKaart = (o: Opmerking) => {
    const s = namen.get(o.speler_id);
    const naam = s ? `${s.voornaam} ${s.achternaam}` : "Onbekende speler";
    return (
      <OpmerkingKaart
        key={o.id}
        o={o}
        naam={naam}
        foto={s ? siteFoto(s) : null}
        ploeg={(o.ploeg_id && kort.get(o.ploeg_id)) || "?"}
        ronde={rondeNaam.get(o.ronde_id) ?? "evaluatie"}
        naar={naarPer.get(o.id) ?? []}
        antwoorden={antwoorden.get(o.id) ?? []}
        ik={ondertekening}
      />
    );
  };

  return (
    <div className="grid gap-8">
      <div className="grid gap-1">
        <h1 className="font-display text-3xl font-bold uppercase">Coördinator</h1>
        <p className="text-sm text-inkt-700">
          {ik.rol === "bestuur" ? "Alle ploegen" : ploegen.map((p) => p.kort).join(", ") || "Nog geen ploegen"}. Aanwezigheid volgens Spond,{" "}
          {seizoen.naam.toLowerCase()}.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tegel getal={open.length} label={open.length === 1 ? "open opmerking" : "open opmerkingen"} nadruk={open.length > 0} href="#opmerkingen" />
        <Tegel getal={gesprekken} label={`${gesprekken === 1 ? "gesprek gevraagd" : "gesprekken gevraagd"}${gesprekOpen.length < gesprekken ? `, ${gesprekOpen.length} nog te houden` : ""}`} href="#gesprekken" />
        <Tegel getal={lopend} label={lopend === 1 ? "evaluatie loopt" : "evaluaties lopen"} />
        <Tegel getal={spelers.length} label="spelers" href="#spelers" />
      </div>

      <section id="opmerkingen" className="grid scroll-mt-6 gap-4">
        <div className="grid gap-1">
          <h2 className="font-display text-2xl font-bold uppercase">Vertrouwelijke opmerkingen</h2>
          <p className="max-w-3xl text-sm text-inkt-700">
            Wat ouders invullen bij &quot;Vraag of opmerking enkel voor de jeugdcoördinator&quot;. De trainer ziet dit niet. Antwoord de ouders
            per mail vanuit KWS Linkhout, of volg het anders op en duid het daarna aan als afgehandeld. Past een ouder de tekst nog aan, dan staat de opmerking weer open.
          </p>
        </div>
        {open.length ? (
          <ul className="grid gap-3 lg:grid-cols-2">{open.map(opmerkingKaart)}</ul>
        ) : (
          <p className="rounded-xl border border-zand-200 bg-white p-4 text-sm text-inkt-700">Er staan geen opmerkingen open.</p>
        )}
        {klaar.length > 0 && (
          <details className="group">
            <summary className="cursor-pointer text-sm font-medium text-primary-700">Afgehandeld ({klaar.length})</summary>
            <ul className="mt-3 grid gap-3 lg:grid-cols-2">{klaar.map(opmerkingKaart)}</ul>
          </details>
        )}
      </section>

      <GesprekkenSectie
        lijst={gevraagd}
        uitleg='Uit de laatste evaluatie van elke ploeg: spelers waarvoor de trainer een gesprek wil, of waarvan de ouders om een gesprek vroegen. Een gesprek staat bij "Gehad" zodra de trainer het verslag als besproken aanduidt. De trainers zien dezelfde lijst voor hun ploegen.'
      />

      <section id="spelers" className="grid scroll-mt-6 gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid gap-1">
            <h2 className="font-display text-2xl font-bold uppercase">Overzicht per speler</h2>
            <p className="text-sm text-inkt-700">Per ploeg de aanwezigheid en de laatste evaluatie: T trainer, S speler, O ouders.</p>
          </div>
          <nav className="flex flex-wrap gap-1.5">
            {ploegen.map((p) => (
              <a key={p.id} href={`#ploeg-${p.id}`} className="rounded-md border border-zand-300 bg-white px-2.5 py-1 text-sm hover:border-inkt-600">
                {p.kort}
              </a>
            ))}
          </nav>
        </div>

        {ploegen.map((p) => {
          const r = laatste.get(p.id);
          const lijstPloeg = spelers.filter((s) => s.ploegen.includes(p.id));
          const ev = r ? perRonde.get(r.id) : undefined;
          return (
            <div key={p.id} id={`ploeg-${p.id}`} className="scroll-mt-6">
              <Kaart
                titel={p.kort}
                rechts={
                  <span className="text-sm text-inkt-600">
                    {lijstPloeg.length} {lijstPloeg.length === 1 ? "speler" : "spelers"} ·{" "}
                    {r ? (
                      <Link href={`/spelers/evaluaties/${r.id}`} className="font-medium text-primary-700 hover:underline">
                        {r.naam}
                      </Link>
                    ) : (
                      "nog geen evaluatie"
                    )}
                  </span>
                }
              >
                {lijstPloeg.length === 0 ? (
                  <p className="text-sm text-inkt-600">Geen spelers in Spond.</p>
                ) : (
                  <div className="-mx-5 overflow-x-auto">
                    <table className="w-full min-w-[760px] text-sm">
                      <thead>
                        <tr className="border-b border-zand-200 text-left text-xs uppercase tracking-wide text-inkt-600">
                          <th className="px-5 py-2 font-semibold">Speler</th>
                          <th className="px-3 py-2 font-semibold">Trainingen</th>
                          <th className="px-3 py-2 font-semibold">Wedstrijden</th>
                          <th className="px-3 py-2 font-semibold">Evaluatie</th>
                          <th className="px-3 py-2 font-semibold">Gesprek</th>
                          <th className="px-3 py-2 font-semibold">Verslag</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lijstPloeg.map((s) => {
                          const naam = `${s.voornaam} ${s.achternaam}`;
                          const v = ev?.get(s.id) ?? {};
                          const let_op = aandacht.get(s.id);
                          const tr = v.trainer;
                          return (
                            <tr key={s.id} className="border-b border-zand-100 last:border-0 hover:bg-zand-50">
                              <td className="px-5 py-2">
                                <Link href={`/spelers/speler/${s.id}`} className="flex items-center gap-3 font-medium hover:text-primary-700">
                                  <Portret foto={siteFoto(s)} naam={naam} grootte={32} />
                                  {naam}
                                  {let_op?.gezondheid && (
                                    <span title="Allergie of medische info: zie fiche" className="rounded bg-primary-700 px-1.5 text-xs font-bold text-white">!</span>
                                  )}
                                  {let_op?.rekening && !let_op.gezondheid && (
                                    <span title="Aandachtspunt: zie fiche" className="rounded bg-zand-200 px-1.5 text-xs font-bold text-inkt-800">i</span>
                                  )}
                                  {openPerSpeler.has(s.id) && (
                                    <span title="Open vertrouwelijke opmerking van de ouders" className="grid h-5 w-6 place-items-center rounded bg-amber-100 text-amber-900">
                                      <svg viewBox="0 0 20 16" className="h-3 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                                        <rect x="1" y="1" width="18" height="14" rx="2" />
                                        <path d="M1.5 2.5 10 9l8.5-6.5" />
                                      </svg>
                                    </span>
                                  )}
                                </Link>
                              </td>
                              <td className="px-3 py-2"><Procent telling={aanw.get(s.id)?.training} /></td>
                              <td className="px-3 py-2"><Procent telling={aanw.get(s.id)?.wedstrijd} /></td>
                              <td className="px-3 py-2">{r ? <Drie v={v} /> : <span className="text-inkt-500">geen</span>}</td>
                              <td className="px-3 py-2">{r ? <Gesprek r={r} spelerId={s.id} ouders={v.ouders} /> : <span className="text-inkt-500">geen</span>}</td>
                              <td className="px-3 py-2">
                                {tr?.vrijgegeven ? (
                                  <span className="text-emerald-800">{tr.besproken_op ? `besproken ${datumKort(tr.besproken_op)}` : "gedeeld"}</span>
                                ) : (
                                  <span className="text-inkt-500">nog niet</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Kaart>
            </div>
          );
        })}
      </section>
    </div>
  );
}
