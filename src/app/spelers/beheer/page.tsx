import { db } from "@/lib/supabase";
import { vereisBeheerder } from "@/lib/jeugd/toegang";
import { laatsteSync, ploegen as leesPloegen } from "@/lib/jeugd/gegevens";
import { aantalOpen, coordinatorMail } from "@/lib/jeugd/vertrouwelijk";
import { AanpasFormulier, CoordinatorMailFormulier, LinkKnop, SyncKnop, ToevoegFormulier, VerwijderKnop } from "../Formulieren";
import { Kaart, tijdstip } from "../Onderdelen";
import { TOON_DEMO, isDemoGebruiker } from "@/lib/jeugd/demo";

type Rij = {
  id: string;
  naam: string;
  email: string;
  rol: "bestuur" | "coordinator" | "trainer";
  ploegen: string[];
  beheerder: boolean;
  keeperstrainer: boolean;
  wachtwoord: string | null;
  uitnodiging_tot: string | null;
  laatst_aangemeld: string | null;
};

type Staf = { id: string; naam: string; email: string | null; rollen: string[]; ploegen: string[] };

const GROEPEN = [
  { rol: "bestuur", titel: "Bestuur", uitleg: "Telt ook als coördinator, voor alle ploegen: coördinatorpagina, vertrouwelijke opmerkingen en de mails daarover." },
  { rol: "coordinator", titel: "Coördinatoren", uitleg: "Zien de aangevinkte ploegen, de coördinatorpagina en de vertrouwelijke opmerkingen van ouders, en krijgen de mails daarover." },
  { rol: "trainer", titel: "Trainers", uitleg: "Zien de aangevinkte ploegen. Het vak enkel voor de coördinator zien ze niet." },
] as const;

type Toestand = { soort: "actief" | "uitgenodigd" | "verlopen"; tekst: string };

function toestand(g: Rij): Toestand {
  if (g.wachtwoord) return { soort: "actief", tekst: g.laatst_aangemeld ? `laatst aangemeld ${tijdstip(g.laatst_aangemeld)}` : "nog niet aangemeld" };
  if (g.uitnodiging_tot && new Date(g.uitnodiging_tot) > new Date()) return { soort: "uitgenodigd", tekst: `uitgenodigd, link geldig tot ${tijdstip(g.uitnodiging_tot)}` };
  return { soort: "verlopen", tekst: "uitnodiging verlopen, maak een nieuwe link" };
}

const STIP: Record<Toestand["soort"], string> = {
  actief: "bg-emerald-600",
  uitgenodigd: "bg-amber-500",
  verlopen: "bg-primary-600",
};

function initialen(naam: string): string {
  const d = naam.trim().split(/\s+/);
  return ((d[0]?.[0] ?? "") + (d.length > 1 ? d[d.length - 1][0] : "")).toUpperCase();
}

function Tegel({ getal, label, stip, href }: { getal: number | string; label: string; stip?: string; href?: string }) {
  const inhoud = (
    <>
      <span className="flex items-center gap-2">
        {stip && <span className={`h-2.5 w-2.5 rounded-full ${stip}`} aria-hidden />}
        <span className="font-display text-3xl font-bold tabular-nums">{getal}</span>
      </span>
      <span className="text-sm text-inkt-700">{label}</span>
    </>
  );
  const klasse = "grid gap-0.5 rounded-xl border border-zand-200 bg-white p-4 shadow-zacht";
  return href ? (
    <a href={href} className={`${klasse} hover:border-inkt-600`}>
      {inhoud}
    </a>
  ) : (
    <div className={klasse}>{inhoud}</div>
  );
}

export default async function Beheer({ searchParams }: { searchParams: Promise<{ staf?: string }> }) {
  const ik = await vereisBeheerder();
  const { staf: stafId } = await searchParams;
  const [ploegen, sync, gebruikers, staf, adres, open] = await Promise.all([
    leesPloegen(),
    laatsteSync(),
    db().from("jeugd_gebruikers").select("id, naam, email, rol, ploegen, beheerder, keeperstrainer, wachtwoord, uitnodiging_tot, laatst_aangemeld").order("naam"),
    db().from("jeugd_staf").select("id, naam, email, rollen, ploegen").order("naam"),
    coordinatorMail(),
    aantalOpen(ik),
  ]);
  // De demotrainer is er enkel lokaal, voor de handleiding.
  const lijst = ((gebruikers.data ?? []) as Rij[]).filter((g) => TOON_DEMO || !isDemoGebruiker(g));
  const kort = new Map(ploegen.map((p) => [p.id, p.kort]));
  const keuze = ploegen.map((p) => ({ id: p.id, kort: p.kort }));
  const bekend = new Set(lijst.map((g) => g.email.toLowerCase()));
  const stafLijst = (staf.data ?? []) as Staf[];
  const zonder = stafLijst.filter((s) => !(s.email && bekend.has(s.email.toLowerCase())));
  const met = stafLijst.filter((s) => s.email && bekend.has(s.email.toLowerCase()));
  const voorstel = stafLijst.find((s) => s.id === stafId);
  const echt = ((gebruikers.data ?? []) as Rij[]).filter((g) => !isDemoGebruiker(g));
  const aantalBestuur = echt.filter((g) => g.rol === "bestuur").length;
  const aantalCoord = echt.filter((g) => g.rol === "coordinator").length;
  const telling = { actief: 0, uitgenodigd: 0, verlopen: 0 };
  for (const g of lijst) telling[toestand(g).soort]++;
  const aantallen = (sync?.aantallen ?? null) as { spelers?: number; ploegen?: number; activiteiten?: number; van?: string } | null;

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="font-display text-3xl font-bold uppercase">Beheer</h1>
          <p className="text-sm text-inkt-700">Wie toegang heeft tot het spelersdossier, de koppeling met Spond en de meldingen.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/spelers/beheer/mijn-kws" className="rounded-lg border border-zand-300 bg-white px-4 py-2.5 text-sm font-semibold text-inkt-800 hover:border-inkt-600">
            Mijn KWS: ouders en spelers
          </a>
          <a href="#nieuw" className="rounded-lg bg-primary-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-800">
            Iemand toegang geven
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tegel getal={telling.actief} label="actieve accounts" stip={STIP.actief} href="#accounts" />
        <Tegel getal={telling.uitgenodigd} label="nog niet aangemeld" stip={STIP.uitgenodigd} href="#accounts" />
        <Tegel getal={telling.verlopen} label="uitnodiging verlopen" stip={telling.verlopen ? STIP.verlopen : undefined} href="#accounts" />
        <Tegel getal={zonder.length} label="staf in Spond zonder account" href="#staf" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section id="accounts" className="grid content-start gap-6 scroll-mt-6">
          {GROEPEN.map((groep) => {
            const leden = lijst.filter((g) => g.rol === groep.rol);
            return (
              <Kaart key={groep.rol} titel={groep.titel} rechts={<span className="text-sm text-inkt-600">{leden.length}</span>}>
                <p className="-mt-2 text-sm text-inkt-600">{groep.uitleg}</p>
                {leden.length === 0 ? (
                  <p className="text-sm text-inkt-600">Nog niemand.</p>
                ) : (
                  <ul className="grid divide-y divide-zand-100">
                    {leden.map((g) => {
                      const t = toestand(g);
                      const zichtbaar = g.rol === "bestuur" ? [] : g.ploegen.map((p) => kort.get(p) ?? "?");
                      return (
                        <li key={g.id} className="py-3">
                          <details className="group">
                            <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
                              <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-zand-100 text-sm font-bold text-inkt-800">
                                {initialen(g.naam)}
                                <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${STIP[t.soort]}`} title={t.tekst} />
                              </span>
                              <span className="grid min-w-0 flex-1 gap-0.5">
                                <span className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold">{g.naam}</span>
                                  {g.beheerder && <span className="rounded-md bg-inkt-900 px-2 py-0.5 text-[11px] font-medium text-white">Beheerder</span>}
                                  {g.keeperstrainer && <span className="rounded-md bg-emerald-700 px-2 py-0.5 text-[11px] font-medium text-white">Keeperstrainer</span>}
                                  {g.id === ik.id && <span className="rounded-md bg-zand-100 px-2 py-0.5 text-[11px] font-medium text-inkt-700">jij</span>}
                                </span>
                                <span className="truncate text-xs text-inkt-600">
                                  {g.email} · {t.tekst}
                                </span>
                                <span className="flex flex-wrap gap-1 pt-0.5">
                                  {g.rol === "bestuur" ? (
                                    <span className="rounded bg-zand-100 px-1.5 py-0.5 text-[11px] text-inkt-700">alle ploegen</span>
                                  ) : zichtbaar.length ? (
                                    zichtbaar.map((k, i) => (
                                      <span key={i} className="rounded bg-zand-100 px-1.5 py-0.5 text-[11px] text-inkt-700">
                                        {k}
                                      </span>
                                    ))
                                  ) : (
                                    <span className="rounded bg-primary-50 px-1.5 py-0.5 text-[11px] text-primary-800">geen ploegen</span>
                                  )}
                                </span>
                              </span>
                              <span className="shrink-0 rounded-md border border-zand-300 px-2.5 py-1 text-xs font-medium text-inkt-800 group-open:bg-inkt-900 group-open:text-white">
                                <span className="group-open:hidden">Aanpassen</span>
                                <span className="hidden group-open:inline">Sluiten</span>
                              </span>
                            </summary>
                            <div className="mt-3 grid gap-4 rounded-lg bg-zand-50 p-4">
                              <AanpasFormulier gebruiker={g} ploegen={keuze} />
                              <div className="flex flex-wrap items-start gap-3 border-t border-zand-200 pt-3">
                                <LinkKnop id={g.id} />
                                {g.id !== ik.id && <VerwijderKnop id={g.id} naam={g.naam} />}
                              </div>
                            </div>
                          </details>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Kaart>
            );
          })}
        </section>

        <aside className="grid content-start gap-6">
          <Kaart titel="Spond">
            <div className="grid gap-1 rounded-lg bg-zand-50 p-3 text-sm">
              <span className="flex items-center gap-2 font-medium">
                <span className={`h-2.5 w-2.5 rounded-full ${!sync ? "bg-zand-300" : sync.ok ? "bg-emerald-600" : sync.ok === false ? "bg-primary-600" : "bg-amber-500"}`} aria-hidden />
                {!sync ? "Nog nooit opgehaald" : sync.ok ? "Laatste keer gelukt" : sync.ok === false ? "Laatste keer mislukt" : "Bezig"}
              </span>
              {sync && <span className="text-inkt-700">{tijdstip(sync.start)}</span>}
              {sync?.ok && aantallen && (
                <span className="text-xs text-inkt-600">
                  {aantallen.spelers} spelers, {aantallen.ploegen} ploegen, {aantallen.activiteiten} activiteiten
                  {aantallen.van ? ` vanaf ${aantallen.van.split("-").reverse().join("/")}` : ""}
                </span>
              )}
              {sync?.ok === false && <span className="text-xs text-primary-800">{sync.bericht}</span>}
            </div>
            <p className="text-xs text-inkt-600">
              Elke nacht om 4 uur: de laatste 45 dagen en de komende 3 weken. In de nacht van zondag op maandag het hele seizoen.
            </p>
            <SyncKnop />
          </Kaart>

          <Kaart
            titel="Meldingen"
            rechts={
              open > 0 ? (
                <a href="/spelers/coordinator#opmerkingen" className="rounded-md bg-primary-600 px-2 py-0.5 text-xs font-bold text-white">
                  {open} open
                </a>
              ) : undefined
            }
          >
            <p className="text-sm text-inkt-700">
              Schrijven ouders iets in het vak &quot;enkel voor de jeugdcoördinator&quot; of sturen ze een bericht via Mijn KWS, dan
              krijgen de coördinatoren van die ploeg en het hele bestuur een mail. Lezen en afhandelen gebeurt op de{" "}
              <a href="/spelers/coordinator" className="font-medium text-primary-700 hover:underline">coördinatorpagina</a>.
            </p>
            <p className="text-sm text-inkt-700">
              Nu krijgen {aantalBestuur} {aantalBestuur === 1 ? "bestuurslid" : "bestuursleden"} en {aantalCoord}{" "}
              {aantalCoord === 1 ? "coördinator" : "coördinatoren"} de mails{adres ? ", plus de extra adressen hieronder" : ""}.
            </p>
            <CoordinatorMailFormulier adres={adres} />
          </Kaart>
        </aside>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div id="nieuw" className="scroll-mt-6">
          <Kaart titel="Iemand toegang geven">
            <p className="text-sm text-inkt-700">
              Na het bewaren krijg je een link. Stuur die zelf door, bijvoorbeeld via WhatsApp. Via die link kiest de persoon een
              wachtwoord. Wachtwoord vergeten? Open het account hierboven en maak een nieuwe link.
            </p>
            {voorstel && (
              <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">Ingevuld met de gegevens van {voorstel.naam} uit Spond.</p>
            )}
            <ToevoegFormulier
              ploegen={keuze}
              voorstel={voorstel ? { naam: voorstel.naam, email: voorstel.email ?? "", ploegen: voorstel.ploegen } : undefined}
            />
          </Kaart>
        </div>

        <div id="staf" className="scroll-mt-6">
          <Kaart titel="Staf in Spond" rechts={<span className="text-sm text-inkt-600">{zonder.length} zonder account</span>}>
            <p className="-mt-2 text-sm text-inkt-600">Klik op een naam om het formulier in te vullen.</p>
            {zonder.length === 0 ? (
              <p className="text-sm text-inkt-700">Iedereen uit Spond heeft al een account.</p>
            ) : (
              <ul className="-mr-2 grid max-h-[30rem] gap-1.5 overflow-y-auto pr-2">
                {zonder.map((s) => (
                  <li key={s.id}>
                    <a
                      href={`/spelers/beheer?staf=${s.id}#nieuw`}
                      className={`grid gap-0.5 rounded-lg border px-3 py-2 text-sm hover:border-inkt-600 ${s.id === stafId ? "border-primary-700 bg-primary-50" : "border-zand-200 bg-white"}`}
                    >
                      <span className="font-medium">{s.naam}</span>
                      <span className="text-xs text-inkt-600">
                        {s.rollen.join(", ")}
                        {s.ploegen.length > 0 && <> · {s.ploegen.map((p) => kort.get(p) ?? "?").join(", ")}</>}
                        {!s.email && <> · geen e-mail in Spond</>}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {met.length > 0 && (
              <details>
                <summary className="cursor-pointer text-sm font-medium text-primary-700">Heeft al een account ({met.length})</summary>
                <ul className="mt-2 grid gap-1 text-sm text-inkt-700">
                  {met.map((s) => (
                    <li key={s.id}>{s.naam}</li>
                  ))}
                </ul>
              </details>
            )}
          </Kaart>
        </div>
      </div>
    </div>
  );
}
