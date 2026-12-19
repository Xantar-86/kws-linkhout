import Link from "next/link";
import { db } from "@/lib/supabase";
import { vereisGebruiker } from "@/lib/jeugd/toegang";
import { siteFoto, zichtbarePloegen } from "@/lib/jeugd/gegevens";
import { isOpen, oudersStatus, status } from "@/lib/jeugd/evaluatie";
import { gevraagdeGesprekken, laatsteRondes } from "@/lib/jeugd/gesprekken";
import { GesprekkenSectie } from "../Gesprekken";
import { gesprekkenVanSpelers } from "@/lib/jeugd/trainerbericht";
import { Kaart, Portret, datumLang } from "../Onderdelen";
import { agendaVan } from "@/lib/jeugd/beschikbaarheid";
import { dagLang, uurKort, vrijeMomenten } from "@/lib/jeugd/afspraak-tekst";
import { BeschikbaarheidToevoegen } from "@/components/jeugd/Afspraak";
import { KleineActie } from "@/components/jeugd/Formulieren";
import { beschikbaarheidSchrappen, beschikbaarheidToevoegen } from "../afspraak-acties";

export const metadata = { title: "Trainer" };

/**
 * De pagina van de trainer: wat er voor zijn ploegen te doen is. Gevraagde
 * gesprekken, de evaluaties die hij nog moet invullen en blessures. Iedereen
 * ziet hier enkel de ploegen van zijn account.
 */

function Tegel({ getal, label, nadruk, href }: { getal: number; label: string; nadruk?: boolean; href: string }) {
  return (
    <a href={href} className={`grid gap-0.5 rounded-xl border bg-white p-4 shadow-zacht hover:border-inkt-600 ${nadruk ? "border-primary-600" : "border-zand-200"}`}>
      <span className={`font-display text-3xl font-bold tabular-nums ${nadruk ? "text-primary-700" : "text-inkt-900"}`}>{getal}</span>
      <span className="text-sm text-inkt-700">{label}</span>
    </a>
  );
}

export default async function Trainer() {
  const ik = await vereisGebruiker();
  const ploegen = await zichtbarePloegen(ik);
  const ploegIds = ploegen.map((p) => p.id);
  const nu = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });

  const [standen, { data: spelersData }, { data: blessures }] = await Promise.all([
    laatsteRondes(ploegen),
    ploegIds.length
      ? db().from("jeugd_spelers").select("id, voornaam, achternaam, ploegen").eq("actief", true).overlaps("ploegen", ploegIds).range(0, 4999)
      : Promise.resolve({ data: [] }),
    db().from("jeugd_notities").select("id, speler_id, tekst, van, tot").eq("soort", "blessure").or(`tot.is.null,tot.gte.${nu}`),
  ]);
  const spelers = new Map(((spelersData ?? []) as { id: string; voornaam: string; achternaam: string; ploegen: string[] }[]).map((s) => [s.id, s]));
  const [gevraagd, berichten, agenda] = await Promise.all([gevraagdeGesprekken(standen), gesprekkenVanSpelers([...spelers.keys()]), agendaVan(ik.id)]);
  // Wie vandaag de stabiliteitstraining deed.
  const stabVandaag = new Set<string>();
  if (spelers.size) {
    const { data: st } = await db().from("stab_dagen").select("speler_id").eq("datum", nu).gt("gedaan", 0).in("speler_id", [...spelers.keys()]);
    for (const r of (st ?? []) as { speler_id: string }[]) stabVandaag.add(r.speler_id);
  }
  const vastGesprek = agenda.flatMap((d) => d.items.filter((i) => i.soort === "vast").map((i) => ({ op: i.op, duur: i.duur })));
  const nieuweBerichten = berichten.reduce((n, g) => n + g.ongelezen, 0);
  const gesprekOpen = gevraagd.filter((g) => !g.besproken).length;

  // Lopende evaluaties: per ploeg wie de trainer nog moet invullen.
  const lopend = standen
    .filter((s) => isOpen(s.ronde))
    .map((s) => {
      const lijst = [...s.perSpeler.entries()].filter(([id]) => spelers.has(id));
      const telling = (rol: "trainer" | "speler" | "ouders") =>
        lijst.filter(([, v]) => {
          const st = rol === "ouders" ? oudersStatus(v.alleOuders) : status(v[rol]);
          return st === "ingediend" || (rol === "trainer" && st === "niet");
        }).length;
      // Afgesloten zonder invullen (bv. lange blessure) telt niet meer als te doen, ook niet thuis.
      const niet = (v: (typeof lijst)[number][1]) => status(v.trainer) === "niet";
      const nogTeDoen = lijst
        .filter(([, v]) => status(v.trainer) !== "ingediend" && !niet(v))
        .map(([id, v]) => ({ s: spelers.get(id)!, bezig: status(v.trainer) === "bezig" }))
        .sort((a, b) => a.s.voornaam.localeCompare(b.s.voornaam, "nl"));
      // Wie thuis nog niet invulde: de ouders, of de speler zelf als die een eigen evaluatie heeft.
      const thuisOpen = lijst
        .filter(([, v]) => !niet(v))
        .map(([id, v]) => ({ s: spelers.get(id)!, ouders: oudersStatus(v.alleOuders) !== "ingediend", speler: Boolean(v.speler) && status(v.speler) !== "ingediend" }))
        .filter((x) => x.ouders || x.speler)
        .sort((a, b) => a.s.voornaam.localeCompare(b.s.voornaam, "nl"));
      return { ...s, totaal: lijst.length, trainer: telling("trainer"), speler: telling("speler"), ouders: telling("ouders"), nogTeDoen, thuisOpen };
    });
  const nogInTeVullen = lopend.reduce((n, l) => n + l.nogTeDoen.length, 0);
  const geblesseerd = (blessures ?? []).filter((b) => spelers.has(b.speler_id as string));
  // Enkel trainers vullen de evaluatie in; bestuur en coördinator kijken mee.
  const zelf = ik.rol === "trainer";

  return (
    <div className="grid gap-8">
      <div className="grid gap-1">
        <h1 className="font-display text-3xl font-bold uppercase">Trainer</h1>
        <p className="text-sm text-inkt-700">{ploegen.map((p) => p.kort).join(", ") || "Nog geen ploegen aan je account gekoppeld"}.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tegel getal={nieuweBerichten} label={nieuweBerichten === 1 ? "nieuw bericht van spelers" : "nieuwe berichten van spelers"} nadruk={nieuweBerichten > 0} href="#berichten" />
        <Tegel getal={gesprekOpen} label={gesprekOpen === 1 ? "gesprek te houden" : "gesprekken te houden"} nadruk={gesprekOpen > 0} href="#gesprekken" />
        <Tegel getal={nogInTeVullen} label={`${nogInTeVullen === 1 ? "evaluatie" : "evaluaties"} nog in te vullen${zelf ? "" : " door de trainers"}`} href="#evaluaties" />
        <Tegel getal={geblesseerd.length} label={geblesseerd.length === 1 ? "speler geblesseerd" : "spelers geblesseerd"} href="#blessures" />
      </div>

      <section id="stabiliteit" className="grid scroll-mt-6 gap-3 rounded-2xl border border-inkt-900/10 bg-gradient-to-br from-inkt-900 to-inkt-800 p-5 text-white shadow-zacht md:grid-cols-[1fr_auto] md:items-center">
        <div className="grid gap-1">
          <h2 className="font-display text-2xl font-bold uppercase">Stabiliteitstraining</h2>
          <p className="max-w-2xl text-sm text-white/70">
            Thuisoefeningen voor je spelers, met timer. Volg wie traint, voeg eigen oefeningen toe voor je ploeg of verberg wat niet past.
          </p>
          {ploegen.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {ploegen.map((p) => {
                const ids = [...spelers.values()].filter((s) => s.ploegen.includes(p.id)).map((s) => s.id);
                const n = ids.filter((id) => stabVandaag.has(id)).length;
                return (
                  <Link key={p.id} href={`/spelers/stabiliteit?ploeg=${p.id}`} className="rounded-full bg-white/10 px-3 py-1 text-sm hover:bg-white/20">
                    <span className="font-semibold">{p.kort}</span> <span className="text-white/60">· vandaag {n}/{ids.length}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
        <Link href="/spelers/stabiliteit" className="inline-flex items-center justify-center rounded-xl bg-primary-600 px-5 py-3 font-semibold text-white hover:bg-primary-700">
          Naar het overzicht
        </Link>
      </section>

      <GesprekkenSectie
        lijst={gevraagd}
        uitleg='Uit de laatste evaluatie van je ploegen: spelers waarvoor jij een gesprek wil, of waarvan de ouders om een gesprek vroegen. Stel via de knop een paar momenten voor (de ouders kiezen er een en jij krijgt een mail met een agenda-uitnodiging), of spreek zelf iets af. Hier zie je wat er afgesproken is. Na het gesprek duid je in de evaluatie van de speler aan dat het besproken is; dan schuift het naar "Gehad".'
      />

      <section id="agenda" className="grid scroll-mt-6 gap-4">
        <div className="grid gap-1">
          <h2 className="font-display text-2xl font-bold uppercase">Mijn agenda</h2>
          <p className="max-w-3xl text-sm text-inkt-700">
            Zet hier wanneer je tijd hebt voor gesprekken met ouders. Stel je daarna momenten voor bij een speler, dan staan de vrije momenten uit je agenda
            al aangevinkt. Kiest een gezin een moment, dan is het bezet en kan niemand anders het nog kiezen.
          </p>
        </div>
        <BeschikbaarheidToevoegen actie={beschikbaarheidToevoegen} />
        {agenda.length === 0 ? (
          <p className="rounded-xl border border-zand-200 bg-white p-4 text-sm text-inkt-700">Nog niets in je agenda.</p>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {agenda.map((d) => (
              <li key={d.datum} className="grid content-start gap-2 rounded-xl border border-zand-200 bg-white p-4 shadow-zacht">
                <h3 className="font-semibold text-inkt-900 first-letter:uppercase">{dagLang(d.datum)}</h3>
                {d.blokken.map((b) => {
                  const vrij = vrijeMomenten([b], 30, vastGesprek).length;
                  return (
                    <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-zand-50 px-3 py-2 text-sm">
                      <span>
                        <span className="font-medium">
                          Tijd voor gesprekken {uurKort(`${d.datum}T${b.van}`)} tot {uurKort(`${d.datum}T${b.tot}`)}
                        </span>
                        <span className="text-inkt-600"> · {b.waar} · nog {vrij} {vrij === 1 ? "moment" : "momenten"} van 30 minuten vrij</span>
                      </span>
                      <KleineActie actie={beschikbaarheidSchrappen} id={b.id} label="Schrappen" vraag="Dit blok schrappen?" />
                    </div>
                  );
                })}
                {d.items.length > 0 && (
                  <ul className="grid gap-1.5">
                    {d.items.map((i, n) => (
                      <li key={`${i.op}-${i.link}-${n}`}>
                        <Link
                          href={i.link}
                          className={`flex flex-wrap items-baseline gap-x-2 rounded-lg border px-3 py-2 text-sm hover:border-inkt-600 ${i.soort === "vast" ? "border-emerald-300 bg-emerald-50 text-emerald-950" : "border-amber-200 bg-amber-50 text-amber-950"}`}
                        >
                          <span className="font-semibold tabular-nums">{uurKort(i.op)}</span>
                          <span>
                            {i.soort === "vast" ? "Gesprek met de ouders van" : "Voorgesteld aan de ouders van"} {i.speler}
                            {i.ploeg && ` (${i.ploeg})`}
                          </span>
                          <span className="text-xs opacity-80">
                            {i.waar} · {i.duur} min{i.soort === "voorstel" ? " · nog niet gekozen" : ""}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="berichten" className="grid scroll-mt-6 gap-4">
        <div className="grid gap-1">
          <h2 className="font-display text-2xl font-bold uppercase">Berichten van spelers</h2>
          <p className="max-w-3xl text-sm text-inkt-700">
            De laatste gesprekken met spelers en ouders van je ploegen. Een bericht sturen doe je in het dossier van de speler, bij &quot;Berichten met
            speler en ouders&quot;.
          </p>
        </div>
        {berichten.length === 0 ? (
          <p className="rounded-xl border border-zand-200 bg-white p-4 text-sm text-inkt-700">Nog geen berichten.</p>
        ) : (
          <ul className="grid gap-2 lg:grid-cols-2">
            {berichten.slice(0, 12).map((g) => {
              const sp = spelers.get(g.spelerId);
              if (!sp) return null;
              const b = g.laatste;
              const wie = b.van === "trainer" ? b.door ?? "Trainer" : b.van === "speler" ? sp.voornaam : b.door || "Ouders";
              return (
                <li key={g.spelerId}>
                  <Link
                    href={`/spelers/speler/${sp.id}#berichten`}
                    className={`flex items-start gap-3 rounded-xl border bg-white p-3 text-sm hover:border-primary-700 ${g.ongelezen ? "border-primary-600" : "border-zand-200"}`}
                  >
                    <Portret foto={siteFoto(sp)} naam={`${sp.voornaam} ${sp.achternaam}`} grootte={36} />
                    <span className="grid min-w-0 gap-0.5">
                      <span className="flex flex-wrap items-center gap-2 font-semibold">
                        {sp.voornaam} {sp.achternaam}
                        {g.ongelezen > 0 && <span className="rounded bg-primary-700 px-1.5 text-[11px] font-bold text-white">{g.ongelezen} nieuw</span>}
                      </span>
                      <span className="line-clamp-2 text-inkt-800">
                        <span className="text-inkt-600">{wie}: </span>
                        {b.tekst}
                      </span>
                      <span className="text-xs text-inkt-600">{datumLang(b.aangemaakt.slice(0, 10))}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section id="evaluaties" className="grid scroll-mt-6 gap-4">
        <div className="grid gap-1">
          <h2 className="font-display text-2xl font-bold uppercase">Lopende evaluaties</h2>
          <p className="max-w-3xl text-sm text-inkt-700">Per ploeg hoeveel trainer, spelers en ouders al invulden, en welke spelers {zelf ? "jij" : "de trainer"} nog moet doen.</p>
        </div>
        {lopend.length === 0 ? (
          <p className="rounded-xl border border-zand-200 bg-white p-4 text-sm text-inkt-700">
            Er loopt nu geen evaluatie. Een nieuwe maak je via <Link href="/spelers/evaluaties" className="font-medium text-primary-700">Evaluaties</Link>.
          </p>
        ) : (
          lopend.map((l) => (
            <Kaart
              key={`${l.ronde.id}|${l.ploeg.id}`}
              titel={`${l.ploeg.kort} · ${l.ronde.naam}`}
              rechts={
                <Link href={`/spelers/evaluaties/${l.ronde.id}`} className="text-sm font-medium text-primary-700 hover:underline">
                  Naar de evaluatie
                </Link>
              }
            >
              <p className="text-sm tabular-nums text-inkt-700">
                Open tot {datumLang(l.ronde.open_tot)} · trainer {l.trainer}/{l.totaal} · speler {l.speler}/{l.totaal} · ouders {l.ouders}/{l.totaal}
              </p>
              {l.thuisOpen.length > 0 && (
                <div className="grid gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-inkt-600">Nog niet ingevuld door spelers of ouders ({l.thuisOpen.length})</h3>
                  <ul className="flex flex-wrap gap-2">
                    {l.thuisOpen.map((x) => (
                      <li key={x.s.id}>
                        <Link
                          href={`/spelers/speler/${x.s.id}?herinner=${l.ronde.id}#berichten`}
                          title="Stuur een herinnering"
                          className="flex items-center gap-2 rounded-lg border border-zand-300 bg-white py-1 pl-1 pr-3 text-sm hover:border-primary-700"
                        >
                          <Portret foto={siteFoto(x.s)} naam={`${x.s.voornaam} ${x.s.achternaam}`} grootte={28} />
                          {x.s.voornaam} {x.s.achternaam}
                          <span className="rounded bg-zand-100 px-1.5 text-[11px] font-medium text-inkt-700">
                            {x.ouders && x.speler ? "ouders en speler" : x.ouders ? "ouders" : "speler"}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-inkt-600">Klik op een naam om een herinnering te sturen: de tekst staat dan al klaar, en je ziet eerst de mail.</p>
                </div>
              )}
              {l.nogTeDoen.length === 0 ? (
                <p className="text-sm text-emerald-800">{zelf ? "Je hebt" : "De trainer heeft"} iedereen ingevuld.</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {l.nogTeDoen.map(({ s, bezig }) => (
                    <li key={s.id}>
                      <Link
                        href={`/spelers/evaluaties/${l.ronde.id}/speler/${s.id}`}
                        className="flex items-center gap-2 rounded-lg border border-zand-300 bg-white py-1 pl-1 pr-3 text-sm hover:border-primary-700"
                      >
                        <Portret foto={siteFoto(s)} naam={`${s.voornaam} ${s.achternaam}`} grootte={28} />
                        {s.voornaam} {s.achternaam}
                        {bezig && <span className="rounded bg-amber-50 px-1.5 text-[11px] font-medium text-amber-800">bezig</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Kaart>
          ))
        )}
      </section>

      <section id="blessures" className="grid scroll-mt-6 gap-4">
        <h2 className="font-display text-2xl font-bold uppercase">Geblesseerd</h2>
        {geblesseerd.length === 0 ? (
          <p className="rounded-xl border border-zand-200 bg-white p-4 text-sm text-inkt-700">Niemand van je ploegen staat als geblesseerd genoteerd.</p>
        ) : (
          <ul className="grid gap-2 lg:grid-cols-2">
            {geblesseerd.map((b) => {
              const s = spelers.get(b.speler_id as string)!;
              return (
                <li key={b.id as string} className="flex items-start gap-3 rounded-xl border border-zand-200 bg-white p-3 text-sm">
                  <Portret foto={siteFoto(s)} naam={`${s.voornaam} ${s.achternaam}`} grootte={36} />
                  <span className="grid gap-0.5">
                    <Link href={`/spelers/speler/${s.id}`} className="font-semibold hover:text-primary-700">
                      {s.voornaam} {s.achternaam}
                    </Link>
                    <span className="text-xs text-inkt-600">
                      {b.van ? `Sinds ${datumLang(b.van as string)}` : "Geblesseerd"}
                      {b.tot ? `, terug op ${datumLang(b.tot as string)}` : ", nog geen datum van terugkeer"}
                    </span>
                    <span className="line-clamp-2 text-inkt-800">{b.tekst as string}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
