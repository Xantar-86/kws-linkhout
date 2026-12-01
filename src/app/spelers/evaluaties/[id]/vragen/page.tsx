import Link from "next/link";
import { redirect } from "next/navigation";
import { VragenKiezer } from "@/components/jeugd/VragenKiezer";
import { GROEP_NAAM } from "@/lib/jeugd/vragen";
import { rondeVerwijderen, vragenBewaren } from "../../../evaluatie-acties";
import { Stappen, rondeVoorPagina } from "../gedeeld";
import { VerwijderRonde } from "@/components/jeugd/Formulieren";

export default async function VragenKiezen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { r, kort, groepen, beheer } = await rondeVoorPagina(id);
  if (r.status !== "concept" || !beheer) redirect(`/spelers/evaluaties/${id}`);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-2">
          <Link href="/spelers/evaluaties" className="text-sm text-inkt-600 hover:text-primary-700">← Evaluaties</Link>
          <h1 className="font-display text-3xl font-bold uppercase">{r.naam}</h1>
          <p className="text-sm text-inkt-700">
            {r.ploegen.map((p) => kort.get(p)).join(", ")} · vragen voor {groepen.map((g) => GROEP_NAAM[g]).join(" en ")}
          </p>
          <Stappen id={id} stap={2} />
        </div>
        <VerwijderRonde actie={rondeVerwijderen} id={id} metAntwoorden={false} />
      </div>
      <p className="max-w-3xl text-sm text-inkt-700">
        Dit zijn de standaardvragen van de club voor deze leeftijd. Ze liggen vast, zodat elke evaluatie te vergelijken is met de
        vorige en met die van andere ploegen. Je kan wel eigen vragen toevoegen. Daarna zie je in het overzicht precies wat de
        spelers en ouders te zien krijgen.
      </p>
      <VragenKiezer rondeId={id} groepen={groepen} start={{ eigen: r.eigen ?? [] }} actie={vragenBewaren} />
    </div>
  );
}
