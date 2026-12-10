import Link from "next/link";
import { ArrowUpRight, CalendarDays, MapPin } from "lucide-react";
import { getUpcomingEvents } from "@/lib/events";
import { Kop } from "./Onderdelen";
import { Vrijwilliger } from "./Vrijwilliger";

/** De komende clubactiviteiten, met inschrijven waar dat kan en meehelpen als vrijwilliger. */
export async function Agenda({ naam }: { naam: string }) {
  const komend = await getUpcomingEvents(6);
  return (
    <section className="grid gap-4">
      <Kop sub="Wat er bij de club op til is. Een handje helpen is altijd welkom.">Clubagenda</Kop>
      {komend.length === 0 ? (
        <div className="grid gap-3 rounded-2xl border border-zand-200 bg-white p-5 shadow-zacht">
          <p className="text-sm text-inkt-700">Er staat op dit moment geen activiteit gepland. Zodra er iets op de agenda komt, zie je het hier.</p>
          <Vrijwilliger naam={naam} knop="Ik wil helpen bij de club" licht />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {komend.map((e) => (
            <article key={e.title + e.dateFull} className="grid content-start gap-3 rounded-2xl border border-zand-200 bg-white p-5 shadow-zacht">
              <div className="grid gap-1">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary-700">
                  <CalendarDays className="h-3.5 w-3.5" /> {e.dateFull}
                </p>
                <h3 className="font-display text-lg font-bold uppercase leading-tight">{e.title}</h3>
                {e.location && (
                  <p className="flex items-center gap-1.5 text-xs text-inkt-600">
                    <MapPin className="h-3.5 w-3.5 shrink-0" /> {e.location}
                  </p>
                )}
              </div>
              {e.description && <p className="text-sm text-inkt-700">{e.description}</p>}
              <div className="flex flex-wrap items-start gap-2">
                {e.link && (
                  <Link
                    href={e.link}
                    className="flex w-fit items-center gap-1.5 rounded-xl bg-primary-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-primary-800"
                  >
                    {e.linkTekst ?? "Meer info"} <ArrowUpRight className="h-4 w-4" />
                  </Link>
                )}
                <Vrijwilliger evenement={`${e.title} (${e.dateFull})`} naam={naam} knop="Ik help mee" licht />
              </div>
            </article>
          ))}
        </div>
      )}
      <Link href="/nieuws/events" className="w-fit text-sm font-medium text-primary-700 hover:underline">
        Alle evenementen op de site
      </Link>
    </section>
  );
}
