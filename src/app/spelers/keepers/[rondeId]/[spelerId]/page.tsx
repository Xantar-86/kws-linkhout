import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { magKeepers, magPloeg, vereisGebruiker } from "@/lib/jeugd/toegang";
import { aanwezigheid, leeftijd, periodes, ploegen as leesPloegen, siteFoto, speler as leesSpeler } from "@/lib/jeugd/gegevens";
import {
  evaluatieVanSpeler,
  instellingen,
  isKeeper,
  keeperstrainerEvaluatie,
  profielVan,
  ronde as leesRonde,
} from "@/lib/jeugd/evaluatie";
import { EvaluatieFormulier } from "@/components/jeugd/EvaluatieFormulier";
import { Verslag } from "@/components/jeugd/Verslag";
import { GROEP_NAAM } from "@/lib/jeugd/vragen";
import { keeperstrainerBewaren, nietInvullen } from "../../../evaluatie-acties";
import { NietInvullen } from "@/components/jeugd/Formulieren";
import { Balk, Kaart, Portret, tijdstip } from "../../../Onderdelen";

export const metadata = { title: "Keepersevaluatie" };

/** De keeperstrainer vult zijn evaluatie van één keeper in, met die van de trainer ernaast. */
export default async function KeeperInvullen({ params }: { params: Promise<{ rondeId: string; spelerId: string }> }) {
  const { rondeId, spelerId } = await params;
  const ik = await vereisGebruiker();
  if (!magKeepers(ik)) redirect("/spelers");
  const [r, s, ploegen] = await Promise.all([leesRonde(rondeId), leesSpeler(spelerId), leesPloegen()]);
  if (!r || !s || r.status !== "verstuurd") notFound();
  if (!isKeeper(r, spelerId)) redirect("/spelers/keepers");
  const kt = await keeperstrainerEvaluatie(r, spelerId);
  if (!kt) notFound();
  const [seizoen] = periodes();
  const [tr, aanw, overigen] = await Promise.all([
    evaluatieVanSpeler(rondeId, spelerId, "trainer"),
    aanwezigheid(seizoen.van, seizoen.tot, [spelerId]),
    Promise.all(r.keeper_spelers.filter((x) => x !== spelerId).map((x) => leesSpeler(x))),
  ]);
  const kort = new Map(ploegen.map((p) => [p.id, p.kort]));
  const inst = instellingen(r);
  const profiel = profielVan(kt, r);
  const naam = `${s.voornaam} ${s.achternaam}`;
  const a = aanw.get(spelerId);
  const trainerZichtbaar = Boolean(tr?.ingediend && tr.ploeg_id && magPloeg(ik, tr.ploeg_id));

  // De andere keepers van deze ronde, om snel door te klikken.
  const volgorde = [s, ...overigen.filter((x): x is NonNullable<typeof x> => Boolean(x))].sort((x, y) =>
    `${x.voornaam} ${x.achternaam}`.localeCompare(`${y.voornaam} ${y.achternaam}`, "nl"),
  );
  const plaats = volgorde.findIndex((x) => x.id === spelerId);
  const vorige = volgorde[plaats - 1];
  const volgende = volgorde[plaats + 1];

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/spelers/keepers" className="text-sm text-inkt-600 hover:text-primary-700">
          ← Keepers
        </Link>
        <div className="flex gap-2 text-sm">
          {vorige && (
            <Link href={`/spelers/keepers/${rondeId}/${vorige.id}`} className="rounded-md border border-zand-300 bg-white px-3 py-1.5 hover:border-inkt-600">
              ← {vorige.voornaam}
            </Link>
          )}
          {volgende && (
            <Link href={`/spelers/keepers/${rondeId}/${volgende.id}`} className="rounded-md border border-zand-300 bg-white px-3 py-1.5 hover:border-inkt-600">
              {volgende.voornaam} →
            </Link>
          )}
        </div>
      </div>

      <section className="flex flex-wrap items-center gap-4">
        <Portret foto={siteFoto(s)} naam={naam} grootte={64} />
        <div className="grid gap-0.5">
          <h1 className="font-display text-3xl font-bold uppercase leading-none">{naam}</h1>
          <p className="text-sm text-inkt-700">
            {kt.ploeg_id ? kort.get(kt.ploeg_id) : "?"} · {leeftijd(s.geboortedatum) ?? "?"} jaar · {r.naam} · keeper, vragen voor {GROEP_NAAM[kt.groep]}
            {kt.ingevuld_door && <> · laatst bewaard door {kt.ingevuld_door}, {tijdstip(kt.bijgewerkt)}</>}
          </p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="grid content-start gap-3">
          <p className="rounded-lg bg-zand-100 p-3 text-sm text-inkt-800">
            Jouw evaluatie als keeperstrainer: dezelfde vragen als de trainer, vanuit wat je op de keeperstraining ziet. Ze staat bij de speler naast die
            van de trainer. Speler en ouders zien ze niet.
          </p>
          {(kt.niet_ingevuld_op || !kt.ingediend) && (
            <NietInvullen
              key={`niet-${kt.id}-${kt.niet_ingevuld_op ?? ""}`}
              actie={nietInvullen}
              id={kt.id}
              voornaam={s.voornaam}
              huidig={kt.niet_ingevuld_op ? { reden: kt.niet_ingevuld_reden, door: kt.niet_ingevuld_door, op: kt.niet_ingevuld_op } : null}
              magAanpassen
            />
          )}
          {!kt.niet_ingevuld_op && (
            <EvaluatieFormulier
              key={kt.id}
              rol="trainer"
              profiel={profiel}
              inst={inst}
              start={kt.antwoorden ?? {}}
              verborgen={{ id: kt.id }}
              actie={keeperstrainerBewaren}
              ingediend={kt.ingediend}
              knopTekst="Indienen"
            />
          )}
        </div>

        <aside className="grid content-start gap-5">
          <Kaart titel="Aanwezig dit seizoen" rechts={<span className="text-xs text-inkt-600">volgens Spond</span>}>
            <Balk label="Trainingen" telling={a?.training} />
            <Balk label="Wedstrijden" telling={a?.wedstrijd} />
          </Kaart>
          <Kaart
            titel="Trainer"
            rechts={<span className="text-xs text-inkt-600">{tr?.ingediend ? `ingediend${tr.ingevuld_door ? ` door ${tr.ingevuld_door}` : ""}` : "nog niet ingediend"}</span>}
          >
            {trainerZichtbaar && tr ? (
              <Verslag rol="trainer" profiel={profielVan(tr, r)} inst={inst} a={tr.antwoorden} />
            ) : (
              <p className="text-sm text-inkt-600">
                {tr?.ingediend ? "Je hebt geen toegang tot deze ploeg." : "Verschijnt hier zodra de trainer zijn evaluatie afwerkt."}
              </p>
            )}
          </Kaart>
        </aside>
      </div>
    </div>
  );
}
