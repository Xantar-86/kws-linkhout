import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { magAandacht, magSpeler, vereisGebruiker } from "@/lib/jeugd/toegang";
import {
  aandacht as leesAandacht,
  aanwezigheid,
  leeftijd,
  notities as leesNotities,
  periodes,
  ploegNamen,
  ploeghistoriek,
  ploegen,
  positieVan,
  recenteActiviteiten,
  rugnummerVan,
  siteFoto,
  speler as leesSpeler,
  type Telling,
} from "@/lib/jeugd/gegevens";
import { evaluatiesVanSpeler, instellingen, isOpen, profielVan, ronde as leesRonde } from "@/lib/jeugd/evaluatie";
import { Verslag } from "@/components/jeugd/Verslag";
import { NaastElkaar } from "@/components/jeugd/NaastElkaar";
import { Evolutie, Vergelijking, domeinScores } from "@/components/jeugd/Grafieken";
import { ContactToevoegen, GegevensAanpassen, KleineActie, NotitieToevoegen, OudersApart } from "@/components/jeugd/Formulieren";
import {
  blessureHersteld,
  contactToevoegen,
  contactVerwijderen,
  gegevensBewaren,
  notitieToevoegen,
  notitieVerwijderen,
  oudersApartZetten,
} from "../../evaluatie-acties";
import { AandachtFormulier } from "../../Formulieren";
import { ToestemmingKaart } from "../../ToestemmingWeergave";
import { toestemmingenVanSpeler } from "@/lib/jeugd/toestemming";
import { basisUrl } from "@/lib/jeugd/url";
import { Balk, Kaart, Portret, datumKort, datumLang, tijdstip } from "../../Onderdelen";
import { alKlaar } from "@/lib/beelden";
import { TIJDENS, dmj, ongevallenVan, uitersteDatum } from "@/lib/mijn-kws/ongeval";
import { gesprekVan, markeerGelezen, ontvangersVoor } from "@/lib/jeugd/trainerbericht";
import { TrainerGesprek } from "@/components/jeugd/TrainerGesprek";
import { BerichtAanThuis } from "../../BerichtAanThuis";
import { isApart, naamVanOuder, ouderAdressen } from "@/lib/jeugd/apart";

const STATUS: Record<string, { tekst: string; kleur: string }> = {
  komt: { tekst: "Aanwezig", kleur: "bg-emerald-50 text-emerald-800" },
  komt_niet: { tekst: "Afwezig", kleur: "bg-primary-50 text-primary-800" },
  geen_antwoord: { tekst: "Geen antwoord", kleur: "bg-zand-100 text-inkt-700" },
};
const SOORT: Record<string, string> = { training: "Training", wedstrijd: "Wedstrijd", activiteit: "Activiteit" };
const OPVOLGING: Record<string, { tekst: string; kleur: string }> = {
  gehaald: { tekst: "Gehaald", kleur: "bg-emerald-50 text-emerald-800" },
  deels: { tekst: "Deels", kleur: "bg-amber-50 text-amber-800" },
  niet: { tekst: "Nog niet", kleur: "bg-primary-50 text-primary-800" },
};

function Rij({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-2 text-sm">
      <dt className="text-inkt-600">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function Afwezig({ t }: { t: Telling | undefined }) {
  if (!t || (!t.komt_niet && !t.geen_antwoord)) return null;
  return (
    <p className="text-xs text-inkt-600">
      {t.komt_niet} afgemeld · {t.geen_antwoord} geen antwoord
    </p>
  );
}

export default async function Fiche({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ herinner?: string }> }) {
  const { id } = await params;
  const { herinner } = await searchParams;
  const ik = await vereisGebruiker();
  const s = await leesSpeler(id);
  if (!s || !magSpeler(ik, s.ploegen)) notFound();

  const lijst = periodes();
  const [alle, namen, perPeriode, recent, aandacht, notities, historiek, evals, toestemmingen, basis, ongevallen, gesprek, ontvangers] = await Promise.all([
    ploegen(),
    ploegNamen(),
    Promise.all(lijst.map((p) => aanwezigheid(p.van, p.tot, [s.id]).then((m) => m.get(s.id)))),
    recenteActiviteiten(s.id, 15),
    leesAandacht(s.id),
    leesNotities(s.id),
    ploeghistoriek(s.id),
    evaluatiesVanSpeler(s.id),
    toestemmingenVanSpeler(s.id),
    basisUrl(),
    // De club krijgt een ongeval pas als de ouders het ingevulde formulier opladen.
    ongevallenVan(s.id).then((l) => l.filter((o) => o.bestanden.length > 0)),
    gesprekVan(s.id),
    ontvangersVoor(ik, s.id),
  ]);
  // Vanuit "Nog niet ingevuld door spelers" op de trainerspagina: een herinnering staat klaar.
  const herinnerRonde = herinner ? await leesRonde(herinner) : null;
  const voorstel =
    herinnerRonde && isOpen(herinnerRonde) && herinnerRonde.ploegen.some((p) => s.ploegen.includes(p))
      ? `De evaluatie "${herinnerRonde.naam}" van ${s.voornaam} staat nog open tot ${datumLang(herinnerRonde.open_tot)}. Zou je ze nog willen invullen? Dat kan via de link in de mail van de club of in Mijn KWS.\n\nAlvast bedankt!`
      : undefined;
  // Een trainer van de speler heeft de berichten van thuis nu gezien (ze staan deze keer nog als "nieuw").
  if (gesprek.some((b) => b.van !== "trainer" && !b.gelezen)) await markeerGelezen(ik, s);
  const zijnPloegen = alle.filter((p) => s.ploegen.includes(p.id));
  const naam = `${s.voornaam} ${s.achternaam}`;
  const foto = siteFoto(s);
  const nr = rugnummerVan(s);
  const pos = positieVan(s);
  const voet = s.extra.voet as string | undefined;
  const gezondheid = Boolean(aandacht?.allergie || aandacht?.medisch);
  const coordinatorZicht = ik.rol !== "trainer";
  const nu = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });
  const actieveBlessure = notities.find((n) => n.soort === "blessure" && (!n.tot || n.tot >= nu));

  // Evaluaties: alleen rondes waar al iets in staat.
  const metInhoud = evals.filter((x) => x.trainer?.ingediend || x.speler?.ingediend || x.alleOuders.some((e) => e.ingediend) || x.keeperstrainer?.ingediend);
  const punten = metInhoud.map((x) => ({
    ronde: x.ronde.naam,
    trainer: x.trainer?.ingediend ? domeinScores(x.trainer.antwoorden) : {},
    speler: x.speler?.ingediend ? domeinScores(x.speler.antwoorden) : {},
  }));
  const laatsteWerkpunten = [...metInhoud].reverse().find((x) => x.trainer?.antwoorden.werkpunten?.length);
  const doelen = [...metInhoud].reverse().find((x) => x.speler?.antwoorden.teksten?.h1 || x.speler?.antwoorden.teksten?.h3);

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <Link href={zijnPloegen[0] ? `/spelers/ploeg/${zijnPloegen[0].id}` : "/spelers"} className="text-sm text-inkt-600 hover:text-primary-700">
          ← {zijnPloegen[0]?.kort ?? "Ploegen"}
        </Link>
      </div>

      <section className="flex flex-wrap items-center gap-5 rounded-xl border border-zand-200 bg-white p-5 shadow-zacht">
        {foto ? (
          <Image src={foto.groot} unoptimized={alKlaar(foto.groot)} alt="" width={120} height={120} className="h-28 w-28 rounded-xl bg-zand-200 object-cover" />
        ) : (
          <Portret foto={null} naam={naam} grootte={112} />
        )}
        <div className="grid min-w-0 gap-1">
          <h1 className="font-display text-3xl font-bold uppercase leading-none">{naam}</h1>
          <p className="text-inkt-700">
            {zijnPloegen.map((p) => p.kort).join(", ")}
            {nr !== undefined && <> · nr. {nr}</>}
            {pos && <> · {pos}</>}
            {voet && <> · {voet === "beide" ? "tweevoetig" : `${voet}voetig`}</>}
          </p>
          <div className="flex flex-wrap gap-2">
            {!s.actief && <span className="text-sm font-medium text-primary-700">Staat niet meer in Spond</span>}
            {gezondheid && (
              <span className="rounded-md bg-primary-50 px-2 py-0.5 text-sm font-medium text-primary-800">
                Let op: allergie of medische info, zie aandachtspunten
              </span>
            )}
            {toestemmingen.length === 0 ? (
              <span className="rounded-md bg-primary-50 px-2 py-0.5 text-sm font-medium text-primary-800">Geen toestemming voor foto&apos;s</span>
            ) : toestemmingen[0].keuzes?.["website-sfeer"] === "Nee" || toestemmingen[0].keuzes?.["facebook-instagram"] === "Nee" ? (
              <span className="rounded-md bg-amber-50 px-2 py-0.5 text-sm font-medium text-amber-800">Beperkte toestemming voor foto&apos;s</span>
            ) : null}
            {actieveBlessure && (
              <span className="rounded-md bg-amber-50 px-2 py-0.5 text-sm font-medium text-amber-800">
                Geblesseerd{actieveBlessure.tot ? ` tot ${datumKort(actieveBlessure.tot)}` : ""}
              </span>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Links alles over de speler zelf, rechts wat er rond hem gebeurt. */}
        <div className="grid content-start gap-5">
          <Kaart titel="Gegevens">
            <dl className="grid gap-2">
              <Rij label="Geboortedatum">{s.geboortedatum ? `${datumLang(s.geboortedatum)} (${leeftijd(s.geboortedatum)} jaar)` : "niet in Spond"}</Rij>
              <Rij label="Ploeg">{zijnPloegen.map((p) => p.naam).join(", ")}</Rij>
              <Rij label="Positie">{pos ?? "niet ingevuld"}</Rij>
              <Rij label="Voorkeursvoet">{voet ?? "niet ingevuld"}</Rij>
              <Rij label="Rugnummer">{nr ?? "niet ingevuld"}</Rij>
              {s.spond.email && <Rij label="E-mail speler">{s.spond.email}</Rij>}
              {s.spond.gsm && <Rij label="Gsm speler">{s.spond.gsm}</Rij>}
              {s.contacten
                .filter((c) => c.wie === "speler")
                .map((c) => (
                  <Rij key={c.id} label="Speler, handmatig">
                    <span className="grid gap-0.5">
                      {c.email && <span className="break-all">{c.email}</span>}
                      {c.gsm && <span>{c.gsm}</span>}
                      <span className="flex flex-wrap items-center gap-2 text-xs text-inkt-600">
                        {c.door}, {datumKort(c.op)}
                        <KleineActie actie={contactVerwijderen} id={`${s.id}:${c.id}`} label="Verwijderen" vraag="Zeker?" />
                      </span>
                    </span>
                  </Rij>
                ))}
            </dl>
            <GegevensAanpassen
              actie={gegevensBewaren}
              spelerId={s.id}
              rugnummer={s.extra.rugnummer as number | undefined}
              voet={voet}
              positie={s.extra.positiecode as string | undefined}
            />
          </Kaart>

          <Kaart titel="Ouders en contact">
            {s.ouders.length === 0 ? (
              <p className="text-sm text-inkt-600">Geen ouders gekoppeld in Spond.</p>
            ) : (
              <ul className="grid gap-3">
                {s.ouders
                  .filter((o) => !o.handmatig)
                  .map((o, i) => (
                    <li key={i} className="grid gap-0.5 text-sm">
                      <span className="font-medium">{o.naam || "Naam onbekend"}</span>
                      {o.email && <span className="break-all text-inkt-700">{o.email}</span>}
                      {o.gsm && <span className="text-inkt-700">{o.gsm}</span>}
                    </li>
                  ))}
                {s.contacten
                  .filter((c) => c.wie === "ouder")
                  .map((c) => (
                    <li key={c.id} className="grid gap-0.5 text-sm">
                      <span className="flex flex-wrap items-center gap-2 font-medium">
                        {c.naam}
                        <span className="rounded bg-zand-100 px-1.5 text-[11px] font-medium text-inkt-700">handmatig</span>
                      </span>
                      {c.email && <span className="break-all text-inkt-700">{c.email}</span>}
                      {c.gsm && <span className="text-inkt-700">{c.gsm}</span>}
                      <span className="flex flex-wrap items-center gap-2 text-xs text-inkt-600">
                        {c.door}, {datumKort(c.op)}
                        <KleineActie actie={contactVerwijderen} id={`${s.id}:${c.id}`} label="Verwijderen" vraag="Zeker?" />
                      </span>
                    </li>
                  ))}
              </ul>
            )}
            <ContactToevoegen actie={contactToevoegen} spelerId={s.id} />
            {(s.ouders_apart || (coordinatorZicht && ouderAdressen(s).length >= 2)) && (
              <div className="grid gap-1.5 border-t border-zand-200 pt-3">
                {s.ouders_apart ? (
                  <p className="text-sm text-inkt-800">
                    <strong>De ouders vullen apart in.</strong> Elke ouder krijgt een eigen evaluatie en eigen berichten, en ziet niet wat de andere schreef.
                    <span className="block text-xs text-inkt-600">
                      Sinds {datumKort(s.ouders_apart.op)}, gezet door {s.ouders_apart.door}.
                      {!isApart(s) && " Er staat nu maar één ouder met een mailadres: tot er een tweede bijkomt, vullen ze samen in."}
                    </span>
                  </p>
                ) : (
                  <p className="text-xs text-inkt-600">
                    Gescheiden ouders? Dan vult elke ouder de vragen voor de ouders apart in, met een eigen mail, en ziet niet wat de andere schreef.
                    Enkel de jeugdcoördinator of het bestuur zet dit aan.
                  </p>
                )}
                {coordinatorZicht && <OudersApart actie={oudersApartZetten} speler={s.id} aan={Boolean(s.ouders_apart)} />}
              </div>
            )}
          </Kaart>

          <Kaart
            titel="Aandachtspunten"
            rechts={aandacht ? <span className="text-xs text-inkt-600">{aandacht.gewijzigd_door}, {tijdstip(aandacht.gewijzigd)}</span> : undefined}
          >
            <AandachtFormulier spelerId={s.id} waarden={aandacht} magAanpassen={magAandacht(ik, s.ploegen)} />
            {aandacht?.toestemming_op ? (
              <p className="text-xs text-inkt-600">
                Toestemming van {aandacht.toestemming_door ?? "een ouder"} via Mijn KWS op {datumKort(aandacht.toestemming_op)}.
              </p>
            ) : (
              aandacht && <p className="text-xs text-amber-800">Nog geen toestemming van de ouders via Mijn KWS.</p>
            )}
            <p className="text-xs text-inkt-600">
              De ouders vullen dit zelf in via Mijn KWS. {magAandacht(ik, s.ploegen)
                ? "Pas enkel aan wat de ouders zelf meegaven."
                : "Enkel de jeugdcoördinator of het bestuur kan het aanpassen."}{" "}
              Zichtbaar voor wie toegang heeft tot de ploeg.
            </p>
          </Kaart>

          <Kaart titel="Notities en blessures">
            {notities.length === 0 ? (
              <p className="text-sm text-inkt-600">Nog niets genoteerd.</p>
            ) : (
              <ul className="grid gap-3">
                {notities.map((n) => (
                  <li key={n.id} className="grid gap-1 border-l-2 border-zand-200 pl-3 text-sm">
                    <span className="flex flex-wrap items-center gap-2 text-xs text-inkt-600">
                      {n.soort === "blessure" && (
                        <span className={`rounded px-1.5 py-0.5 font-medium ${!n.tot || n.tot >= nu ? "bg-amber-50 text-amber-800" : "bg-zand-100 text-inkt-700"}`}>
                          Blessure{n.van ? ` sinds ${datumKort(n.van)}` : ""}
                          {n.tot ? `, ${n.tot >= nu ? "terug op" : "hersteld"} ${datumKort(n.tot)}` : ""}
                        </span>
                      )}
                      {n.door}, {tijdstip(n.aangemaakt)}
                    </span>
                    <span className="whitespace-pre-line">{n.tekst}</span>
                    <span className="flex gap-3">
                      {n.soort === "blessure" && (!n.tot || n.tot > nu) && <KleineActie actie={blessureHersteld} id={n.id} label="Hersteld vandaag" />}
                      {(n.door === ik.naam || ik.beheerder) && <KleineActie actie={notitieVerwijderen} id={n.id} label="Verwijderen" vraag="Zeker?" />}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <NotitieToevoegen actie={notitieToevoegen} spelerId={s.id} />
          </Kaart>

          {ongevallen.length > 0 && (
            <Kaart
              titel="Ongevallen"
              rechts={<span className="text-xs text-inkt-600">ingediend via Mijn KWS</span>}
            >
              <ul className="grid gap-4">
                {ongevallen.map((o) => {
                  const tot = uitersteDatum(o.datum);
                  return (
                    <li key={o.id} className="grid gap-1.5 border-l-2 border-primary-200 pl-3 text-sm">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">Ongeval van {dmj(o.datum)}</span>
                        <span className="text-inkt-600">{TIJDENS[o.tijdens].toLowerCase()}</span>
                        <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${tot < nu ? "bg-zand-100 text-inkt-700" : "bg-amber-50 text-amber-800"}`}>
                          Bond uiterlijk {dmj(tot)}
                        </span>
                      </span>
                      {/* Trainers van de ploeg, coördinator en bestuur zien alles. */}
                      <>
                          <span className="whitespace-pre-line">{o.beschrijving}</span>
                          {o.letsel && <span className="text-inkt-700">Letsel: {o.letsel}</span>}
                          <span className="text-xs text-inkt-600">
                            Ingediend door {o.gemeld_door ?? "een ouder"} op {tijdstip(o.bestanden[0].opgeladen)}
                            {o.email && <> · {o.email}</>}
                            {o.telefoon && <> · {o.telefoon}</>}
                          </span>
                          <span className="flex flex-wrap gap-x-4 gap-y-1">
                            <a href={`/spelers/ongeval/${o.id}/getuigschrift`} target="_blank" rel="noopener" className="font-medium text-primary-700 hover:underline">
                              Leeg afgedrukt formulier
                            </a>
                            {o.bestanden.map((b, i) => (
                              <a key={b.pad} href={`/spelers/ongeval/${o.id}/bestand/${i}`} target="_blank" rel="noopener" className="font-medium text-primary-700 hover:underline">
                                Ingevuld formulier{o.bestanden.length > 1 ? ` ${i + 1}` : ""} ({dmj(b.opgeladen)})
                              </a>
                            ))}
                          </span>
                      </>
                    </li>
                  );
                })}
              </ul>
            </Kaart>
          )}
        </div>

        <div className="grid content-start gap-5">
          <section id="berichten" className="scroll-mt-6">
            <Kaart
              titel="Berichten met speler en ouders"
              rechts={<span className="text-xs text-inkt-600">ouders{ontvangers.some((o) => o.rol === "speler") ? ` en ${s.voornaam}` : ""} · per mail en in Mijn KWS</span>}
            >
              {gesprek.length === 0 ? (
                <p className="text-sm text-inkt-600">
                  Nog geen berichten. Wat je hier stuurt, komt als mail bij de ouders{ontvangers.some((o) => o.rol === "speler") ? ` en/of ${s.voornaam}` : ""}, met een knop om te antwoorden.
                </p>
              ) : (
                <TrainerGesprek berichten={gesprek} kant="staf" voornaam={s.voornaam} />
              )}
              <BerichtAanThuis spelerId={s.id} voornaam={s.voornaam} ontvangers={ontvangers} eerder={gesprek.length > 0} voorstel={voorstel} apart={isApart(s)} />
            </Kaart>
          </section>

          <Kaart titel="Aanwezigheid" rechts={<span className="text-xs text-inkt-600">volgens Spond, enkel voorbije activiteiten; uitgenodigd bij twee ploegen tegelijk telt een keer</span>}>
            <div className="grid gap-5 sm:grid-cols-3">
              {lijst.map((p, i) => (
                <div key={p.sleutel} className="grid content-start gap-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-inkt-600">{p.naam}</h3>
                  <div className="grid gap-1">
                    <Balk label="Trainingen" telling={perPeriode[i]?.training} />
                    <Afwezig t={perPeriode[i]?.training} />
                  </div>
                  <div className="grid gap-1">
                    <Balk label="Wedstrijden" telling={perPeriode[i]?.wedstrijd} />
                    <Afwezig t={perPeriode[i]?.wedstrijd} />
                  </div>
                </div>
              ))}
            </div>
          </Kaart>

          {historiek.length > 0 && (
            <Kaart titel="Ploeggeschiedenis">
              <ul className="grid gap-1 text-sm">
                {historiek.map((h) => (
                  <li key={h.seizoen} className="flex justify-between gap-3">
                    <span className="text-inkt-600">{h.seizoen}</span>
                    <span>{h.ploegen.map((p) => namen.get(p) ?? "?").join(", ") || "geen ploeg"}</span>
                  </li>
                ))}
              </ul>
            </Kaart>
          )}

          <ToestemmingKaart s={s} lijst={toestemmingen} ik={ik} basis={basis} />

          <Kaart titel="Laatste activiteiten">
            {recent.length === 0 ? (
              <p className="text-sm text-inkt-600">Nog geen activiteiten.</p>
            ) : (
              <ul className="grid divide-y divide-zand-100">
                {recent.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="w-14 shrink-0 tabular-nums text-inkt-600">{datumKort(a.start)}</span>
                    <span className="min-w-0 flex-1 truncate">
                      <span className="text-inkt-600">{SOORT[a.soort]}</span>
                      {a.soort === "wedstrijd" && a.tegenstander ? <> tegen {a.tegenstander}</> : a.soort !== "training" ? <> · {a.titel}</> : null}
                    </span>
                    {a.telt ? (
                      <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${STATUS[a.status].kleur}`}>{STATUS[a.status].tekst}</span>
                    ) : (
                      <span
                        title="Telt niet mee: op hetzelfde moment ook uitgenodigd bij een andere ploeg"
                        className="shrink-0 rounded-md bg-zand-50 px-2 py-0.5 text-xs text-inkt-600 line-through decoration-inkt-400"
                      >
                        {STATUS[a.status].tekst}
                      </span>
                    )}
                    {!a.telt && (
                      <span className="shrink-0 text-xs text-inkt-600">
                        {a.elders.length ? `was bij ${a.elders.map((p) => namen.get(p) ?? "andere ploeg").join(", ")}` : "telt een keer"}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Kaart>
        </div>
      </div>

      <Kaart titel="Evaluaties" rechts={<Link href="/spelers/evaluaties" className="text-sm font-medium text-primary-700">Alle evaluaties</Link>}>
        {metInhoud.length === 0 ? (
          <p className="text-sm text-inkt-700">
            Nog geen ingevulde evaluaties. Maak er een via{" "}
            <Link href="/spelers/evaluaties/nieuw" className="font-medium text-primary-700">Evaluaties</Link>; wat trainer, speler en ouders
            invullen, komt hier vanzelf bij.
          </p>
        ) : (
          <div className="grid gap-6">
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="grid content-start gap-6">
                {laatsteWerkpunten && (
                  <div className="grid gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-inkt-600">Werkpunten sinds {laatsteWerkpunten.ronde.naam}</h3>
                    <ol className="grid gap-1.5">
                      {laatsteWerkpunten.trainer!.antwoorden.werkpunten!.map((w, i) => {
                        const later = metInhoud
                          .slice(metInhoud.indexOf(laatsteWerkpunten) + 1)
                          .flatMap((x) => x.trainer?.antwoorden.opvolging ?? [])
                          .find((o) => o.tekst === w);
                        return (
                          <li key={i} className="flex items-start gap-2 text-sm">
                            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-inkt-900 text-[11px] font-bold text-white">{i + 1}</span>
                            <span className="flex-1">{w}</span>
                            {later?.status && (
                              <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${OPVOLGING[later.status].kleur}`}>{OPVOLGING[later.status].tekst}</span>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                )}
                {doelen && (
                  <div className="grid gap-1 text-sm">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-inkt-600">Doelen van {s.voornaam}</h3>
                    {doelen.speler!.antwoorden.teksten?.h1 && (
                      <p>
                        <span className="text-inkt-600">Dit seizoen: </span>
                        {doelen.speler!.antwoorden.teksten.h1}
                      </p>
                    )}
                    {doelen.speler!.antwoorden.teksten?.h2 && (
                      <p>
                        <span className="text-inkt-600">Over twee jaar: </span>
                        {doelen.speler!.antwoorden.teksten.h2}
                      </p>
                    )}
                    {doelen.speler!.antwoorden.teksten?.h3 && (
                      <p>
                        <span className="text-inkt-600">Droom: </span>
                        {doelen.speler!.antwoorden.teksten.h3}
                      </p>
                    )}
                  </div>
                )}
              </div>
                <div className="grid gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-inkt-600">Evolutie per onderdeel (gemiddelde score)</h3>
                  {punten.length < 2 && <p className="text-xs text-inkt-600">Na de volgende evaluatie verschijnt hier een lijn.</p>}
                  <Evolutie punten={punten} />
                </div>
            </div>

            <div className="grid gap-3">
              {[...metInhoud].reverse().map((x, i) => {
                const inst = instellingen(x.ronde);
                return (
                  <details key={x.ronde.id} open={i === 0} className="rounded-lg border border-zand-200">
                    <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-3 py-2">
                      <span className="font-semibold">{x.ronde.naam}</span>
                      <span className="text-xs text-inkt-600">
                        {[x.trainer?.ingediend && "trainer", x.keeperstrainer?.ingediend && "keeperstrainer", x.speler?.ingediend && "speler", x.alleOuders.some((e) => e.ingediend) && "ouders"]
                          .filter(Boolean)
                          .join(", ")}
                        {x.trainer?.besproken_op && <> · besproken {datumKort(x.trainer.besproken_op)}</>}
                      </span>
                      {x.trainer && (
                        <Link href={`/spelers/evaluaties/${x.ronde.id}/speler/${s.id}`} className="ml-auto text-xs font-medium text-primary-700">
                          Openen
                        </Link>
                      )}
                    </summary>
                    <div className="grid gap-5 border-t border-zand-200 p-3">
                      {(x.trainer?.ingediend || x.speler?.ingediend) && (
                        <div className="grid gap-2">
                          <h4 className="font-display text-base font-bold uppercase">Scores, trainer naast speler</h4>
                          <Vergelijking
                            trainer={x.trainer?.ingediend ? x.trainer.antwoorden : undefined}
                            speler={x.speler?.ingediend ? x.speler.antwoorden : undefined}
                            inst={inst}
                          />
                        </div>
                      )}
                      {(x.trainer?.ingediend || x.speler?.ingediend) && (
                        <NaastElkaar
                          trainer={x.trainer?.ingediend ? { a: x.trainer.antwoorden, profiel: profielVan(x.trainer, x.ronde) } : undefined}
                          speler={x.speler?.ingediend ? { a: x.speler.antwoorden, profiel: profielVan(x.speler, x.ronde) } : undefined}
                          inst={inst}
                          trainerNaam={x.trainer?.ingevuld_door}
                        />
                      )}
                      {x.keeperstrainer?.ingediend && (
                        <div className="grid gap-2">
                          <h4 className="font-display text-base font-bold uppercase">
                            Keeperstrainer{x.keeperstrainer.ingevuld_door ? `: ${x.keeperstrainer.ingevuld_door}` : ""}
                          </h4>
                          <Verslag rol="trainer" profiel={profielVan(x.keeperstrainer, x.ronde)} inst={inst} a={x.keeperstrainer.antwoorden} />
                        </div>
                      )}
                      {x.alleOuders
                        .filter((e) => e.ingediend)
                        .map((e) => (
                          <div key={e.id} className="grid gap-2">
                            <h4 className="font-display text-base font-bold uppercase">
                              {e.ouder ? `Ouder apart: ${naamVanOuder(s, e.ouder)}` : `Ouders${e.ingevuld_door ? `: ${e.ingevuld_door}` : ""}`}
                            </h4>
                            <Verslag rol="ouders" profiel={profielVan(e, x.ronde)} inst={inst} a={e.antwoorden} vertrouwelijk={coordinatorZicht} />
                          </div>
                        ))}
                    </div>
                  </details>
                );
              })}
            </div>
          </div>
        )}
      </Kaart>
    </div>
  );
}
