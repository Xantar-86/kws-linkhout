import Link from "next/link";
import { AlertTriangle, CheckCircle2, Download, FileText } from "lucide-react";
import { TIJDENS, dmj, uitersteDatum, type Ongeval } from "@/lib/mijn-kws/ongeval";
import { Blok } from "./Onderdelen";
import { OngevalFormulier, Opladen } from "./Ongeval";

const knop = "flex w-fit items-center gap-1.5 rounded-xl bg-inkt-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-700";

function Stap({ nr, klaar, titel, children }: { nr: number; klaar?: boolean; titel: string; children?: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[1.75rem_1fr] gap-3">
      <span
        className={`grid h-7 w-7 place-items-center rounded-full text-sm font-bold ${klaar ? "bg-emerald-600 text-white" : "bg-primary-700 text-white"}`}
        aria-hidden
      >
        {klaar ? <CheckCircle2 className="h-4 w-4" /> : nr}
      </span>
      <div className="grid min-w-0 gap-2 pt-0.5">
        <p className="text-sm font-semibold text-inkt-900">{titel}</p>
        {children}
      </div>
    </li>
  );
}

/**
 * Het formulier van de bond bij een ongeval: gegevens invullen, het half
 * ingevulde formulier afdrukken, laten invullen door de geneesheer en
 * terug opladen. Pas bij dat opladen gaat alles naar de club.
 */
export function OngevallenBlok({ spelerId, voornaam, jij, ongevallen }: { spelerId: string; voornaam: string; jij: boolean; ongevallen: Ongeval[] }) {
  const vandaag = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });
  return (
    <section id="ongeval" className="scroll-mt-24">
      <Blok titel="Ongeval: formulier voor de verzekering">
        <p className="text-sm text-inkt-700">
          {jij ? "Gekwetst geraakt" : `Raakte ${voornaam} gekwetst`} op training of tijdens een wedstrijd? Dan dekt de verzekering van de voetbalbond de
          kosten, als de club het ingevulde formulier binnen 21 dagen na het ongeval indient. Zo gaat het:{" "}
          <Link href="/medisch/voetbalongeval" className="font-medium text-primary-700 hover:underline">
            meer over de verzekering
          </Link>
        </p>

        {ongevallen.map((o) => {
          const tot = uitersteDatum(o.datum);
          const opgeladen = o.bestanden.length > 0;
          const teLaat = !opgeladen && tot < vandaag;
          return (
            <div key={o.id} className="grid gap-4 rounded-xl border border-zand-200 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">
                  Ongeval van {dmj(o.datum)} <span className="font-normal text-inkt-600">· {TIJDENS[o.tijdens].toLowerCase()}</span>
                </p>
                {opgeladen ? (
                  <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Doorgestuurd naar de club
                  </span>
                ) : (
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${teLaat ? "bg-primary-50 text-primary-800" : "bg-amber-50 text-amber-800"}`}>
                    Opladen uiterlijk {dmj(tot)}
                  </span>
                )}
              </div>

              <ol className="grid gap-4">
                <Stap nr={1} klaar titel="Gegevens ingevuld">
                  <p className="line-clamp-2 whitespace-pre-line text-sm text-inkt-600">{o.beschrijving}</p>
                </Stap>
                <Stap nr={2} klaar={opgeladen} titel="Afdrukken en laten invullen door de geneesheer">
                  <p className="text-sm text-inkt-700">
                    Datum, club, naam en wat er gebeurde staan er al op. Vul het deel voor het slachtoffer aan, kleef er een klevertje van de
                    mutualiteit op en laat de geneesheer de zijde &quot;Medisch getuigschrift&quot; invullen. Kiné nodig? Vraag dan meteen het aantal
                    beurten te vermelden.
                  </p>
                  <a href={`/mijn-kws/ongeval/${o.id}/getuigschrift`} target="_blank" rel="noopener" className={knop}>
                    <Download className="h-4 w-4" /> Formulier afdrukken (pdf)
                  </a>
                </Stap>
                <Stap nr={3} klaar={opgeladen} titel="Ingevuld formulier opladen en doorsturen naar de club">
                  {teLaat && (
                    <p className="flex items-start gap-2 text-sm font-medium text-primary-800">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> De termijn van 21 dagen is voorbij. Laad het toch op en neem contact op met de
                      club.
                    </p>
                  )}
                  {opgeladen && (
                    <ul className="grid gap-1 text-sm">
                      {o.bestanden.map((b, i) => (
                        <li key={b.pad}>
                          <a
                            href={`/mijn-kws/ongeval/${o.id}/bestand/${i}`}
                            target="_blank"
                            rel="noopener"
                            className="flex items-center gap-1.5 text-primary-700 hover:underline"
                          >
                            <FileText className="h-4 w-4 shrink-0" />
                            <span className="truncate">{b.naam}</span>
                            <span className="shrink-0 text-xs text-inkt-600">opgeladen op {dmj(b.opgeladen)}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Opladen spelerId={spelerId} ongevalId={o.id} eerste={!opgeladen} />
                </Stap>
              </ol>
            </div>
          );
        })}

        <OngevalFormulier spelerId={spelerId} voornaam={voornaam} vandaag={vandaag} jij={jij} />
        <p className="text-xs text-inkt-600">
          Pas als je het ingevulde formulier oplaadt, gaat alles per mail naar de club. In het spelersdossier zien enkel de jeugdcoördinatoren en het
          bestuur je gegevens en het document; de trainer ziet alleen dat er een ongeval was.
        </p>
      </Blok>
    </section>
  );
}
