import Link from "next/link";
import { db } from "@/lib/supabase";
import { magMailen, magPloeg } from "@/lib/jeugd/toegang";
import { mailsVanRonde, mailsVandaag, planVoorPloeg, type MailRij, type PloegPlan } from "@/lib/jeugd/clubmail-versturen";
import { MAILS_PER_DAG, maakClubMail, type ClubMailPlan } from "@/lib/jeugd/clubmail";
import { SPELER_VELDEN, metContacten, siteFoto, type Speler } from "@/lib/jeugd/gegevens";
import {
  evaluatiesVanRonde,
  gesprekVoor,
  groepeer,
  isKeeper,
  isOpen,
  oudersGesprek,
  oudersStatus,
  status,
  vandaag,
  zorgVoorEvaluaties,
  type Evaluatie,
  type PerRol,
} from "@/lib/jeugd/evaluatie";
import { naamVanOuder } from "@/lib/jeugd/apart";
import { KEEPER_VANAF, groepVanPloeg, type Groep } from "@/lib/jeugd/vragen";
import type { Uitnodiging } from "@/lib/jeugd/uitnodiging";
import { basisUrl } from "@/lib/jeugd/url";
import { ClubMailVoorbeeld, GesprekVerplicht, HerinneringMailen, KeeperKnop, LinkKnoppen, PloegMailen, RondeAanpassen, VerwijderRonde } from "@/components/jeugd/Formulieren";
import { gesprekVerplichten, herinneringMailen, keeperZetten, ploegMailen, rondeAanpassen, rondeVerwijderen } from "../../evaluatie-acties";
import { herinneringPlan, type HerinneringOverzicht } from "@/lib/jeugd/herinnering";
import { Kaart, Portret, datumLang, tijdstip } from "../../Onderdelen";
import { Stappen, rondeVoorPagina } from "./gedeeld";
import { afsprakenVanRondes } from "@/lib/jeugd/afspraak";
import { AfspraakLabel } from "@/components/jeugd/Afspraak";

const CHIP: Record<string, { tekst: string; kleur: string }> = {
  leeg: { tekst: "Nog niet", kleur: "bg-zand-100 text-inkt-700" },
  bezig: { tekst: "Bezig", kleur: "bg-amber-50 text-amber-800" },
  ingediend: { tekst: "Ingediend", kleur: "bg-emerald-50 text-emerald-800" },
  niet: { tekst: "Niet ingevuld", kleur: "bg-zand-200 text-inkt-800" },
};

function Chip({ s, titel }: { s: keyof typeof CHIP; titel?: string | null }) {
  return (
    <span title={titel ?? undefined} className={`rounded-md px-2 py-0.5 text-xs font-medium ${CHIP[s].kleur}`}>
      {CHIP[s].tekst}
    </span>
  );
}

export default async function RondePagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { ik, r, ploegen, kort, zichtbaar, beheer } = await rondeVoorPagina(id);
  const keuzePloegen = ploegen.filter((p) => ik.beheerder || magPloeg(ik, p.id)).map((p) => ({ id: p.id, kort: p.kort }));

  if (r.status === "concept") {
    return (
      <div className="grid max-w-3xl gap-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-2">
            <Link href="/spelers/evaluaties" className="text-sm text-inkt-600 hover:text-primary-700">← Evaluaties</Link>
            <h1 className="font-display text-3xl font-bold uppercase">{r.naam}</h1>
            <Stappen id={id} stap={1} />
          </div>
          {beheer && <VerwijderRonde actie={rondeVerwijderen} id={id} metAntwoorden={false} />}
        </div>
        <Kaart titel="Ploeg en datum">
          <RondeAanpassen actie={rondeAanpassen} id={id} naam={r.naam} tot={r.open_tot} ploegen={keuzePloegen} gekozen={r.ploegen} gesprek={r.gesprek} concept />
        </Kaart>
        <div className="flex flex-wrap gap-3">
          <Link href={`/spelers/evaluaties/${id}/vragen`} className="rounded-lg bg-primary-700 px-4 py-2.5 text-sm font-semibold text-white">
            Verder: vragen
          </Link>
        </div>
      </div>
    );
  }

  // Spelers die sinds het online zetten in Spond bijkwamen, krijgen nu ook hun links.
  if (isOpen(r)) await zorgVoorEvaluaties(r);
  const [evals, { data: spelersData }, basis] = await Promise.all([
    evaluatiesVanRonde(id),
    db()
      .from("jeugd_spelers")
      .select(SPELER_VELDEN)
      .overlaps("ploegen", zichtbaar)
      .range(0, 4999),
    basisUrl(),
  ]);
  const spelers = new Map((spelersData ?? []).map((rij) => { const s = metContacten(rij); return [s.id, s] as const; }));
  const perSpeler = groepeer(evals);
  const open = isOpen(r);
  const tot = datumLang(r.open_tot);
  const heeftAntwoorden = evals.some((e) => status(e) !== "leeg");

  // Versturen via info@kwslinkhout.be: enkel coördinator, bestuur en beheerder.
  const mailPloegen = open ? zichtbaar.filter((p) => magMailen(ik, p)) : [];
  const [mails, vandaagVerstuurd, afspraken] = await Promise.all([
    mailsVanRonde(id),
    mailPloegen.length ? mailsVandaag() : Promise.resolve(0),
    afsprakenVanRondes([id]),
  ]);
  const vrij = Math.max(0, MAILS_PER_DAG - vandaagVerstuurd);
  const [plannen, herinneringen] = await Promise.all([
    Promise.all(mailPloegen.map(async (p) => [p, await planVoorPloeg(r, p, kort.get(p), basis, mails)] as const)).then((x) => new Map<string, PloegPlan>(x)),
    Promise.all(mailPloegen.map(async (p) => [p, await herinneringPlan(r, p, kort.get(p), basis)] as const)).then((x) => new Map<string, HerinneringOverzicht>(x)),
  ]);
  const gemaild = new Map<string, MailRij[]>();
  for (const m of mails) if (m.status === "verstuurd") gemaild.set(m.speler_id, [...(gemaild.get(m.speler_id) ?? []), m]);
  /** Drie soorten mail als voorbeeld, met de gegevens van een echte speler van de ploeg. */
  const clubVoorbeelden = (plan: PloegPlan | undefined, ploegNaam: string) => {
    if (!plan) return [];
    const soorten: [string, (m: ClubMailPlan) => boolean][] = [
      ["Aan de ouders (beide links)", (m) => Boolean(m.links.speler && m.links.ouders)],
      ["Aan de speler zelf", (m) => Boolean(m.links.speler && !m.links.ouders)],
      ["Aan de ouders (enkel hun vragen)", (m) => Boolean(m.links.ouders && !m.links.speler)],
    ];
    return soorten.flatMap(([label, past]) => {
      const m = plan.mails.find(past);
      if (!m) return [];
      const x = maakClubMail(m, { ploeg: ploegNaam, ronde: r.naam, tot, basis, vertrouwelijk: true });
      return [{ label, onderwerp: x.onderwerp, html: x.html }];
    });
  };

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <Link href="/spelers/evaluaties" className="text-sm text-inkt-600 hover:text-primary-700">← Evaluaties</Link>
          <h1 className="font-display text-3xl font-bold uppercase">{r.naam}</h1>
          <p className="text-sm text-inkt-700">
            {open ? <>Open tot en met {tot}</> : r.open_tot < vandaag() ? <>Afgesloten op {tot}</> : <>Online</>}
            {r.aangemaakt_door && <> · opgemaakt door {r.aangemaakt_door}</>}
            {r.gesprek === "iedereen" ? <> · gesprek met elke speler</> : <> · gesprek enkel op vraag</>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/spelers/evaluaties/${id}/overzicht`}
            className="rounded-lg border border-zand-200 bg-white px-4 py-2.5 text-sm font-semibold text-inkt-900 hover:border-inkt-600"
          >
            Vragen bekijken
          </Link>
          {beheer && <VerwijderRonde actie={rondeVerwijderen} id={id} metAntwoorden={heeftAntwoorden} />}
        </div>
      </div>

      {zichtbaar.map((ploegId) => {
        const rijen = [...perSpeler.entries()]
          .filter(([, v]) => (v.trainer ?? v.speler ?? v.ouders)?.ploeg_id === ploegId)
          .map(([sid, v]) => ({ s: spelers.get(sid), v }))
          .filter((x): x is { s: Speler; v: PerRol } => Boolean(x.s))
          .sort((a, b) => `${a.s.voornaam} ${a.s.achternaam}`.localeCompare(`${b.s.voornaam} ${b.s.achternaam}`, "nl"));
        const klaar = (rol: Evaluatie["rol"]) =>
          rijen.filter((x) => (rol === "ouders" ? oudersStatus(x.v.alleOuders) === "ingediend" : x.v[rol]?.ingediend || x.v[rol]?.niet_ingevuld_op)).length;
        const opVraag = r.gesprek === "op_vraag";
        const oudersWillen = (v: PerRol) => oudersGesprek(v.alleOuders).wil;
        const gesprekken = rijen.filter(({ s, v }) => gesprekVoor(r, s.id) === "verplicht" || oudersWillen(v)).length;
        const ploegNaam = kort.get(ploegId) ?? "Ploeg";
        const ploegGroep = groepVanPloeg(kort.get(ploegId));
        const uitnodiging = (rol: Uitnodiging["rol"], spelerId: string, voornaam: string, token: string, groep: Groep): Uitnodiging => ({
          rol,
          groep,
          voornaam,
          ploeg: ploegNaam,
          ronde: r.naam,
          tot,
          trainer: ik.naam,
          link: `${basis}/evaluatie/${token}`,
          basis,
          // Het vak enkel voor de coördinator staat altijd in de vragen voor de ouders.
          vertrouwelijk: true,
          gesprek: gesprekVoor(r, spelerId),
        });
        const plan = plannen.get(ploegId);
        const herinnering = herinneringen.get(ploegId);
        const zonderAdres = new Set(plan?.zonderAdres ?? []);

        return (
          <Kaart
            key={ploegId}
            titel={kort.get(ploegId) ?? "Ploeg"}
            rechts={
              <span className="text-sm tabular-nums text-inkt-600">
                trainer {klaar("trainer")}/{rijen.length} · speler {klaar("speler")}/{rijen.length} · ouders {klaar("ouders")}/{rijen.length}
                {opVraag && <> · {gesprekken} {gesprekken === 1 ? "gesprek" : "gesprekken"}</>}
              </span>
            }
          >
            {open && !plan && (
              <p className="text-sm text-inkt-700">
                De spelers en ouders krijgen hun link per mail van info@kwslinkhout.be, verstuurd door de jeugdcoördinator. Jij vult per speler je eigen
                evaluatie in met de knop Invullen.
              </p>
            )}
            {open && plan && (
              <>
                <PloegMailen actie={ploegMailen} ronde={id} ploeg={ploegId} ploegNaam={ploegNaam} aantal={plan.mails.length} vrij={vrij} perDag={MAILS_PER_DAG} />
                {plan.zonderAdres.length > 0 && (
                  <p className="text-sm text-amber-900">
                    Zonder mailadres in Spond: {plan.zonderAdres.join(", ")}. Voeg een contact toe op de fiche of stuur hun link met de knoppen hieronder.
                  </p>
                )}
                <ClubMailVoorbeeld mails={clubVoorbeelden(plan, ploegNaam)} />
                {herinnering && herinnering.uitgenodigd > 0 && (
                  <HerinneringMailen
                    actie={herinneringMailen}
                    ronde={id}
                    ploeg={ploegId}
                    ploegNaam={ploegNaam}
                    aantal={herinnering.mails.length}
                    netHerinnerd={herinnering.netHerinnerd}
                    laatste={herinnering.laatste ? tijdstip(herinnering.laatste) : null}
                    vrij={vrij}
                  />
                )}
              </>
            )}
            <ul className="grid divide-y divide-zand-100">
              {rijen.map(({ s, v }) => {
                const naam = `${s.voornaam} ${s.achternaam}`;
                const groep = (v.speler ?? v.trainer ?? v.ouders)?.groep ?? ploegGroep;
                const oud = groep === "oud";
                const ouders = s.ouders.map((o) => ({ naam: o.naam || "ouder", gsm: o.gsm, email: o.email }));
                const spelerOntvangers = oud && (s.gsm || s.email) ? [{ naam: s.voornaam, gsm: s.gsm, email: s.email }] : ouders;
                return (
                  <li key={s.id} className="grid gap-3 py-3 lg:grid-cols-[13rem_12rem_minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
                    <div className="grid gap-1">
                      <Link href={`/spelers/speler/${s.id}`} className="flex items-center gap-3 font-medium hover:text-primary-700">
                        <Portret foto={siteFoto(s)} naam={naam} grootte={36} />
                        {naam}
                      </Link>
                      {gemaild.has(s.id) ? (
                        <span className="text-xs text-emerald-800">
                          Gemaild op {tijdstip(gemaild.get(s.id)![0].aangemaakt)} ({gemaild.get(s.id)!.length} {gemaild.get(s.id)!.length === 1 ? "adres" : "adressen"})
                        </span>
                      ) : zonderAdres.has(naam) ? (
                        <span className="text-xs text-amber-800">Geen mailadres</span>
                      ) : open ? (
                        <span className="text-xs text-inkt-500">Nog niet gemaild</span>
                      ) : null}
                    </div>
                    <div className="grid gap-1">
                      <span className="text-xs text-inkt-600">Trainer</span>
                      <span className="flex flex-wrap items-center gap-2">
                        <Chip s={status(v.trainer)} titel={v.trainer?.niet_ingevuld_reden} />
                        {v.trainer?.niet_ingevuld_reden && <span className="text-xs text-inkt-600">{v.trainer.niet_ingevuld_reden}</span>}
                        {!v.trainer?.besproken_op && afspraken.has(`${id}|${s.id}`) && (
                          <Link href={`/spelers/evaluaties/${id}/speler/${s.id}#gesprek`} title="Gesprek met de ouders">
                            <AfspraakLabel a={afspraken.get(`${id}|${s.id}`)!} />
                          </Link>
                        )}
                        {v.trainer?.vrijgegeven && (
                          <span className="rounded-md bg-inkt-900 px-2 py-0.5 text-xs text-white">{v.trainer.besproken_op ? "Besproken" : "Verslag gedeeld"}</span>
                        )}
                        <Link
                          href={`/spelers/evaluaties/${id}/speler/${s.id}`}
                          className="rounded-md bg-primary-700 px-2 py-1 text-xs font-semibold text-white hover:bg-primary-800"
                        >
                          {status(v.trainer) === "leeg" ? "Invullen" : "Openen"}
                        </Link>
                      </span>
                      <span className="flex flex-wrap gap-1.5">
                        {opVraag && (
                          <GesprekVerplicht actie={gesprekVerplichten} ronde={id} speler={s.id} aan={gesprekVoor(r, s.id) === "verplicht"} />
                        )}
                        {(v.trainer?.u ?? 13) >= KEEPER_VANAF && (
                          <KeeperKnop actie={keeperZetten} ronde={id} speler={s.id} aan={isKeeper(r, s.id)} />
                        )}
                      </span>
                    </div>
                    <div className="grid gap-1">
                      <span className="flex items-center gap-2 text-xs text-inkt-600">
                        Speler <Chip s={status(v.speler)} />
                      </span>
                      {open && plan && zonderAdres.has(naam) && v.speler?.token && (
                        <LinkKnoppen
                          link={`${basis}/evaluatie/${v.speler.token}`}
                          bericht={
                            oud
                              ? `Dag ${s.voornaam}, hier is je evaluatie van KWS Linkhout. Vul ze in tegen ${tot}:`
                              : `Dag, hier is de evaluatie die ${s.voornaam} zelf invult, gerust samen met jou. Graag tegen ${tot}:`
                          }
                          ontvangers={spelerOntvangers}
                          uitnodiging={uitnodiging("speler", s.id, s.voornaam, v.speler.token, groep)}
                        />
                      )}
                    </div>
                    <div className="grid gap-1">
                      {v.alleOuders.length > 1 ? (
                        <>
                          <span className="text-xs text-inkt-600">Ouders, apart</span>
                          {v.alleOuders.map((e) => (
                            <span key={e.id} className="flex flex-wrap items-center gap-2 text-xs text-inkt-700">
                              {naamVanOuder(s, e.ouder)} <Chip s={status(e)} />
                              {opVraag && e.ingediend && e.antwoorden?.gesprek && <GesprekLabel wil={Boolean(e.antwoorden.gesprek.wil)} />}
                            </span>
                          ))}
                        </>
                      ) : (
                        <span className="flex items-center gap-2 text-xs text-inkt-600">
                          Ouders <Chip s={status(v.ouders)} />
                          {opVraag && v.ouders?.ingediend && v.ouders.antwoorden?.gesprek && <GesprekLabel wil={Boolean(v.ouders.antwoorden.gesprek.wil)} />}
                        </span>
                      )}
                      {open && plan && zonderAdres.has(naam) && v.alleOuders.length === 1 && v.ouders?.token && (
                        <LinkKnoppen
                          link={`${basis}/evaluatie/${v.ouders.token}`}
                          bericht={`Dag, hier zijn de vragen voor de ouders bij de evaluatie van ${s.voornaam} bij KWS Linkhout. Graag invullen tegen ${tot}:`}
                          ontvangers={ouders}
                          uitnodiging={uitnodiging("ouders", s.id, s.voornaam, v.ouders.token, groep)}
                        />
                      )}

                    </div>
                  </li>
                );
              })}
            </ul>
          </Kaart>
        );
      })}

      {beheer && (
        <Kaart titel="Instellingen">
          <RondeAanpassen
            actie={rondeAanpassen}
            id={id}
            naam={r.naam}
            tot={r.open_tot}
            ploegen={keuzePloegen}
            gekozen={r.ploegen}
            gesprek={r.gesprek}
            concept={false}
          />
        </Kaart>
      )}
    </div>
  );
}

function GesprekLabel({ wil }: { wil: boolean }) {
  return (
    <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${wil ? "bg-amber-100 text-amber-900" : "bg-zand-100 text-inkt-700"}`}>
      {wil ? "Willen gesprek" : "Geen gesprek nodig"}
    </span>
  );
}
