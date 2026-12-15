import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Camera, CheckCircle2, ChevronRight, ClipboardCheck, Dumbbell } from "lucide-react";
import { mijnSpeler, vereisAccount } from "@/lib/mijn-kws/toegang";
import { isNieuw, overzicht } from "@/lib/mijn-kws/gegevens";
import { krachtGekoppeld } from "@/lib/mijn-kws/kracht";
import { stabiliteitAdres } from "@/lib/mijn-kws/tegels";
import { aandacht as leesAandacht, aanwezigheid, periodes, positieVan, recenteActiviteiten, rugnummerVan, siteFoto, stafVanPloeg } from "@/lib/jeugd/gegevens";
import { instellingen, profielVan } from "@/lib/jeugd/evaluatie";
import { Verslag } from "@/components/jeugd/Verslag";
import { Evolutie, Vergelijking, domeinScores } from "@/components/jeugd/Grafieken";
import { Balk, Portret } from "@/app/spelers/Onderdelen";
import { Blok, Ring, datum, datumKort } from "../../Onderdelen";
import { alKlaar } from "@/lib/beelden";
import { wedstrijdBron } from "@/lib/mijn-kws/wedstrijden";
import { WedstrijdenBlok } from "../../Wedstrijden";
import { gesprekkenVan } from "@/lib/mijn-kws/gesprek";
import { Berichten } from "@/components/jeugd/Berichten";
import { BerichtFormulier } from "../../Gesprek";
import { ongevallenVan } from "@/lib/mijn-kws/ongeval";
import { KANALEN } from "@/lib/toestemming/velden";
import { KORT, standPerKanaal } from "@/lib/jeugd/toestemming";
import { OngevallenBlok } from "../../OngevallenBlok";
import { MutualiteitBlok } from "../../MutualiteitBlok";
import { laatsteAfspraak } from "@/lib/jeugd/afspraak";
import { gekozenMoment, momentLang, nuInBelgie } from "@/lib/jeugd/afspraak-tekst";
import { MomentKiezen } from "@/components/jeugd/Afspraak";
import { afspraakKiezen } from "@/app/spelers/afspraak-acties";
import { oudersApartAanzetten } from "../../acties";
import { OudersApartKnop } from "../../OudersApart";
import { AandachtInvullen } from "../../Aandacht";
import { gesprekVan, zichtbaarVoor } from "@/lib/jeugd/trainerbericht";
import { trainersVan } from "@/lib/jeugd/meldingen";
import { TrainerGesprek } from "@/components/jeugd/TrainerGesprek";
import { isApart, ouderAdressen } from "@/lib/jeugd/apart";

const STATUS: Record<string, { tekst: string; kleur: string }> = {
  komt: { tekst: "Aanwezig", kleur: "bg-emerald-50 text-emerald-800" },
  komt_niet: { tekst: "Afgemeld", kleur: "bg-primary-50 text-primary-800" },
  geen_antwoord: { tekst: "Geen antwoord", kleur: "bg-zand-100 text-inkt-700" },
};
const SOORT: Record<string, string> = { training: "Training", wedstrijd: "Wedstrijd", activiteit: "Activiteit" };

// Spond-beheerrollen zeggen ouders en spelers niets; enkel de rol op het veld tonen.
const BEHEERROLLEN = /^(administrator|admin|groepsmanager|group manager)$/i;
const rollenVoorOuders = (rollen: string[]) => rollen.filter((r) => !BEHEERROLLEN.test(r.trim()));

export default async function SpelerProfiel({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ik = await vereisAccount();
  const m = await mijnSpeler(ik, id);
  if (!m) notFound();
  const s = m.speler;
  const lijst = periodes();
  const [o, perPeriode, recent, staf, wedstrijden, gesprekken, ongevallen, afspraak, aandacht, trainerGesprek, trainerAccounts] = await Promise.all([
    overzicht(m, ik.email),
    Promise.all(lijst.map((p) => aanwezigheid(p.van, p.tot, [s.id]).then((x) => x.get(s.id)))),
    recenteActiviteiten(s.id, 10),
    Promise.all(m.ploegen.map((p) => stafVanPloeg(p.id))).then((l) => l.flat()),
    wedstrijdBron(m),
    gesprekkenVan(m, ik.email),
    ongevallenVan(s.id),
    laatsteAfspraak(s.id),
    // De aandachtspunten zijn gezondheidsgegevens: enkel voor de ouders, niet voor de speler.
    m.rol === "ouder" ? leesAandacht(s.id) : Promise.resolve(null),
    gesprekVan(s.id).then((l) => zichtbaarVoor(m.rol === "speler" ? "speler" : "ouders", l, isApart(s) ? ik.email : null)),
    trainersVan(s.ploegen),
  ]);
  // Het gesprek met de trainer: tonen tot een dag na het afgesproken moment.
  const afgesproken = afspraak ? gekozenMoment(afspraak) : null;
  const gisteren = new Date(Date.parse(`${nuInBelgie()}:00Z`) - 864e5).toISOString().slice(0, 16);
  const toonAfspraak = afspraak && (!afgesproken || afgesproken.op > gisteren) && (m.rol === "ouder" || afgesproken);
  const mijnNaam = s.ouders.find((x) => x.email?.trim().toLowerCase() === ik.email)?.naam ?? "";
  const naam = `${s.voornaam} ${s.achternaam}`;
  const foto = siteFoto(s);
  const nr = rugnummerVan(s);
  const pos = positieVan(s);
  const jij = m.rol === "speler";
  // Het clubaccount zelf (KWS Linkhout, KWS Sync) is geen trainer.
  const trainers = [...new Map(staf.filter((x) => !/^kws\b/i.test(x.naam.trim())).map((x) => [x.naam, x])).values()];
  const punten = [...o.verslagen].reverse().map((v) => ({ ronde: v.ronde.naam, trainer: domeinScores(v.trainer.antwoorden), speler: {} }));

  return (
    <div className="grid grid-cols-1 gap-6">
      <Link href="/mijn-kws" className="flex w-fit items-center gap-1.5 text-sm font-medium text-inkt-600 hover:text-primary-700">
        <ArrowLeft className="h-4 w-4" /> Mijn KWS
      </Link>

      <section className="relative isolate overflow-hidden rounded-3xl bg-inkt-900 p-6 text-white shadow-opgetild sm:p-8">
        <div aria-hidden className="absolute inset-y-0 right-[-5rem] -z-10 w-56 skew-x-[-24deg] bg-primary-700 sm:right-10" />
        <div aria-hidden className="absolute inset-y-0 right-[-10rem] -z-10 w-14 skew-x-[-24deg] bg-primary-700 sm:right-[-1rem]" />
        <div className="flex flex-wrap items-center gap-5">
          {foto ? (
            <Image src={foto.groot} unoptimized={alKlaar(foto.groot)} alt="" width={120} height={120} className="h-28 w-28 rounded-2xl bg-inkt-800 object-cover ring-2 ring-white/15" />
          ) : (
            <span className="rounded-2xl ring-2 ring-white/15">
              <Portret foto={null} naam={naam} grootte={112} />
            </span>
          )}
          <div className="grid min-w-0 gap-1.5">
            <h1 className="font-display text-3xl font-bold uppercase leading-none break-words sm:text-4xl">{naam}</h1>
            <p className="text-white/70">
              {m.ploegen.map((p) => p.kort).join(", ")}
              {nr !== undefined && <> · nr. {nr}</>}
              {pos && <> · {pos}</>}
            </p>
          </div>
        </div>
        <div className="mt-6 grid max-w-md grid-cols-2 gap-4">
          <Ring procent={o.training} label="trainingen dit seizoen" licht />
          <Ring procent={o.wedstrijd} label="wedstrijden dit seizoen" licht />
        </div>
      </section>

      {o.open.length > 0 && (
        <div className="grid gap-3">
          {o.open.map((x) => (
            <Link
              key={`${x.ronde.id}-${x.voor}`}
              href={x.href}
              className={`flex items-center gap-4 rounded-2xl p-5 shadow-blad transition hover:-translate-y-0.5 ${x.ingediend ? "border border-emerald-200 bg-emerald-50" : x.meekijken ? "border border-zand-200 bg-white" : "bg-primary-700 text-white"}`}
            >
              {x.ingediend ? <CheckCircle2 className="h-8 w-8 shrink-0 text-emerald-700" /> : <ClipboardCheck className={`h-8 w-8 shrink-0 ${x.meekijken ? "text-inkt-600" : ""}`} />}
              <span className="grid gap-0.5">
                <span className="font-display text-lg font-bold uppercase">
                  {x.ronde.naam}
                  {!jij && <> · {x.voor === "speler" ? `evaluatie van ${s.voornaam}` : "vragen voor de ouders"}</>}
                </span>
                <span className={x.ingediend ? "text-sm text-emerald-900" : x.meekijken ? "text-sm text-inkt-700" : "text-sm text-white/85"}>
                  {x.meekijken
                    ? x.ingediend
                      ? `${s.voornaam} vulde deze zelf in. Je kunt meekijken.`
                      : `${s.voornaam} vult deze zelf in, uiterlijk op ${datum(x.ronde.open_tot)}. Je kunt meekijken.`
                    : x.ingediend
                    ? "Ingevuld, bedankt! Je kunt je antwoorden nog bekijken of aanpassen zolang de evaluatie open staat."
                    : jij
                      ? `Vul je evaluatie in, uiterlijk op ${datum(x.ronde.open_tot)}.`
                      : x.voor === "speler"
                        ? `Vul deze samen met ${s.voornaam} in, uiterlijk op ${datum(x.ronde.open_tot)}.`
                        : `Vul de vragen voor de ouders in, uiterlijk op ${datum(x.ronde.open_tot)}.`}
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}

      {m.rol === "ouder" && ouderAdressen(s).length >= 2 && (
        <div className="rounded-2xl border border-zand-200 bg-white p-4">
          {s.ouders_apart ? (
            <p className="text-sm text-inkt-700">
              Jullie vullen de vragen voor de ouders elk apart in. Wat jij invult en de berichten die je met de club uitwisselt, ziet de andere ouder
              niet.
            </p>
          ) : (
            <OudersApartKnop actie={oudersApartAanzetten} speler={s.id} voornaam={s.voornaam} />
          )}
        </div>
      )}

      {toonAfspraak && afspraak && (
        <section id="afspraak" className="scroll-mt-24">
          <Blok titel="Gesprek met de trainer">
            {m.rol === "ouder" ? (
              <div className="grid gap-3">
                <p className="text-sm text-inkt-700">
                  {afgesproken
                    ? `Afgesproken met ${afspraak.trainer_naam ?? "de trainer"}:`
                    : `${afspraak.trainer_naam ?? "De trainer"} praat graag even met jullie over ${s.voornaam}. ${afspraak.momenten.length > 1 ? "Kies het moment dat jullie het best past." : "Laat weten of dit moment past."}`}
                </p>
                <MomentKiezen
                  actie={afspraakKiezen}
                  verborgen={{ speler: s.id, ronde: afspraak.ronde_id }}
                  a={afspraak}
                  trainer={afspraak.trainer_naam ?? "de trainer"}
                  door={afspraak.gekozen_door ?? mijnNaam}
                  agendaLink={`/mijn-kws/speler/${s.id}/agenda`}
                />
              </div>
            ) : (
              afgesproken && (
                <p className="text-sm text-inkt-800">
                  Je trainer spreekt met je ouders af op <strong>{momentLang(afgesproken.op)}</strong> ({afgesproken.waar}).
                </p>
              )
            )}
          </Blok>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          <WedstrijdenBlok bron={wedstrijden} />

          <Blok titel="Aanwezigheid" rechts={<span className="text-xs text-inkt-600">volgens Spond</span>}>
            <div className="grid gap-5 sm:grid-cols-3">
              {lijst.map((p, i) => (
                <div key={p.sleutel} className="grid content-start gap-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-inkt-600">{p.naam}</h3>
                  <Balk label="Trainingen" telling={perPeriode[i]?.training} />
                  <Balk label="Wedstrijden" telling={perPeriode[i]?.wedstrijd} />
                </div>
              ))}
            </div>
          </Blok>

          <Blok titel="Laatste activiteiten">
            {recent.length === 0 ? (
              <p className="text-sm text-inkt-600">Nog geen activiteiten.</p>
            ) : (
              <ul className="grid grid-cols-1 divide-y divide-zand-100">
                {recent.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="w-14 shrink-0 tabular-nums text-inkt-600">{datumKort(a.start)}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {SOORT[a.soort]}
                      {a.soort === "wedstrijd" && a.tegenstander ? <span className="text-inkt-600"> tegen {a.tegenstander}</span> : null}
                    </span>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS[a.status].kleur}`}>{STATUS[a.status].tekst}</span>
                  </li>
                ))}
              </ul>
            )}
          </Blok>
        </div>

        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          <Blok titel="Toestemming foto's">
            {o.toestemming ? (
              <>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <p className="text-sm text-inkt-700">
                  Ingevuld{o.toestemming.ondertekend_door.length ? ` door ${o.toestemming.ondertekend_door.join(" en ")}` : ""} voor seizoen{" "}
                  {o.toestemming.seizoen}. Iets wijzigen of intrekken? Vul het formulier opnieuw in of mail naar info@kwslinkhout.be.
                </p>
              </div>
              {(() => {
                const stand = standPerKanaal(o.toestemming);
                const gekend = KANALEN.filter((k) => stand[k.id] === "ja" || stand[k.id] === "nee");
                if (!o.toestemming.keuzes)
                  return <p className="text-sm text-inkt-600">De club neemt je keuzes nog over van het papieren formulier.</p>;
                return (
                  <ul className="grid gap-1.5">
                    {gekend.map((k) => (
                      <li key={k.id} className="flex items-start gap-2 text-sm">
                        <span
                          className={`mt-px inline-grid h-5 w-5 shrink-0 place-items-center rounded-md text-xs font-bold ${stand[k.id] === "ja" ? "bg-emerald-100 text-emerald-800" : "bg-primary-100 text-primary-800"}`}
                        >
                          {stand[k.id] === "ja" ? "✓" : "✕"}
                        </span>
                        <span className={stand[k.id] === "nee" ? "text-inkt-600" : ""}>
                          {KORT[k.id]?.titel ?? k.id}
                          <span className="sr-only">: {stand[k.id] === "ja" ? "ja" : "nee"}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                );
              })()}
              </>
            ) : (
              <div className="flex items-start gap-3">
                <Camera className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <p className="text-sm text-inkt-700">
                  Nog niet ingevuld. Zonder toestemming gebruikt de club geen foto&apos;s of filmpjes van {s.voornaam}.
                </p>
              </div>
            )}
            <Link
              href={o.toestemmingLink}
              className="w-fit rounded-xl bg-inkt-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-700"
            >
              {o.toestemming ? "Opnieuw invullen" : "Formulier invullen"}
            </Link>
          </Blok>

          {m.rol === "ouder" && (
            <section id="aandacht" className="scroll-mt-24">
              <Blok
                titel="Aandachtspunten"
                rechts={aandacht ? <span className="text-xs text-inkt-600">{aandacht.gewijzigd_door}, {datumKort(aandacht.gewijzigd)}</span> : undefined}
              >
                <AandachtInvullen
                  spelerId={s.id}
                  voornaam={s.voornaam}
                  waarden={aandacht}
                  naam={mijnNaam}
                />
              </Blok>
            </section>
          )}

          <MutualiteitBlok speler={s} />

          {krachtGekoppeld() && (
            <Blok titel="Stabiliteitstraining">
              <div className="flex items-start gap-3">
                <Dumbbell className="mt-0.5 h-5 w-5 shrink-0 text-primary-700" />
                <p className="text-sm text-inkt-700">
                  {jij
                    ? "Het schema van je trainer: oefeningen afvinken en je voortgang volgen. Je bent er meteen aangemeld."
                    : `Het schema van de trainer voor ${s.voornaam}: oefeningen afvinken en de voortgang volgen. ${s.voornaam} is er meteen aangemeld.`}
                </p>
              </div>
              <a
                href={stabiliteitAdres(m)}
                target="_blank"
                rel="noopener"
                className="flex w-fit items-center gap-1.5 rounded-xl bg-inkt-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-700"
              >
                Open het schema <ArrowUpRight className="h-4 w-4" />
              </a>
            </Blok>
          )}

          {trainers.length > 0 && (
            <Blok titel={jij ? "Je trainers" : "De trainers"}>
              <ul className="grid gap-2 text-sm">
                {trainers.map((t) => (
                  <li key={t.naam} className="flex items-center gap-3">
                    <Portret foto={null} naam={t.naam} grootte={36} />
                    <span className="grid leading-tight">
                      <span className="font-medium">{t.naam}</span>
                      {rollenVoorOuders(t.rollen).length > 0 && (
                        <span className="text-xs text-inkt-600">{rollenVoorOuders(t.rollen).join(", ")}</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </Blok>
          )}
        </div>
      </div>

      <OngevallenBlok spelerId={s.id} voornaam={s.voornaam} jij={jij} ongevallen={ongevallen} />

      {(trainerGesprek.length > 0 || trainerAccounts.length > 0) && (
        <section id="trainer" className="scroll-mt-24">
          <Blok titel={jij ? "Berichten met je trainer" : "Berichten met de trainer"}>
            <p className="text-sm text-inkt-700">
              {jij
                ? "Berichten tussen jou en de trainers. Je ouders kunnen dit gesprek ook lezen."
                : `Berichten tussen de trainers en jullie over ${s.voornaam}. De jeugdcoördinator leest mee.`}{" "}
              Een nieuw bericht van de trainer krijg je ook per mail.
            </p>
            {trainerGesprek.length > 0 && <TrainerGesprek berichten={trainerGesprek} kant={jij ? "speler" : "ouders"} voornaam={s.voornaam} />}
            <BerichtFormulier
              spelerId={s.id}
              naarTrainer
              knop={trainerGesprek.some((b) => b.van === "trainer") ? "Antwoorden" : "Stuur de trainer een bericht"}
            />
          </Blok>
        </section>
      )}

      <section id="gesprek" className="scroll-mt-24">
        <Blok titel="Gesprek met de jeugdcoördinator">
          <p className="text-sm text-inkt-700">
            {jij ? "Een vraag of iets dat je liever niet in de groep zet?" : `Een vraag of een bezorgdheid over ${s.voornaam}?`} Schrijf de
            jeugdcoördinator. Dit lezen enkel de jeugdcoördinatoren en het bestuur, de trainer niet. Het antwoord krijg je per mail en vind je
            hier terug.
          </p>
          {gesprekken.eigen.length > 0 && <Berichten berichten={gesprekken.eigen} voorOuders metNaam />}
          <BerichtFormulier
            spelerId={s.id}
            knop={gesprekken.eigen.length ? "Nog een bericht sturen" : "Stuur een bericht"}
          />
          {gesprekken.opmerkingen.length > 0 && (
            <div className="grid gap-4 border-t border-zand-200 pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-inkt-600">Je opmerkingen bij de evaluaties</h3>
              {gesprekken.opmerkingen.map((g) => (
                <div key={g.evaluatieId} className="grid gap-2">
                  <p className="text-xs text-inkt-600">
                    {g.ronde}
                    {g.ingediend && <> · {datum(g.ingediend)}</>}
                  </p>
                  <p className="whitespace-pre-wrap border-l-4 border-primary-600 pl-3 text-[15px] leading-relaxed text-inkt-900">{g.opmerking}</p>
                  <Berichten berichten={g.berichten} voorOuders metNaam />
                  {g.berichten.some((b) => b.van === "club") && <BerichtFormulier spelerId={s.id} evaluatieId={g.evaluatieId} knop="Reageren" />}
                </div>
              ))}
            </div>
          )}
        </Blok>
      </section>

      {o.ingevuld.length > 0 && (
        <Blok titel={jij ? "Je ingevulde evaluaties" : "Jullie ingevulde evaluaties"}>
          <p className="text-sm text-inkt-700">
            Deze evaluaties zijn afgesloten. Je kunt je antwoorden nog altijd bekijken, maar niet meer aanpassen.
          </p>
          <ul className="grid gap-2">
            {o.ingevuld.map((x) => (
              <li key={`${x.ronde.id}-${x.voor}`}>
                <Link
                  href={x.href}
                  className="flex items-center gap-3 rounded-xl border border-zand-200 px-4 py-3 transition hover:border-inkt-600"
                >
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
                  <span className="grid gap-0.5">
                    <span className="font-display text-base font-bold uppercase leading-tight">{x.ronde.naam}</span>
                    <span className="text-xs text-inkt-600">
                      {!jij && <>{x.voor === "speler" ? `Evaluatie van ${s.voornaam}` : "Vragen voor de ouders"} · </>}
                      Afgesloten op {datum(x.ronde.open_tot)}
                    </span>
                  </span>
                  <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-inkt-600" />
                </Link>
              </li>
            ))}
          </ul>
        </Blok>
      )}

      <Blok titel="Verslagen van de trainer">
        {o.verslagen.length === 0 ? (
          <p className="text-sm text-inkt-700">
            Nog geen verslag. Na een evaluatie bespreekt de trainer de resultaten; daarna verschijnt het verslag hier.
          </p>
        ) : (
          <div className="grid gap-5">
            {punten.length >= 2 && (
              <div className="grid gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-inkt-600">Evolutie per onderdeel</h3>
                <Evolutie punten={punten} />
              </div>
            )}
            {o.verslagen.map((v, i) => {
              const inst = instellingen(v.ronde);
              return (
                <details key={v.ronde.id} open={i === 0} className="group rounded-2xl border border-zand-200">
                  <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-4 py-3">
                    <span className="font-display text-lg font-bold uppercase">{v.ronde.naam}</span>
                    {isNieuw(v) && <span className="rounded-full bg-primary-700 px-2.5 py-0.5 text-xs font-bold text-white">Nieuw</span>}
                    {v.trainer.besproken_op && <span className="text-xs text-inkt-600">besproken op {datum(v.trainer.besproken_op)}</span>}
                  </summary>
                  <div className="grid gap-5 border-t border-zand-200 p-4">
                    <p className="text-sm text-inkt-600">Scores van 1 (moet nog veel groeien) tot 5 (uitstekend), voor de leeftijd van {s.voornaam}.</p>
                    {v.eigen ? (
                      <>
                        <Vergelijking trainer={v.trainer.antwoorden} speler={v.eigen.antwoorden} inst={inst} />
                        <Verslag rol="trainer" profiel={profielVan(v.trainer, v.ronde)} inst={inst} a={v.trainer.antwoorden} zonderScores />
                      </>
                    ) : (
                      <Verslag rol="trainer" profiel={profielVan(v.trainer, v.ronde)} inst={inst} a={v.trainer.antwoorden} />
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </Blok>
    </div>
  );
}
