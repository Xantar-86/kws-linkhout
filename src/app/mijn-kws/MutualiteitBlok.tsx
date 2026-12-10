import Link from "next/link";
import { FileText } from "lucide-react";
import { getMutualiteitSecties, isPrive } from "@/lib/mutualiteit";
import { kanInvullen } from "@/lib/mijn-kws/mutualiteit";
import { kampenVan } from "@/lib/voetbalkamp/deelname";
import { Blok } from "./Onderdelen";

/** De formulieren voor de mutualiteit, met de naam van de speler al ingevuld. */
export async function MutualiteitBlok({
  speler,
}: {
  speler: { id: string; voornaam: string; achternaam: string; geboortedatum: string | null };
}) {
  const spelerId = speler.id;
  const voornaam = speler.voornaam;
  const alle = (await getMutualiteitSecties()).filter((s) => s.documenten.length > 0);
  // Een kamp met online inschrijvingen: enkel als de speler ingeschreven was en betaalde.
  const meegedaan = await kampenVan(alle.flatMap((s) => (s.kamp ? [s.kamp] : [])), speler);
  const secties = alle.filter((s) => !s.kamp || meegedaan.has(s.kamp));
  if (secties.length === 0) return null;
  // Het lidgeld eerst: dat geldt voor iedereen, een kamp enkel voor wie meedeed.
  const geordend = [...secties].sort((a, b) => Number(/lidgeld/i.test(b.titel)) - Number(/lidgeld/i.test(a.titel)));
  return (
    <section id="mutualiteit" className="scroll-mt-24">
      <Blok titel="Attest mutualiteit">
        <p className="text-sm text-inkt-700">
          Kies je mutualiteit. Je krijgt het formulier dat de club al invulde en ondertekende, met de naam van {voornaam} er al op. Kleef er een
          klevertje van de mutualiteit op en bezorg het aan je ziekenfonds.{" "}
          <Link href="/documenten-mutualiteit" className="font-medium text-primary-700 hover:underline">
            Meer uitleg
          </Link>
        </p>
        {geordend.map((s) => (
          <div key={s.titel} className="grid gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-inkt-600">{s.titel}</h3>
            <div className="flex flex-wrap gap-2">
              {s.documenten.map((d) => (
                <a
                  key={d.bestand}
                  href={
                    kanInvullen(d.bestand) || s.kamp || isPrive(d.bestand)
                      ? `/mijn-kws/mutualiteit/${spelerId}?bestand=${encodeURIComponent(d.bestand)}`
                      : encodeURI(d.bestand)
                  }
                  target="_blank"
                  rel="noopener"
                  className="flex items-center gap-1.5 rounded-full border border-zand-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-inkt-900 transition hover:border-primary-600 hover:text-primary-700"
                >
                  <FileText className="h-3.5 w-3.5" /> {d.naam}
                </a>
              ))}
            </div>
          </div>
        ))}
      </Blok>
    </section>
  );
}
