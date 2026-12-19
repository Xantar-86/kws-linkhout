import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { magKeepers, vereisGebruiker } from "@/lib/jeugd/toegang";
import { ploegen as leesPloegen, siteFoto } from "@/lib/jeugd/gegevens";
import { isKeeper, isOpen, status, vandaag } from "@/lib/jeugd/evaluatie";
import { laatsteRondes } from "@/lib/jeugd/gesprekken";
import { KEEPER_VANAF, uVanPloeg } from "@/lib/jeugd/vragen";
import { Kaart, Portret, datumLang } from "../Onderdelen";

export const metadata = { title: "Keepers" };

/**
 * De pagina van de keeperstrainer: alle keepers uit de laatste evaluatie van
 * elke ploeg (vanaf U8), van welke ploeg ook. Hij vult voor elke keeper
 * dezelfde vragen in als de trainer, vanuit wat hij op de keeperstraining ziet.
 * Wie keeper is, duidt de trainer per ronde aan.
 */

const STATUS = {
  leeg: { tekst: "nog te doen", klasse: "bg-zand-100 text-inkt-700" },
  bezig: { tekst: "bezig", klasse: "bg-amber-50 text-amber-800" },
  ingediend: { tekst: "ingediend", klasse: "bg-emerald-50 text-emerald-800" },
  niet: { tekst: "niet ingevuld", klasse: "bg-zand-200 text-inkt-800" },
} as const;

export default async function Keepers() {
  const ik = await vereisGebruiker();
  if (!magKeepers(ik)) redirect("/spelers");
  const alle = (await leesPloegen()).filter((p) => uVanPloeg(p.kort) >= KEEPER_VANAF);
  const standen = await laatsteRondes(alle);

  const keeperIds = [...new Set(standen.flatMap((s) => [...s.perSpeler.keys()].filter((id) => isKeeper(s.ronde, id))))];
  const { data } = keeperIds.length
    ? await db().from("jeugd_spelers").select("id, voornaam, achternaam").in("id", keeperIds)
    : { data: [] };
  const namen = new Map(((data ?? []) as { id: string; voornaam: string; achternaam: string }[]).map((s) => [s.id, s]));

  // Per ronde, niet per ploeg: een ronde voor twee ploegen (bv. U16-U17 en U17)
  // heeft dezelfde keepers, die staan dan samen in een kader.
  const perRonde = new Map<string, { ronde: (typeof standen)[number]["ronde"]; ploegen: string[]; perSpeler: (typeof standen)[number]["perSpeler"] }>();
  for (const s of standen) {
    const x = perRonde.get(s.ronde.id) ?? { ronde: s.ronde, ploegen: [] as string[], perSpeler: new Map() };
    x.ploegen.push(s.ploeg.kort);
    for (const [id, v] of s.perSpeler) x.perSpeler.set(id, v);
    perRonde.set(s.ronde.id, x);
  }
  const perPloeg = [...perRonde.values()].map((x) => {
    const keepers = [...x.perSpeler.entries()]
      .filter(([id]) => isKeeper(x.ronde, id) && namen.has(id))
      .map(([id, v]) => ({ s: namen.get(id)!, kt: status(v.keeperstrainer), trainer: status(v.trainer) }))
      .sort((a, b) => a.s.voornaam.localeCompare(b.s.voornaam, "nl"));
    const naam = x.ploegen.length > 1 ? `${x.ploegen.slice(0, -1).join(", ")} en ${x.ploegen.at(-1)}` : x.ploegen[0];
    return { ronde: x.ronde, naam, keepers };
  });
  const metKeepers = perPloeg.filter((p) => p.keepers.length);
  const zonder = perPloeg.filter((p) => !p.keepers.length);
  const teDoen = metKeepers.reduce((n, p) => n + p.keepers.filter((k) => k.kt !== "ingediend" && k.kt !== "niet").length, 0);
  const totaal = metKeepers.reduce((n, p) => n + p.keepers.length, 0);
  const d = vandaag();

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="font-display text-3xl font-bold uppercase">Keepers</h1>
        <p className="max-w-3xl text-sm text-inkt-700">
          Alle keepers uit de laatste evaluatie van elke ploeg. Je vult dezelfde vragen in als de trainer: de trainer ziet de keeper in de wedstrijd, jij
          op de keeperstraining. Je evaluatie staat bij de speler naast die van de trainer.
          {totaal > 0 && (
            <>
              {" "}
              <strong>
                {teDoen === 0 ? "Je hebt alle keepers afgehandeld." : `Nog ${teDoen} van de ${totaal} ${totaal === 1 ? "keeper" : "keepers"} te doen.`}
              </strong>
            </>
          )}
        </p>
      </div>

      {metKeepers.length === 0 ? (
        <p className="rounded-xl border border-zand-200 bg-white p-4 text-sm text-inkt-700">
          Er zijn nog geen keepers aangeduid. De trainer duidt ze aan in de evaluatie van zijn ploeg, met de knop &quot;Keeper?&quot; bij de speler.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {metKeepers.map((p) => (
            <Kaart
              key={p.ronde.id}
              titel={p.naam}
              rechts={
                <span className="text-xs text-inkt-600">
                  {p.ronde.naam} · {isOpen(p.ronde) ? `open tot ${datumLang(p.ronde.open_tot)}` : p.ronde.open_tot < d ? "afgesloten" : "online"}
                </span>
              }
            >
              <ul className="grid gap-2">
                {p.keepers.map(({ s, kt, trainer }) => (
                  <li key={s.id}>
                    <Link
                      href={`/spelers/keepers/${p.ronde.id}/${s.id}`}
                      className="flex items-center gap-3 rounded-lg border border-zand-300 bg-white p-2 pr-3 text-sm hover:border-primary-700"
                    >
                      <Portret foto={siteFoto(s)} naam={`${s.voornaam} ${s.achternaam}`} grootte={36} />
                      <span className="grid flex-1 gap-0.5">
                        <span className="font-semibold">
                          {s.voornaam} {s.achternaam}
                        </span>
                        <span className="text-xs text-inkt-600">trainer: {STATUS[trainer].tekst}</span>
                      </span>
                      <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS[kt].klasse}`}>{STATUS[kt].tekst}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Kaart>
          ))}
        </div>
      )}

      {zonder.length > 0 && (
        <p className="text-sm text-inkt-600">
          Nog geen keeper aangeduid bij: {zonder.map((p) => p.naam).join(", ")}. Dat doet de trainer in de evaluatie van zijn ploeg.
        </p>
      )}
    </div>
  );
}
