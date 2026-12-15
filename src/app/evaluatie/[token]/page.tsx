import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { db } from "@/lib/supabase";
import { evaluatieVanToken, evaluatieVanSpeler, gesprekVoor, instellingen, isOpen, profielVan, ronde as leesRonde } from "@/lib/jeugd/evaluatie";
import { Vergelijking } from "@/components/jeugd/Grafieken";
import { EvaluatieFormulier } from "@/components/jeugd/EvaluatieFormulier";
import { Verslag } from "@/components/jeugd/Verslag";
import { linkBewaren } from "@/app/spelers/evaluatie-acties";
import { afspraakKiezen } from "@/app/spelers/afspraak-acties";
import { afspraakVan } from "@/lib/jeugd/afspraak";
import { bezetteKeuzes } from "@/lib/jeugd/beschikbaarheid";
import { MomentKiezen } from "@/components/jeugd/Afspraak";

/**
 * De evaluatie voor speler of ouders, via hun persoonlijke link. Geen
 * aanmelden nodig: wie de link heeft, kan voor die ene speler invullen.
 */
export const metadata: Metadata = {
  title: "Evaluatie KWS Linkhout",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

function datum(d: string): string {
  return new Date(`${d}T12:00:00Z`).toLocaleDateString("nl-BE", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Brussels" });
}

export default async function EvaluatieViaLink({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const e = await evaluatieVanToken(token);
  if (!e || (e.rol !== "speler" && e.rol !== "ouders")) notFound();
  const [r, { data: s }, { data: ploeg }] = await Promise.all([
    leesRonde(e.ronde_id),
    db().from("jeugd_spelers").select("voornaam, achternaam").eq("id", e.speler_id).maybeSingle(),
    e.ploeg_id ? db().from("jeugd_ploegen").select("kort").eq("id", e.ploeg_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!r || !s || r.status !== "verstuurd") notFound();
  const open = isOpen(r);
  const inst = instellingen(r);
  const ouders = e.rol === "ouders";
  const [tr, afspraak] = await Promise.all([evaluatieVanSpeler(r.id, e.speler_id, "trainer"), ouders ? afspraakVan(r.id, e.speler_id) : null]);
  const bezet = afspraak ? await bezetteKeuzes(afspraak) : [];
  // Het verslag is pas te zien als de trainer het vrijgaf én de speler zijn eigen
  // evaluatie doorstuurde. De ouders zien er ook bij hoe hun kind zichzelf inschatte.
  const vrij = tr?.vrijgegeven && tr.ingediend ? tr : null;
  const zelf = !vrij ? null : ouders ? await evaluatieVanSpeler(r.id, e.speler_id, "speler") : e;
  const vergelijk = zelf?.ingediend ? zelf : null;
  const verslag = vergelijk ? vrij : null;
  const jong = e.groep !== "oud";
  const modus = gesprekVoor(r, e.speler_id);
  const profiel = profielVan(e, r);

  return (
    <div className="min-h-screen bg-zand-50 text-inkt-900">
      <header className="bg-inkt-900 text-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4">
          <Image src="/images/kwslinkhout-logo.png" alt="KWS Linkhout" width={44} height={44} className="h-11 w-11 object-contain" />
          <div className="grid leading-tight">
            <span className="font-display text-xl font-bold uppercase tracking-wide">{r.naam}</span>
            <span className="text-sm text-white/70">KWS Linkhout jeugd{ploeg?.kort ? ` · ${ploeg.kort}` : ""}</span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-3xl gap-6 px-4 pb-24 pt-6">
        <section className="grid gap-2">
          <h1 className="font-display text-3xl font-bold uppercase leading-tight">
            {ouders ? `Vragen voor de ouders van ${s.voornaam}` : `Hoe gaat het, ${s.voornaam}?`}
          </h1>
          {ouders ? (
            <p className="text-inkt-700">
              Twee keer per seizoen staan we stil bij hoe het gaat met elke speler. De trainer kijkt naar het voetbal; van jou willen we
              vooral horen hoe {s.voornaam} zich voelt bij de club en wat je thuis merkt. Het duurt een vijftal minuten.
              {e.ouder && <> Deze vragen zijn enkel voor jou: de andere ouder kreeg een eigen link en ziet niet wat jij invult.</>}
            </p>
          ) : jong ? (
            <p className="text-inkt-700">
              Duid bij elke zin het gezichtje aan dat het best past. Er zijn geen foute antwoorden. Vul dit gerust samen met mama of
              papa in.
            </p>
          ) : (
            <p className="text-inkt-700">
              Kijk eerlijk naar jezelf: 1 is helemaal niet, 5 is helemaal.{" "}
              {modus === "kiezen"
                ? "Je trainer vult hetzelfde in en legt het naast jouw antwoorden."
                : "Je trainer vult hetzelfde in, en daarna bespreken jullie het samen."}{" "}
              Er zijn geen foute antwoorden.
            </p>
          )}
          {open && <p className="text-sm text-inkt-600">Invullen kan tot en met {datum(r.open_tot)}. Tussentijds bewaren mag, dezelfde link brengt je later terug.</p>}
        </section>

        {afspraak && (
          <section id="gesprek" className="grid scroll-mt-6 gap-4 rounded-xl border-2 border-primary-700 bg-white p-5">
            <div className="grid gap-1">
              <h2 className="font-display text-2xl font-bold uppercase">Gesprek met de trainer</h2>
              <p className="text-sm text-inkt-700">
                {afspraak.gekozen !== null && afspraak.gekozen >= 0
                  ? `Afgesproken met ${afspraak.trainer_naam ?? "de trainer"}:`
                  : `${afspraak.trainer_naam ?? "De trainer"} praat graag even met jullie over ${s.voornaam}. ${afspraak.momenten.length > 1 ? "Kies het moment dat jullie het best past." : "Laat weten of dit moment past."}`}
              </p>
            </div>
            <MomentKiezen
              actie={afspraakKiezen}
              verborgen={{ token }}
              a={afspraak}
              trainer={afspraak.trainer_naam ?? "de trainer"}
              door={afspraak.gekozen_door ?? e.ingevuld_door ?? ""}
              agendaLink={`/evaluatie/${token}/agenda`}
              bezet={bezet}
            />
          </section>
        )}

        {verslag && (
          <section className="grid gap-4 rounded-xl border-2 border-inkt-900 bg-white p-5">
            <div className="grid gap-1">
              <h2 className="font-display text-2xl font-bold uppercase">Het verslag van de trainer</h2>
              <p className="text-sm text-inkt-600">
                {verslag.besproken_op && <>Besproken op {datum(verslag.besproken_op)}. </>}
                Scores van 1 (moet nog veel groeien) tot 5 (uitstekend), voor de leeftijd van {s.voornaam}.
              </p>
            </div>
            {vergelijk ? (
              <>
                <Vergelijking trainer={verslag.antwoorden} speler={vergelijk.antwoorden} inst={inst} />
                <Verslag rol="trainer" profiel={profielVan(verslag, r)} inst={inst} a={verslag.antwoorden} zonderScores />
              </>
            ) : (
              <Verslag rol="trainer" profiel={profielVan(verslag, r)} inst={inst} a={verslag.antwoorden} />
            )}
          </section>
        )}

        {open ? (
          <EvaluatieFormulier
            rol={e.rol}
            profiel={profiel}
            inst={inst}
            start={e.antwoorden ?? {}}
            verborgen={{ token }}
            actie={linkBewaren}
            ingediend={e.ingediend}
            naamVeld={ouders ? { label: "Ingevuld door (je naam, niet verplicht)", start: e.ingevuld_door ?? "" } : undefined}
            knopTekst="Versturen"
            gesprek={ouders && modus !== "iedereen" ? { modus, voornaam: s.voornaam } : undefined}
          />
        ) : (
          <>
            <section className="grid gap-2 rounded-xl border border-zand-200 bg-white p-5">
              <h2 className="font-display text-xl font-bold uppercase">Deze evaluatie is afgesloten</h2>
              <p className="text-inkt-700">
                {e.ingediend
                  ? "Bedankt, je antwoorden zijn goed aangekomen. Hieronder kun je ze nog bekijken; aanpassen kan niet meer."
                  : "Er kan niet meer ingevuld worden. Neem contact op met de trainer als je toch nog iets wilt meegeven."}
              </p>
            </section>
            {e.ingediend && e.antwoorden && (
              <section className="grid gap-4 rounded-xl border border-zand-200 bg-white p-5">
                <div className="grid gap-1">
                  <h2 className="font-display text-2xl font-bold uppercase">{ouders ? "Jullie antwoorden" : "Jouw antwoorden"}</h2>
                  {e.ingevuld_door && <p className="text-sm text-inkt-600">Ingevuld door {e.ingevuld_door}.</p>}
                </div>
                <Verslag rol={e.rol} profiel={profiel} inst={inst} a={e.antwoorden} vertrouwelijk />
              </section>
            )}
          </>
        )}

        <p className="text-xs text-inkt-600">
          Deze link is persoonlijk: stuur hem niet door. De antwoorden zijn enkel zichtbaar voor de trainers en de jeugdwerking van
          KWS Linkhout en worden niet gedeeld met anderen.
        </p>
      </main>
    </div>
  );
}
