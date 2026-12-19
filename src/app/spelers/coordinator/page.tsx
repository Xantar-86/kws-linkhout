import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { magSpeler, vereisGebruiker } from "@/lib/jeugd/toegang";
import { aandachtVoorSpelers, aanwezigheid, periodes, siteFoto, zichtbarePloegen, type Speler } from "@/lib/jeugd/gegevens";
import {
  evaluatiesVanRonde,
  gesprekVoor,
  groepeer,
  isOpen,
  oudersGesprek,
  oudersStatus,
  rondes,
  status,
  type Evaluatie,
  type PerRol,
  type Ronde,
  type Status,
} from "@/lib/jeugd/evaluatie";
import { leestVertrouwelijk, opmerkingen, type Opmerking } from "@/lib/jeugd/vertrouwelijk";
import { Afhandelen, Beantwoorden } from "@/components/jeugd/Formulieren";
import { gesprekAfhandelen, gesprekBeantwoorden, vertrouwelijkAfhandelen, vertrouwelijkBeantwoorden } from "../evaluatie-acties";
import { berichtenVanSpelers, berichtenVoor, functieVan, gesprekOpen as appGesprekOpen, ontvangers, type Bericht, type Ontvanger } from "@/lib/jeugd/antwoord";
import { Berichten } from "@/components/jeugd/Berichten";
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
  niet: { kleur: "bg-zand-200 text-inkt-800", tekst: "niet ingevuld" },
};

function Drie({ v }: { v: PerRol }) {
  return (
    <span className="flex gap-1">
      {(
        [
          ["trainer", "T"],
          ["speler", "S"],
          ["ouders", "O"],
        ] as const
      ).map(([rol, letter]) => {
        const st = rol === "ouders" ? oudersStatus(v.alleOuders) : status(v[rol]);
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

function Gesprek({ r, spelerId, ouders }: { r: Ronde; spelerId: string; ouders: Evaluatie[] }) {
  const modus = gesprekVoor(r, spelerId);
  if (modus === "iedereen") return <span className="text-inkt-600">met iedereen</span>;
  if (modus === "verplicht") return <span className="rounded-md bg-inkt-900 px-2 py-0.5 text-xs font-medium text-white">trainer wil</span>;
  const og = oudersGesprek(ouders);
  const g = og.ingevuld ? og : undefined;
  if (g?.wil)
    return (
      <span title={g.waarover ?? undefined} className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
        ouders willen
      </span>
    );
  if (g) return <span className="text-inkt-600">niet nodig</span>;
  if (ouders.some((e) => e.ingediend)) return <span className="text-inkt-500">niet aangeduid</span>;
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
  berichten,
  ik,
}: {
  o: Opmerking;
  naam: string;
  foto: { klein: string } | null;
  ploeg: string;
  ronde: string;
  naar: Ontvanger[];
  berichten: Bericht[];
  ik: { naam: string; functie: string };
}) {
  const laatsteVanOuders = berichten.at(-1)?.van === "ouders";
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
      <Berichten berichten={berichten} />
      {laatsteVanOuders && !o.afgehandeld && <p className="text-sm font-medium text-amber-900">De ouders reageerden: hun reactie wacht op antwoord.</p>}
      <Beantwoorden actie={vertrouwelijkBeantwoorden} id={o.id} ontvangers={naar} naam={ik.naam} functie={ik.functie} eerder={berichten.some((b) => b.van === "club")} />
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

function GesprekKaart({
  spelerId,
  naam,
  foto,
  ploeg,
  naar,
  berichten,
  ik,
}: {
  spelerId: string;
  naam: string;
  foto: { klein: string } | null;
  ploeg: string;
  naar: Ontvanger[];
  berichten: Bericht[];
  ik: { naam: string; functie: string };
}) {
  const open = appGesprekOpen(berichten);
  const laatste = [...berichten].reverse().find((b) => b.van === "ouders");
  return (
    <li className={`grid content-start gap-3 rounded-xl border p-4 ${open ? "border-primary-600 bg-white" : "border-zand-200 bg-zand-50"}`}>
      <Link href={`/spelers/speler/${spelerId}`} className="flex w-fit items-center gap-3 hover:text-primary-700">
        <Portret foto={foto} naam={naam} grootte={40} />
        <span className="grid leading-tight">
          <span className="font-semibold">{naam}</span>
          <span className="text-xs text-inkt-600">{ploeg} · via Mijn KWS</span>
        </span>
      </Link>
      <Berichten berichten={berichten} />
      <Beantwoorden actie={gesprekBeantwoorden} id={spelerId} ontvangers={naar} naam={ik.naam} functie={ik.functie} eerder={berichten.some((b) => b.van === "club")} />
      <div className="flex flex-wrap items-center gap-3">
        {!open && laatste?.afgehandeld && (
          <span className="text-sm text-inkt-700">
            Afgehandeld{laatste.afgehandeld_door ? ` door ${laatste.afgehandeld_door}` : ""} op {datumKort(laatste.afgehandeld)}.
          </span>
        )}
        <Afhandelen actie={gesprekAfhandelen} id={spelerId} af={!open} />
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
  const perRonde = new Map<string, Map<string, PerRol>>();
  rondeIds.forEach((id, i) => perRonde.set(id, groepeer(evalLijsten[i])));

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
  const [berichten, ...naarLijsten] = await Promise.all([berichtenVoor(lijst.map((o) => o.id)), ...lijst.map((o) => ontvangers(o))]);
  const naarPer = new Map(lijst.map((o, i) => [o.id, naarLijsten[i]]));

  // Gesprekken die ouders zelf in Mijn KWS begonnen, enkel voor spelers die deze gebruiker mag zien.
  const viaApp = await berichtenVanSpelers("alle");
  const appOntbreekt = [...viaApp.keys()].filter((id) => !namen.has(id));
  if (appOntbreekt.length) {
    const { data } = await db().from("jeugd_spelers").select("id, voornaam, achternaam, ploegen, geboortedatum, extra").in("id", appOntbreekt);
    for (const s of (data ?? []) as typeof spelers) namen.set(s.id, s);
  }
  const appGesprekken = [...viaApp.entries()]
    .filter(([id]) => {
      const s = namen.get(id);
      return s && magSpeler(ik, s.ploegen);
    })
    .sort(([, a], [, b]) => (b.at(-1)?.aangemaakt ?? "").localeCompare(a.at(-1)?.aangemaakt ?? ""));
  const appNaar = new Map(
    await Promise.all(appGesprekken.map(async ([id]) => [id, await ontvangers({ ronde_id: null, speler_id: id })] as const)),
  );
  const appOpen = appGesprekken.filter(([, b]) => appGesprekOpen(b));
  const appKlaar = appGesprekken.filter(([, b]) => !appGesprekOpen(b));
  const ondertekening = { naam: ik.naam, functie: functieVan(ik) };
  const gesprekken = gevraagd.length;
  const gesprekOpen = gevraagd.filter((g) => !g.besproken);

  const gesprekKaart = ([id, berichtenLijst]: [string, Bericht[]]) => {
    const s = namen.get(id);
    return (
      <GesprekKaart
        key={id}
        spelerId={id}
        naam={s ? `${s.voornaam} ${s.achternaam}` : "Onbekende speler"}
        foto={s ? siteFoto(s) : null}
        ploeg={s?.ploegen.map((p) => kort.get(p)).filter(Boolean).join(", ") || "?"}
        naar={appNaar.get(id) ?? []}
        berichten={berichtenLijst}
        ik={ondertekening}
      />
    );
  };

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
        berichten={berichten.get(o.id) ?? []}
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

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Tegel getal={open.length} label={open.length === 1 ? "open opmerking" : "open opmerkingen"} nadruk={open.length > 0} href="#opmerkingen" />
        <Tegel getal={gesprekken} label={`${gesprekken === 1 ? "gesprek gevraagd" : "gesprekken gevraagd"}${gesprekOpen.length < gesprekken ? `, ${gesprekOpen.length} nog te houden` : ""}`} href="#gesprekken" />
        <Tegel getal={appOpen.length} label={appOpen.length === 1 ? "bericht via Mijn KWS" : "berichten via Mijn KWS"} nadruk={appOpen.length > 0} href="#berichten" />
        <Tegel getal={lopend} label={lopend === 1 ? "evaluatie loopt" : "evaluaties lopen"} />
        <Tegel getal={spelers.length} label="spelers" href="#spelers" />
      </div>

      <section id="opmerkingen" className="grid scroll-mt-6 gap-4">
        <div className="grid gap-1">
          <h2 className="font-display text-2xl font-bold uppercase">Vertrouwelijke opmerkingen</h2>
          <p className="max-w-3xl text-sm text-inkt-700">
            Wat ouders invullen bij &quot;Vraag of opmerking enkel voor de jeugdcoördinator&quot;. De trainer ziet dit niet. Antwoord de ouders
            per mail vanuit KWS Linkhout: zij kunnen via een knop in die mail reageren, en het hele gesprek staat hier voor alle
            coördinatoren. Of volg het anders op en duid het daarna aan als afgehandeld. Past een ouder de tekst nog aan, dan staat de opmerking weer open.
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

      <section id="berichten" className="grid scroll-mt-6 gap-4">
        <div className="grid gap-1">
          <h2 className="font-display text-2xl font-bold uppercase">Berichten via Mijn KWS</h2>
          <p className="max-w-3xl text-sm text-inkt-700">
            Wat ouders (of spelers vanaf U15) zelf in Mijn KWS schrijven. De trainer ziet dit niet. Je antwoord gaat per mail vanuit KWS
            Linkhout, met een knop naar het gesprek in Mijn KWS, en staat hier voor alle coördinatoren. Een antwoord handelt het bericht af; een
            nieuw bericht zet het weer open.
          </p>
        </div>
        {appOpen.length ? (
          <ul className="grid gap-3 lg:grid-cols-2">{appOpen.map(gesprekKaart)}</ul>
        ) : (
          <p className="rounded-xl border border-zand-200 bg-white p-4 text-sm text-inkt-700">Er staan geen berichten open.</p>
        )}
        {appKlaar.length > 0 && (
          <details className="group">
            <summary className="cursor-pointer text-sm font-medium text-primary-700">Afgehandeld ({appKlaar.length})</summary>
            <ul className="mt-3 grid gap-3 lg:grid-cols-2">{appKlaar.map(gesprekKaart)}</ul>
          </details>
        )}
      </section>

      <GesprekkenSectie
        lijst={gevraagd}
        uitleg='Uit de laatste evaluatie van elke ploeg: spelers waarvoor de trainer een gesprek wil, of waarvan de ouders om een gesprek vroegen, met het moment dat de ouders kozen als de trainer momenten voorstelde. Een gesprek staat bij "Gehad" zodra de trainer het verslag als besproken aanduidt. De trainers zien dezelfde lijst voor hun ploegen.'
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
                          const v: PerRol = ev?.get(s.id) ?? { alleOuders: [] };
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
                              <td className="px-3 py-2">{r ? <Gesprek r={r} spelerId={s.id} ouders={v.alleOuders} /> : <span className="text-inkt-500">geen</span>}</td>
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
