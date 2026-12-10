import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { EvaluatieFormulier } from "@/components/jeugd/EvaluatieFormulier";
import { Versturen, VerwijderRonde } from "@/components/jeugd/Formulieren";
import { instellingen } from "@/lib/jeugd/evaluatie";
import { KEEPER_VANAF, groepVanPloeg, uVanPloeg, zichtbaar, type EvalRol, type Profiel } from "@/lib/jeugd/vragen";
import { rondeVersturen, rondeVerwijderen } from "../../../evaluatie-acties";
import { Kaart } from "../../../Onderdelen";
import { Stappen, rondeVoorPagina } from "../gedeeld";

const ROL_TITEL: Record<EvalRol, string> = {
  trainer: "Wat de trainer invult",
  speler: "Wat de speler ziet",
  ouders: "Wat de ouders zien",
};

type Versie = { ploegen: string[]; profiel: Profiel };

export default async function Overzicht({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { r, kort, beheer, zichtbaar: eigenPloegen } = await rondeVoorPagina(id);
  // Een concept is enkel voor wie de ronde beheert. Eens online mag iedereen die
  // de ronde ziet de vragen nalezen, zonder iets te kunnen wijzigen.
  const concept = r.status === "concept";
  if (concept ? !beheer : r.status !== "verstuurd") redirect(`/spelers/evaluaties/${id}`);
  const getoond = concept ? r.ploegen : eigenPloegen;
  const inst = instellingen(r);
  // Ploegen met precies dezelfde vragen krijgen samen één voorbeeld.
  const versies: Versie[] = [];
  for (const p of getoond) {
    const k = kort.get(p);
    const profiel: Profiel = { groep: groepVanPloeg(k), u: uVanPloeg(k), keeper: false };
    const sleutel = (x: Profiel) =>
      (["trainer", "speler", "ouders"] as EvalRol[])
        .map((rol) => zichtbaar(rol, x, inst).flatMap((rb) => rb.vragen.map((v) => v.id)).join(","))
        .join("|") + (x.u >= KEEPER_VANAF ? "k" : "");
    const zelfde = versies.find((v) => sleutel(v.profiel) === sleutel(profiel));
    if (zelfde) zelfde.ploegen.push(k ?? "?");
    else versies.push({ ploegen: [k ?? "?"], profiel });
  }
  const { count } = concept
    ? await db()
        .from("jeugd_spelers")
        .select("id", { count: "exact", head: true })
        .overlaps("ploegen", r.ploegen)
        .eq("actief", true)
    : { count: 0 };

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-2">
          {concept ? (
            <Link href="/spelers/evaluaties" className="text-sm text-inkt-600 hover:text-primary-700">← Evaluaties</Link>
          ) : (
            <Link href={`/spelers/evaluaties/${id}`} className="text-sm text-inkt-600 hover:text-primary-700">← Terug naar de evaluatie</Link>
          )}
          <h1 className="font-display text-3xl font-bold uppercase">{r.naam}</h1>
          <p className="text-sm text-inkt-700">{getoond.map((p) => kort.get(p)).join(", ")}</p>
          {concept && <Stappen id={id} stap={3} />}
        </div>
        {concept && <VerwijderRonde actie={rondeVerwijderen} id={id} metAntwoorden={false} />}
      </div>

      {concept ? (
        <p className="max-w-3xl text-sm text-inkt-700">
          Zo ziet de evaluatie eruit. Wil je nog een eigen vraag toevoegen? Ga terug naar <Link href={`/spelers/evaluaties/${id}/vragen`} className="font-medium text-primary-700">vragen</Link>.
          {versies.length > 1 && " Er zijn meerdere leeftijden: elke speler krijgt automatisch de versie voor zijn leeftijd."} Keepers
          (vanaf U8) duid je na het online zetten aan bij de speler; zij krijgen dan de keepersversie.
        </p>
      ) : (
        <p className="max-w-3xl text-sm text-inkt-700">
          Dit zijn de vragen van deze evaluatie, precies zoals de trainer, de spelers en de ouders ze te zien krijgen, met de eigen
          vragen erbij. De evaluatie staat online, dus de vragen liggen vast.
          {versies.length > 1 && " Elke speler kreeg automatisch de versie voor zijn leeftijd."}
        </p>
      )}

      {versies.map((versie, j) => {
        const delen: { titel: string; rol: EvalRol; profiel: Profiel }[] = [
          { titel: ROL_TITEL.speler, rol: "speler", profiel: versie.profiel },
          { titel: ROL_TITEL.trainer, rol: "trainer", profiel: versie.profiel },
          ...(versie.profiel.u >= KEEPER_VANAF
            ? [
                { titel: "Keeper: wat de speler ziet", rol: "speler" as const, profiel: { ...versie.profiel, keeper: true } },
                { titel: "Keeper: wat de trainer invult", rol: "trainer" as const, profiel: { ...versie.profiel, keeper: true } },
              ]
            : []),
          { titel: ROL_TITEL.ouders, rol: "ouders", profiel: versie.profiel },
        ];
        return (
          <section key={versie.ploegen.join(",")} className="grid gap-3">
            {versies.length > 1 && <h2 className="font-display text-2xl font-bold uppercase">{versie.ploegen.join(", ")}</h2>}
            {delen.map((d, i) => (
              <details key={d.titel} open={i === 0 && j === 0} className="group rounded-xl border border-zand-200 bg-zand-100/60 p-4">
                <summary className="cursor-pointer font-display text-xl font-bold uppercase">{d.titel}</summary>
                <div className="mt-4">
                  <EvaluatieFormulier
                    rol={d.rol}
                    profiel={d.profiel}
                    inst={inst}
                    start={{}}
                    verborgen={{}}
                    alleenLezen
                    gesprek={d.rol === "ouders" && r.gesprek === "op_vraag" ? { modus: "kiezen", voornaam: "je kind" } : undefined}
                  />
                </div>
              </details>
            ))}
          </section>
        );
      })}

      {concept && (
        <Kaart titel="Online zetten">
          <p className="text-sm text-inkt-700">
            Online zetten verstuurt nog niets. Het maakt voor elke speler en elke ouder een eigen link aan. Daarna verstuurt de
            jeugdcoördinator de mails per ploeg via info@kwslinkhout.be. Wat ze invullen, komt meteen op de fiche van de juiste speler.
          </p>
          <Versturen actie={rondeVersturen} id={id} tot={r.open_tot} aantal={count ?? 0} />
        </Kaart>
      )}
    </div>
  );
}
