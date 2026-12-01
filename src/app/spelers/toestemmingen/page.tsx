import Link from "next/link";
import { KANALEN } from "@/lib/toestemming/velden";
import { vereisGebruiker } from "@/lib/jeugd/toegang";
import { spelersVanPloeg, zichtbarePloegen, type Speler } from "@/lib/jeugd/gegevens";
import { KORT, laatstePerSpeler, linkToken, magKoppelen, nietGekoppeld, standPerKanaal, zoekSpeler } from "@/lib/jeugd/toestemming";
import { basisUrl } from "@/lib/jeugd/url";
import { KleineActie, KopieerAlles } from "@/components/jeugd/Formulieren";
import { Koppelen, LinkDelen } from "@/components/jeugd/Toestemming";
import { toestemmingVerwijderen } from "../toestemming-acties";
import { Bestanden, Bron, STAND, StandTeken } from "../ToestemmingWeergave";
import { Kaart, datumLang } from "../Onderdelen";

export const metadata = { title: "Toestemmingen beeldmateriaal" };

function Tegel({ getal, label, uitleg, kleur = "text-inkt-900" }: { getal: string | number; label: string; uitleg?: string; kleur?: string }) {
  return (
    <div className="grid content-start gap-0.5 rounded-xl border border-zand-200 bg-white p-4 shadow-zacht">
      <span className={`font-display text-3xl font-bold leading-none ${kleur}`}>{getal}</span>
      <span className="text-sm font-medium">{label}</span>
      {uitleg && <span className="text-xs text-inkt-600">{uitleg}</span>}
    </div>
  );
}

export default async function Toestemmingen() {
  const ik = await vereisGebruiker();
  const [ploegen, laatste, vrij, basis] = await Promise.all([
    zichtbarePloegen(ik),
    laatstePerSpeler(),
    magKoppelen(ik) ? nietGekoppeld() : Promise.resolve([]),
    basisUrl(),
  ]);
  const perPloeg = await Promise.all(ploegen.map(async (p) => ({ p, spelers: await spelersVanPloeg(p.id) })));

  // Elke speler één keer tellen, ook als hij in twee ploegen zit.
  const uniek = new Map<string, Speler>();
  for (const { spelers } of perPloeg) for (const s of spelers) uniek.set(s.id, s);
  const alle = [...uniek.values()];
  const met = alle.filter((s) => laatste.has(s.id));
  const online = met.filter((s) => laatste.get(s.id)!.bron === "online").length;
  const open = met.filter((s) => !laatste.get(s.id)!.keuzes).length;
  const pct = alle.length ? Math.round((met.length / alle.length) * 100) : 0;

  const algemeen = `${basis}/toestemming`;
  const groepen = perPloeg.map(({ p, spelers }) => ({ ploeg: p.kort, spelers: spelers.map((s) => ({ id: s.id, naam: `${s.voornaam} ${s.achternaam}` })) }));
  const voorstellen = new Map(await Promise.all(vrij.map(async (t) => [t.id, await zoekSpeler(t.speler_naam)] as const)));

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="font-display text-3xl font-bold uppercase">Toestemming beeldmateriaal</h1>
        <p className="max-w-3xl text-inkt-700">
          Wie mag herkenbaar in beeld, en waar. Online ingevulde formulieren komen hier vanzelf bij; een papieren blad voeg je toe als scan op de fiche van
          de speler. Telkens geldt het laatste formulier.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tegel getal={`${pct}%`} label={`${met.length} van ${alle.length} spelers`} uitleg="hebben een formulier" kleur={pct >= 90 ? "text-emerald-700" : "text-primary-700"} />
        <Tegel getal={alle.length - met.length} label="Ontbreken nog" uitleg="stuur de persoonlijke link" kleur={alle.length - met.length ? "text-primary-700" : "text-emerald-700"} />
        <Tegel getal={`${online} / ${met.length - online}`} label="Online / papier" />
        {magKoppelen(ik) ? (
          <Tegel getal={vrij.length + open} label="Na te kijken" uitleg={`${vrij.length} niet gekoppeld, ${open} keuzes over te nemen`} kleur={vrij.length + open ? "text-amber-700" : "text-emerald-700"} />
        ) : (
          <Tegel getal={open} label="Keuzes over te nemen" uitleg="scans zonder ingevulde keuzes" kleur={open ? "text-amber-700" : "text-emerald-700"} />
        )}
      </div>

      <Kaart titel="Het online formulier">
        <p className="text-sm text-inkt-700">
          De algemene link mag in de ploeggroep. Een persoonlijke link (per speler hieronder of op de fiche) vult naam en ploeg al in en komt zeker bij de
          juiste speler terecht; die stuur je enkel naar de ouders zelf.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded-md bg-zand-100 px-2 py-1.5 text-sm">{algemeen}</code>
          <KopieerAlles tekst={algemeen} label="Kopieer algemene link" />
          <a href="/toestemming" target="_blank" className="text-sm font-medium text-primary-700 hover:underline">
            Bekijk het formulier
          </a>
          <a href="/Docs/gdpr/Toestemming_Beeldmateriaal_Jeugd_KWS_Linkhout.pdf" target="_blank" className="text-sm font-medium text-primary-700 hover:underline">
            Papieren versie (pdf)
          </a>
        </div>
      </Kaart>

      {vrij.length > 0 && (
        <Kaart titel={`Nog te koppelen (${vrij.length})`}>
          <p className="text-sm text-inkt-700">
            Online ingevuld zonder persoonlijke link, en de naam paste niet zeker op één speler. Kies de juiste speler; het formulier verhuist dan naar zijn dossier.
          </p>
          <ul className="grid gap-3">
            {vrij.map((t) => (
              <li key={t.id} className="grid gap-2 rounded-lg border border-amber-200 bg-amber-50/50 p-3 md:grid-cols-[1fr_auto] md:items-start">
                <div className="grid gap-1 text-sm">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{t.speler_naam}</span>
                    <Bron t={t} />
                  </span>
                  <span className="text-inkt-700">
                    {[t.ploeg, t.geboortedatum && `geboren ${datumLang(t.geboortedatum)}`, t.ondertekend_door.length && `door ${t.ondertekend_door.join(", ")}`].filter(Boolean).join(" · ")}
                  </span>
                  <span className="flex flex-wrap items-center gap-3">
                    <Bestanden t={t} klein />
                    {ik.beheerder && <KleineActie actie={toestemmingVerwijderen} id={t.id} label="Verwijderen" vraag="Zeker?" />}
                  </span>
                </div>
                <Koppelen id={t.id} groepen={groepen} voorstel={voorstellen.get(t.id) ?? undefined} />
              </li>
            ))}
          </ul>
        </Kaart>
      )}

      {perPloeg.length > 1 && (
        <nav className="flex flex-wrap gap-1.5">
          {perPloeg.map(({ p, spelers }) => {
            const zonder = spelers.filter((s) => !laatste.has(s.id)).length;
            return (
              <a key={p.id} href={`#ploeg-${p.id}`} className="inline-flex items-center gap-1.5 rounded-md border border-zand-300 bg-white px-2.5 py-1 text-sm font-medium hover:border-inkt-600">
                {p.kort}
                <span className={`rounded px-1 text-xs ${zonder ? "bg-primary-50 text-primary-800" : "bg-emerald-50 text-emerald-800"}`}>{zonder ? `${zonder} open` : "✓"}</span>
              </a>
            );
          })}
        </nav>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-white px-4 py-3 text-xs text-inkt-700 shadow-zacht">
        <span className="font-semibold uppercase tracking-wide text-inkt-600">Legende</span>
        {KANALEN.map((k) => (
          <span key={k.id}>
            <b>{KORT[k.id].kop}</b> {KORT[k.id].titel}
          </span>
        ))}
        <span className="flex flex-wrap gap-3 pt-1">
          {(["ja", "nee", "open", "niet_gevraagd"] as const).map((st) => (
            <span key={st} className="inline-flex items-center gap-1">
              <StandTeken stand={st} titel={STAND[st].tekst} /> {STAND[st].tekst}
            </span>
          ))}
        </span>
      </div>

      {perPloeg.map(({ p, spelers }) => {
        const zonder = spelers.filter((s) => !laatste.has(s.id));
        const lijst = zonder.map((s) => `${s.voornaam} ${s.achternaam}: ${basis}/toestemming?voor=${linkToken(s.id)}`).join("\n");
        return (
          <div key={p.id} id={`ploeg-${p.id}`} className="scroll-mt-4">
            <Kaart
              titel={p.kort}
              rechts={
                <span className="flex flex-wrap items-center gap-3 text-sm text-inkt-600">
                  {spelers.length - zonder.length} van {spelers.length} binnen
                  {zonder.length > 0 && <KopieerAlles tekst={lijst} label={`Kopieer ${zonder.length} persoonlijke ${zonder.length === 1 ? "link" : "links"}`} />}
                </span>
              }
            >
              {spelers.length === 0 ? (
                <p className="text-sm text-inkt-600">Geen spelers in deze ploeg.</p>
              ) : (
                <div className="-mx-5 overflow-x-auto px-5">
                  <table className="w-full min-w-[52rem] text-sm">
                    <thead>
                      <tr className="border-b border-zand-200 text-left text-xs uppercase tracking-wide text-inkt-600">
                        <th className="py-2 pr-3 font-semibold">Speler</th>
                        <th className="py-2 pr-3 font-semibold">Formulier</th>
                        {KANALEN.map((k) => (
                          <th key={k.id} title={KORT[k.id].titel} className="px-0.5 py-2 text-center font-semibold">
                            {KORT[k.id].kop}
                          </th>
                        ))}
                        <th className="py-2 pl-3 font-semibold" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zand-100">
                      {spelers.map((s) => {
                        const t = laatste.get(s.id);
                        const stand = standPerKanaal(t);
                        return (
                          <tr key={s.id} className={t ? "" : "bg-primary-50/40"}>
                            <td className="py-2 pr-3">
                              <Link href={`/spelers/speler/${s.id}`} className="font-medium hover:text-primary-700">
                                {s.voornaam} {s.achternaam}
                              </Link>
                            </td>
                            <td className="py-2 pr-3">{t ? <Bron t={t} /> : <span className="text-xs font-semibold text-primary-700">Ontbreekt</span>}</td>
                            {KANALEN.map((k) => (
                              <td key={k.id} className="px-0.5 py-2 text-center">
                                {t ? <StandTeken stand={stand[k.id]} titel={KORT[k.id].titel} /> : <span className="text-zand-300">·</span>}
                              </td>
                            ))}
                            <td className="py-2 pl-3">
                              {t ? (
                                <Bestanden t={t} klein />
                              ) : (
                                <LinkDelen link={`${basis}/toestemming?voor=${linkToken(s.id)}`} voornaam={s.voornaam} ouders={s.ouders} klein />
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Kaart>
          </div>
        );
      })}
    </div>
  );
}
