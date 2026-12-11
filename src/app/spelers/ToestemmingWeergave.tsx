import { KANALEN } from "@/lib/toestemming/velden";
import { KORT, linkToken, standPerKanaal, type Stand, type Toestemming } from "@/lib/jeugd/toestemming";
import type { Speler } from "@/lib/jeugd/gegevens";
import type { Gebruiker } from "@/lib/jeugd/toegang";
import { KeuzesAanpassen, LinkDelen, ScanOpladen } from "@/components/jeugd/Toestemming";
import { KleineActie } from "@/components/jeugd/Formulieren";
import { toestemmingVerwijderen } from "./toestemming-acties";
import { Kaart, datumKort, datumLang } from "./Onderdelen";

/** Het teken per kanaal: vinkje, kruis, vraagteken of streep. */
export const STAND: Record<Stand, { teken: string; tekst: string; kleur: string }> = {
  ja: { teken: "✓", tekst: "Ja", kleur: "bg-emerald-100 text-emerald-800" },
  nee: { teken: "✕", tekst: "Nee", kleur: "bg-primary-100 text-primary-800" },
  open: { teken: "?", tekst: "Keuzes nog over te nemen", kleur: "bg-amber-100 text-amber-900" },
  niet_gevraagd: { teken: "–", tekst: "Stond nog niet op het formulier", kleur: "bg-zand-100 text-inkt-600" },
};

export function StandTeken({ stand, titel }: { stand: Stand; titel: string }) {
  const s = STAND[stand];
  return (
    <span title={`${titel}: ${s.tekst}`} className={`inline-grid h-6 w-6 place-items-center rounded-md text-xs font-bold ${s.kleur}`}>
      {s.teken}
    </span>
  );
}

export function Bron({ t }: { t: Pick<Toestemming, "bron" | "aangemaakt" | "ondertekend"> }) {
  const datum = t.ondertekend ?? t.aangemaakt;
  return t.bron === "online" ? (
    <span className="rounded-md bg-inkt-900 px-2 py-0.5 text-xs font-semibold text-white">Online · {datumKort(datum)}</span>
  ) : (
    <span className="rounded-md bg-zand-200 px-2 py-0.5 text-xs font-semibold text-inkt-800">Papier · {datumKort(datum)}</span>
  );
}

export function Bestanden({ t, klein }: { t: Pick<Toestemming, "id" | "bestanden" | "bron">; klein?: boolean }) {
  return (
    <span className="inline-flex flex-wrap gap-x-3 gap-y-1">
      {t.bestanden.map((b, i) => (
        <a
          key={b.pad}
          href={`/spelers/toestemmingen/bestand/${t.id}/${i}`}
          target="_blank"
          className={`inline-flex items-center gap-1 font-medium text-primary-700 hover:underline ${klein ? "text-xs" : "text-sm"}`}
        >
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
            <path d="M4 1.5h5.5L13 5v9.5H4z" />
            <path d="M9.5 1.5V5H13" />
          </svg>
          {t.bron === "online" ? "Formulier" : t.bestanden.length > 1 ? `Scan ${i + 1}` : "Scan"}
        </a>
      ))}
    </span>
  );
}

/** De kaart op de spelersfiche. */
export function ToestemmingKaart({
  s,
  lijst,
  ik,
  basis,
}: {
  s: Speler;
  lijst: Toestemming[];
  ik: Gebruiker;
  basis: string;
}) {
  const [geldig, ...ouder] = lijst;
  const stand = standPerKanaal(geldig);
  const link = `${basis}/toestemming?voor=${linkToken(s.id)}`;
  const magWeg = (t: Toestemming) => ik.beheerder || (t.bron === "papier" && t.toegevoegd_door === ik.naam);
  return (
    <Kaart titel="Toestemming beeldmateriaal" rechts={geldig ? <Bron t={geldig} /> : <span className="rounded-md bg-primary-50 px-2 py-0.5 text-xs font-semibold text-primary-800">Ontbreekt</span>}>
      {geldig ? (
        <div className="grid gap-3">
          <ul className="grid gap-1">
            {KANALEN.map((k) => (
              <li key={k.id} className="flex items-center gap-2 text-sm">
                <StandTeken stand={stand[k.id]} titel={KORT[k.id].titel} />
                <span className={stand[k.id] === "nee" ? "text-inkt-600 line-through decoration-primary-300" : ""}>{KORT[k.id].titel}</span>
              </li>
            ))}
          </ul>
          <div className="grid gap-1 border-t border-zand-200 pt-3 text-xs text-inkt-600">
            {geldig.ondertekend_door.length > 0 && <span>Ondertekend door {geldig.ondertekend_door.join(", ")}</span>}
            {geldig.bron === "papier" && geldig.toegevoegd_door && <span>Scan toegevoegd door {geldig.toegevoegd_door} op {datumLang(geldig.aangemaakt)}</span>}
            {geldig.opmerking && <span>{geldig.opmerking}</span>}
            <span className="flex flex-wrap items-center gap-3">
              <Bestanden t={geldig} />
              {magWeg(geldig) && <KleineActie actie={toestemmingVerwijderen} id={geldig.id} label="Verwijderen" vraag="Formulier en bestand verwijderen?" />}
            </span>
          </div>
          {geldig.bron === "papier" && (
            <details className="rounded-lg border border-zand-200" open={!geldig.keuzes}>
              <summary className="cursor-pointer px-3 py-2 text-sm font-medium">{geldig.keuzes ? "Keuzes verbeteren" : "Keuzes overnemen van het blad"}</summary>
              <div className="border-t border-zand-200 p-3">
                <KeuzesAanpassen id={geldig.id} keuzes={geldig.keuzes} />
              </div>
            </details>
          )}
        </div>
      ) : (
        <p className="text-sm text-inkt-700">
          Nog geen formulier. Zolang er geen toestemming is, mag je {s.voornaam} niet herkenbaar en uitgelicht in beeld brengen. Sfeerbeelden waar niemand uitgelicht wordt, mogen wel.
        </p>
      )}

      {ouder.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-inkt-600">Eerdere formulieren ({ouder.length})</summary>
          <ul className="mt-2 grid gap-2">
            {ouder.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2">
                <Bron t={t} />
                <Bestanden t={t} klein />
                {magWeg(t) && <KleineActie actie={toestemmingVerwijderen} id={t.id} label="Verwijderen" vraag="Zeker?" />}
              </li>
            ))}
          </ul>
        </details>
      )}

      <details className="rounded-lg border border-zand-200">
        <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Link naar het online formulier sturen</summary>
        <div className="grid gap-2 border-t border-zand-200 p-3">
          <p className="text-xs text-inkt-600">
            Persoonlijke link voor {s.voornaam}: naam en ploeg staan al ingevuld en het formulier komt vanzelf in dit dossier. Stuur hem enkel naar de ouders van {s.voornaam}. Met de rode knop vertrekt de opgemaakte mail meteen vanaf info@kwslinkhout.be.
          </p>
          <LinkDelen
            link={link}
            voornaam={s.voornaam}
            // Zonder ouder met een adres mag de link ook naar de speler zelf.
            ouders={s.ouders.some((o) => o.email) || !s.email ? s.ouders : [...s.ouders, { naam: `${s.voornaam} (zelf)`, gsm: s.gsm, email: s.email }]}
            spelerId={s.id}
          />
        </div>
      </details>

      <details className="rounded-lg border border-zand-200">
        <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Papieren formulier toevoegen (scan of foto)</summary>
        <div className="border-t border-zand-200 p-3">
          <ScanOpladen spelerId={s.id} />
        </div>
      </details>
    </Kaart>
  );
}
