import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { magEvaluatieInvullen, magMailen, magPloeg } from "@/lib/jeugd/toegang";
import { aanwezigheid, leeftijd, periodes, siteFoto, speler as leesSpeler } from "@/lib/jeugd/gegevens";
import {
  evaluatiesVanRonde,
  gesprekVoor,
  groepeer,
  heeftIets,
  oudersGesprek,
  instellingen,
  isKeeper,
  profielVan,
  vandaag,
  vorigeWerkpunten,
  zorgVoorEvaluaties,
} from "@/lib/jeugd/evaluatie";
import { EvaluatieFormulier } from "@/components/jeugd/EvaluatieFormulier";
import { Besproken, GesprekVerplicht, KeeperKnop, NietInvullen } from "@/components/jeugd/Formulieren";
import { Vergelijking } from "@/components/jeugd/Grafieken";
import { Verslag } from "@/components/jeugd/Verslag";
import { GROEP_NAAM, KEEPER_VANAF } from "@/lib/jeugd/vragen";
import { besprokenZetten, gesprekVerplichten, keeperZetten, nietInvullen, trainerBewaren } from "../../../../evaluatie-acties";
import { Balk, Kaart, Portret, tijdstip } from "../../../../Onderdelen";
import { rondeVoorPagina } from "../../gedeeld";
import { naamVanOuder } from "@/lib/jeugd/apart";
import { afspraakVan } from "@/lib/jeugd/afspraak";
import { bezetVan, blokkenVan } from "@/lib/jeugd/beschikbaarheid";
import { gekozenMoment } from "@/lib/jeugd/afspraak-tekst";
import { AfspraakStand, MomentenSchrappen, MomentenVoorstellen } from "@/components/jeugd/Afspraak";
import { afspraakSchrappen, afspraakVoorstellen } from "../../../../afspraak-acties";

export default async function TrainerInvullen({ params }: { params: Promise<{ id: string; spelerId: string }> }) {
  const { id, spelerId } = await params;
  const { ik, r, kort } = await rondeVoorPagina(id);
  if (r.status !== "verstuurd") redirect(`/spelers/evaluaties/${id}/vragen`);
  const s = await leesSpeler(spelerId);
  if (!s) notFound();

  let alle = await evaluatiesVanRonde(id);
  if (!alle.some((e) => e.speler_id === spelerId && e.rol === "trainer")) {
    await zorgVoorEvaluaties(r);
    alle = await evaluatiesVanRonde(id);
  }
  const mijn = alle.filter((e) => e.speler_id === spelerId);
  const tr = mijn.find((e) => e.rol === "trainer");
  if (!tr || !tr.ploeg_id || !magPloeg(ik, tr.ploeg_id)) notFound();
  const sp = mijn.find((e) => e.rol === "speler");
  const alleOuders = groepeer(mijn).get(spelerId)?.alleOuders ?? [];
  // "ou" telt als ingediend zodra een van de ouders indiende (bij apart invullende ouders).
  const ou = alleOuders.find((e) => e.ingediend) ?? alleOuders[0];
  const kt = mijn.find((e) => e.rol === "keeperstrainer");
  const inst = instellingen(r);
  const profiel = profielVan(tr, r);

  // Vorige en volgende speler van dezelfde ploeg, voor snel doorklikken.
  const ploegIds = alle
    .filter((e) => e.rol === "trainer" && e.ploeg_id === tr.ploeg_id)
    .map((e) => e.speler_id);
  const [seizoen] = periodes();
  const [aanw, vorige, namen, afspraak] = await Promise.all([
    aanwezigheid(seizoen.van, seizoen.tot, [spelerId]),
    vorigeWerkpunten(spelerId, r),
    Promise.all(ploegIds.map((x) => leesSpeler(x))),
    afspraakVan(id, spelerId),
  ]);
  const afgesproken = afspraak ? gekozenMoment(afspraak) : null;
  // De agenda van wie voorstelt: vrije momenten om aan te vinken.
  const [blokken, bezet] = await Promise.all([blokkenVan(ik.id), bezetVan(ik.id, afspraak?.id)]);
  const volgorde = namen
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => `${a.voornaam} ${a.achternaam}`.localeCompare(`${b.voornaam} ${b.achternaam}`, "nl"));
  const plaats = volgorde.findIndex((x) => x.id === spelerId);
  const vorigeSp = volgorde[plaats - 1];
  const volgendeSp = volgorde[plaats + 1];
  const naam = `${s.voornaam} ${s.achternaam}`;
  const a = aanw.get(spelerId);
  const coordinatorZicht = ik.rol !== "trainer";
  const invullen = magEvaluatieInvullen(ik, tr.ploeg_id);
  // Afsluiten zonder invullen (bv. lange blessure): de trainer, of de coördinator en het bestuur.
  const nietIngevuld = tr.niet_ingevuld_op ? { reden: tr.niet_ingevuld_reden, door: tr.niet_ingevuld_door, op: tr.niet_ingevuld_op } : null;
  const magNiet = !tr.ingediend && (invullen || magMailen(ik, tr.ploeg_id));
  const modus = gesprekVoor(r, spelerId);
  const og = oudersGesprek(alleOuders);
  const oudersGesprekAntwoord = og.ingevuld ? { wil: og.wil, waarover: og.waarover ?? undefined } : undefined;
  const gesprekNodig = modus !== "kiezen" || Boolean(oudersGesprekAntwoord?.wil);
  const gesprekOpen = modus === "kiezen" && !oudersGesprekAntwoord;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={`/spelers/evaluaties/${id}`} className="text-sm text-inkt-600 hover:text-primary-700">
          ← {r.naam}, {kort.get(tr.ploeg_id)}
        </Link>
        <div className="flex gap-2 text-sm">
          {vorigeSp && (
            <Link href={`/spelers/evaluaties/${id}/speler/${vorigeSp.id}`} className="rounded-md border border-zand-300 bg-white px-3 py-1.5 hover:border-inkt-600">
              ← {vorigeSp.voornaam}
            </Link>
          )}
          {volgendeSp && (
            <Link href={`/spelers/evaluaties/${id}/speler/${volgendeSp.id}`} className="rounded-md border border-zand-300 bg-white px-3 py-1.5 hover:border-inkt-600">
              {volgendeSp.voornaam} →
            </Link>
          )}
        </div>
      </div>

      <section className="flex flex-wrap items-center gap-4">
        <Portret foto={siteFoto(s)} naam={naam} grootte={64} />
        <div className="grid gap-0.5">
          <h1 className="font-display text-3xl font-bold uppercase leading-none">{naam}</h1>
          <p className="text-sm text-inkt-700">
            {kort.get(tr.ploeg_id)} · {leeftijd(s.geboortedatum) ?? "?"} jaar · vragen voor {GROEP_NAAM[tr.groep]}
            {profiel.keeper && profiel.u >= KEEPER_VANAF && <> · keeper</>}
            {tr.ingevuld_door && <> · laatst bewaard door {tr.ingevuld_door}, {tijdstip(tr.bijgewerkt)}</>}
          </p>
          {profiel.u >= KEEPER_VANAF && <KeeperKnop actie={keeperZetten} ronde={id} speler={spelerId} aan={isKeeper(r, spelerId)} />}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="grid content-start gap-5">
          {ik.keeperstrainer && profiel.keeper && profiel.u >= KEEPER_VANAF && (
            <div className="grid gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
              <p>
                <strong>Je bent keeperstrainer.</strong> Dit is de evaluatie van de trainer van {kort.get(tr.ploeg_id)}. Je eigen evaluatie van{" "}
                {s.voornaam} vul je in via Keepers.
              </p>
              <Link
                href={`/spelers/keepers/${id}/${spelerId}`}
                className="w-fit rounded-md bg-amber-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-amber-950"
              >
                Naar mijn keepersevaluatie van {s.voornaam}
              </Link>
            </div>
          )}
          {(nietIngevuld || magNiet) && (
            <NietInvullen
              key={`niet-${tr.id}-${tr.niet_ingevuld_op ?? ""}`}
              actie={nietInvullen}
              id={tr.id}
              voornaam={s.voornaam}
              huidig={nietIngevuld}
              magAanpassen={magNiet || Boolean(nietIngevuld && (invullen || magMailen(ik, tr.ploeg_id)))}
            />
          )}
          {nietIngevuld ? null : invullen ? (
            <EvaluatieFormulier
              key={`${tr.id}-${profiel.keeper ? "k" : "v"}`}
              rol="trainer"
              profiel={profiel}
              inst={inst}
              start={tr.antwoorden ?? {}}
              verborgen={{ id: tr.id }}
              actie={trainerBewaren}
              vorigeWerkpunten={vorige}
              ingediend={tr.ingediend}
              knopTekst="Indienen"
            />
          ) : (
            <Kaart
              titel="Evaluatie van de trainer"
              rechts={<span className="text-xs text-inkt-600">{tr.ingediend ? "ingediend" : heeftIets(tr) ? "bezig" : "nog niet ingevuld"}</span>}
            >
              <p className="text-sm text-inkt-700">Enkel de trainer van {kort.get(tr.ploeg_id)} vult deze evaluatie in. Jij kijkt mee.</p>
              {heeftIets(tr) ? (
                <Verslag rol="trainer" profiel={profiel} inst={inst} a={tr.antwoorden} />
              ) : (
                <p className="text-sm text-inkt-600">De trainer heeft nog niets ingevuld.</p>
              )}
            </Kaart>
          )}
          {(tr.ingediend || modus !== "iedereen") && (
            <Kaart titel={gesprekNodig || gesprekOpen ? "Gesprek" : "Verslag delen"} id="gesprek">
              {modus !== "iedereen" && (
                <div className="grid gap-2 rounded-lg bg-zand-50 p-3 text-sm text-inkt-800">
                  {modus === "verplicht" ? (
                    <p>Jij wil een gesprek over {s.voornaam}. De ouders lezen in hun vragenlijst dat je contact opneemt.</p>
                  ) : oudersGesprekAntwoord?.wil ? (
                    <p>
                      <strong>De ouders willen graag een gesprek.</strong>
                      {oudersGesprekAntwoord.waarover && <> Waarover: “{oudersGesprekAntwoord.waarover}”</>}
                    </p>
                  ) : oudersGesprekAntwoord ? (
                    <p>De ouders hebben geen gesprek nodig.</p>
                  ) : ou?.ingediend ? (
                    <p>De ouders hebben niet aangeduid of ze een gesprek willen.</p>
                  ) : (
                    <p>De ouders hebben hun vragen nog niet ingevuld, dus ook nog niet aangeduid of ze een gesprek willen.</p>
                  )}
                  <GesprekVerplicht actie={gesprekVerplichten} ronde={id} speler={spelerId} aan={modus === "verplicht"} />
                </div>
              )}
              {(gesprekNodig || afspraak) && (
                <div className="grid gap-2">
                  {afspraak ? (
                    <AfspraakStand a={afspraak} agendaLink={`/spelers/agenda/${afspraak.id}`} />
                  ) : modus === "verplicht" && ou?.ingediend ? (
                    <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                      <strong>De ouders hebben hun vragen al ingevuld</strong> en weten nog niet dat je een gesprek wil. Stel hieronder een paar
                      momenten voor: ze krijgen een mail en kiezen er een. Of bel hen zelf.
                    </p>
                  ) : (
                    <p className="text-sm text-inkt-700">Stel een paar momenten voor: de ouders krijgen een mail en kiezen er een. Of spreek zelf iets af met hen.</p>
                  )}
                  <MomentenVoorstellen
                    actie={afspraakVoorstellen}
                    ronde={id}
                    speler={spelerId}
                    voornaam={s.voornaam}
                    vorige={afspraak ? { duur: afspraak.duur, uitleg: afspraak.uitleg, waar: afspraak.momenten[0]?.waar } : undefined}
                    open={!afspraak}
                    blokken={blokken}
                    bezet={bezet}
                  />
                  {afspraak && <MomentenSchrappen actie={afspraakSchrappen} ronde={id} speler={spelerId} />}
                </div>
              )}
              {tr.ingediend && (
                <>
                  <p className="text-sm text-inkt-700">
                    {gesprekNodig
                      ? `Bespreek de evaluatie met ${s.voornaam} en de ouders. Daarna kun je het verslag zichtbaar maken: speler en ouders zien het dan via hun eigen link.`
                      : gesprekOpen
                        ? "Je kan het verslag al zichtbaar maken voor speler en ouders, of eerst wachten op het antwoord van de ouders."
                        : "Er is geen gesprek nodig. Je kan het verslag meteen zichtbaar maken: speler en ouders zien het dan via hun eigen link."}
                  </p>
                  <Besproken
                    actie={besprokenZetten}
                    id={tr.id}
                    besprokenOp={tr.besproken_op}
                    vrijgegeven={Boolean(tr.vrijgegeven)}
                    vandaag={afgesproken?.op.slice(0, 10) ?? vandaag()}
                    zonderGesprek={!gesprekNodig}
                  />
                </>
              )}
            </Kaart>
          )}
        </div>

        <aside className="grid content-start gap-5">
          {tr.ingediend && sp?.ingediend && (
            <Kaart titel="Trainer naast speler">
              <Vergelijking trainer={tr.antwoorden} speler={sp.antwoorden} inst={inst} />
            </Kaart>
          )}
          {profiel.keeper && profiel.u >= KEEPER_VANAF && (
            <Kaart
              titel="Keeperstrainer"
              rechts={
                <span className="text-xs text-inkt-600">
                  {kt?.ingediend ? `ingediend${kt.ingevuld_door ? ` door ${kt.ingevuld_door}` : ""}` : kt && kt.ingevuld_door ? "bezig" : "nog niet ingevuld"}
                </span>
              }
            >
              {kt?.ingediend ? (
                <Verslag rol="trainer" profiel={profielVan(kt, r)} inst={inst} a={kt.antwoorden} />
              ) : (
                <p className="text-sm text-inkt-600">De keeperstrainer vult dezelfde vragen in vanuit de keeperstraining. Zijn evaluatie verschijnt hier zodra hij ze afwerkt.</p>
              )}
            </Kaart>
          )}
          <Kaart titel="Aanwezig dit seizoen" rechts={<span className="text-xs text-inkt-600">volgens Spond</span>}>
            <Balk label="Trainingen" telling={a?.training} />
            <Balk label="Wedstrijden" telling={a?.wedstrijd} />
          </Kaart>
          <Kaart titel="Zelfevaluatie speler" rechts={<span className="text-xs text-inkt-600">{sp?.ingediend ? "ingevuld" : "nog niet ingevuld"}</span>}>
            {sp?.ingediend ? (
              <Verslag rol="speler" profiel={profielVan(sp, r)} inst={inst} a={sp.antwoorden} />
            ) : (
              <p className="text-sm text-inkt-600">Verschijnt hier zodra {s.voornaam} het formulier indient.</p>
            )}
          </Kaart>
          {(alleOuders.length ? alleOuders : [undefined]).map((e, i) => (
            <Kaart
              key={e?.id ?? i}
              titel={alleOuders.length > 1 ? `Ouders: ${naamVanOuder(s, e?.ouder)}` : "Ouders"}
              rechts={
                <span className="text-xs text-inkt-600">{e?.ingediend ? `ingevuld${e.ingevuld_door ? ` door ${e.ingevuld_door}` : ""}` : "nog niet ingevuld"}</span>
              }
            >
              {alleOuders.length > 1 && i === 0 && (
                <p className="text-xs text-inkt-600">De ouders vullen apart in. Ze zien elkaars antwoorden niet.</p>
              )}
              {e?.ingediend ? (
                <Verslag rol="ouders" profiel={profielVan(e, r)} inst={inst} a={e.antwoorden} vertrouwelijk={coordinatorZicht} />
              ) : (
                <p className="text-sm text-inkt-600">Verschijnt hier zodra {alleOuders.length > 1 ? "deze ouder" : "de ouders"} het formulier indient.</p>
              )}
            </Kaart>
          ))}
        </aside>
      </div>
    </div>
  );
}
