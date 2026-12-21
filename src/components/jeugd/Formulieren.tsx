"use client";

import { kopieer } from "@/lib/kopieer";
import { useActionState, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { maakUitnodiging, type Uitnodiging } from "@/lib/jeugd/uitnodiging";
import { MailVoorbeeldVenster, type MailVoorbeeld } from "./MailVoorbeeldVenster";
import { REDENEN, UITLEG_MAX } from "@/lib/jeugd/niet-ingevuld";

type Staat = { fout?: string; ok?: string; voorbeeld?: MailVoorbeeld[] } | null;
type Actie = (vorige: Staat, form: FormData) => Promise<Staat>;

export const veld =
  "w-full rounded-lg border border-zand-300 bg-white px-3 py-2.5 text-[15px] text-inkt-900 outline-none focus:border-primary-700 focus:ring-2 focus:ring-primary-700/15";
export const knop =
  "inline-flex items-center justify-center rounded-lg bg-primary-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-800 disabled:opacity-60";
export const knopLicht =
  "inline-flex items-center justify-center rounded-lg border border-zand-300 bg-white px-3 py-2 text-sm font-medium text-inkt-800 hover:border-inkt-600 disabled:opacity-60";

export function Melding({ staat }: { staat: Staat }) {
  if (!staat) return null;
  if (staat.fout) return <p className="rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-800">{staat.fout}</p>;
  return <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{staat.ok}</p>;
}

type PloegKeuze = { id: string; kort: string };

/** Gesprek bij deze evaluatie: enkel op vraag (standaard) of met elke speler. */
function GesprekKeuze({ gekozen = "op_vraag" }: { gekozen?: "op_vraag" | "iedereen" }) {
  const opties = [
    ["op_vraag", "Enkel op vraag", "De ouders duiden aan of ze een gesprek willen. Je kan het per speler verplicht maken."],
    ["iedereen", "Met elke speler", "Je bespreekt de evaluatie met elke speler, zoals op het einde van het seizoen."],
  ] as const;
  return (
    <fieldset className="grid gap-1.5">
      <legend className="text-sm font-medium text-inkt-800">Gesprek</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {opties.map(([waarde, titel, uitleg]) => (
          <label
            key={waarde}
            className="flex cursor-pointer items-start gap-2 rounded-lg border border-zand-300 bg-white p-3 text-sm has-[:checked]:border-primary-700 has-[:checked]:bg-primary-50"
          >
            <input type="radio" name="gesprek" value={waarde} defaultChecked={gekozen === waarde} className="mt-0.5 accent-primary-700" />
            <span className="grid gap-0.5">
              <span className="font-medium text-inkt-900">{titel}</span>
              <span className="text-inkt-700">{uitleg}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function PloegKeuzes({ ploegen, gekozen = [] }: { ploegen: PloegKeuze[]; gekozen?: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {ploegen.map((p) => (
        <label
          key={p.id}
          className="flex cursor-pointer items-center gap-1.5 rounded-md border border-zand-300 bg-white px-2.5 py-1.5 text-sm has-[:checked]:border-primary-700 has-[:checked]:bg-primary-50"
        >
          <input type="checkbox" name="ploegen" value={p.id} defaultChecked={gekozen.includes(p.id)} className="accent-primary-700" />
          {p.kort}
        </label>
      ))}
    </div>
  );
}

export function NieuweRonde({ actie, ploegen, voorstelNaam, voorstelTot }: { actie: Actie; ploegen: PloegKeuze[]; voorstelNaam: string; voorstelTot: string }) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  return (
    <form action={verstuur} className="grid gap-4">
      <label className="grid gap-1 text-sm font-medium text-inkt-800">
        Naam
        <input name="naam" defaultValue={voorstelNaam} required maxLength={120} className={veld} />
      </label>
      <fieldset className="grid gap-1.5">
        <legend className="text-sm font-medium text-inkt-800">Voor welke ploeg</legend>
        <PloegKeuzes ploegen={ploegen} gekozen={ploegen.length === 1 ? [ploegen[0].id] : []} />
      </fieldset>
      <label className="grid gap-1 text-sm font-medium text-inkt-800 sm:w-60">
        In te vullen tot en met
        <input name="open_tot" type="date" defaultValue={voorstelTot} required className={veld} />
      </label>
      <GesprekKeuze />
      <Melding staat={staat} />
      <div>
        <button className={knop} disabled={bezig}>{bezig ? "Even geduld..." : "Verder: vragen"}</button>
      </div>
    </form>
  );
}

export function RondeAanpassen({
  actie,
  id,
  naam,
  tot,
  ploegen,
  gekozen,
  concept,
  gesprek,
}: {
  actie: Actie;
  id: string;
  naam: string;
  tot: string;
  ploegen: PloegKeuze[];
  gekozen: string[];
  concept: boolean;
  gesprek: "op_vraag" | "iedereen";
}) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  return (
    <form action={verstuur} className="grid gap-3">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
        <label className="grid gap-1 text-sm font-medium text-inkt-800">
          Naam
          <input name="naam" defaultValue={naam} required maxLength={120} className={veld} />
        </label>
        <label className="grid gap-1 text-sm font-medium text-inkt-800">
          In te vullen tot en met
          <input name="open_tot" type="date" defaultValue={tot} required className={veld} />
        </label>
      </div>
      {concept && (
        <fieldset className="grid gap-1.5">
          <legend className="text-sm font-medium text-inkt-800">Ploegen</legend>
          <PloegKeuzes ploegen={ploegen} gekozen={gekozen} />
        </fieldset>
      )}
      <GesprekKeuze gekozen={gesprek} />
      <Melding staat={staat} />
      <div>
        <button className={knopLicht} disabled={bezig}>{bezig ? "Bewaren..." : "Bewaar"}</button>
      </div>
    </form>
  );
}

export function Versturen({ actie, id, tot, aantal }: { actie: Actie; id: string; tot: string; aantal: number }) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  const [zeker, setZeker] = useState(false);
  return (
    <form action={verstuur} className="grid gap-3">
      <input type="hidden" name="id" value={id} />
      <label className="grid gap-1 text-sm font-medium text-inkt-800 sm:w-60">
        In te vullen tot en met
        <input name="open_tot" type="date" defaultValue={tot} required className={veld} />
      </label>
      <Melding staat={staat} />
      {zeker ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm">Zodra de evaluatie online staat, liggen de vragen vast. Er vertrekt nog niets: de jeugdcoördinator verstuurt de mails daarna per ploeg via info@kwslinkhout.be. Klaar?</span>
          <button className={knop} disabled={bezig}>{bezig ? "Bezig..." : `Ja, zet online en maak de links voor ${aantal} spelers`}</button>
          <button type="button" className={knopLicht} onClick={() => setZeker(false)}>Nee, nog aanpassen</button>
        </div>
      ) : (
        <div>
          <button type="button" className={knop} onClick={() => setZeker(true)}>Online zetten</button>
        </div>
      )}
    </form>
  );
}

export function VerwijderRonde({
  actie,
  id,
  metAntwoorden,
  label = "Evaluatie verwijderen",
}: {
  actie: Actie;
  id: string;
  metAntwoorden: boolean;
  label?: string;
}) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  const [zeker, setZeker] = useState(false);
  return (
    <form action={verstuur} className="grid gap-2">
      <input type="hidden" name="id" value={id} />
      {zeker ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>{metAntwoorden ? "Alle ingevulde antwoorden gaan mee verloren. Zeker?" : "Deze evaluatie verwijderen?"}</span>
          <button className="rounded-lg bg-primary-700 px-3 py-2 font-semibold text-white" disabled={bezig}>Ja, verwijder</button>
          <button type="button" className={knopLicht} onClick={() => setZeker(false)}>Nee</button>
        </div>
      ) : (
        <div>
          <button type="button" className={knopLicht} onClick={() => setZeker(true)}>{label}</button>
        </div>
      )}
      <Melding staat={staat} />
    </form>
  );
}

export function Besproken({
  actie,
  id,
  besprokenOp,
  vrijgegeven,
  vandaag,
  zonderGesprek = false,
}: {
  actie: Actie;
  id: string;
  besprokenOp: string | null;
  vrijgegeven: boolean;
  vandaag: string;
  /** Geen gesprek nodig: de datum mag leeg blijven. */
  zonderGesprek?: boolean;
}) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  return (
    <div className="grid gap-3">
      <form action={verstuur} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="id" value={id} />
        {zonderGesprek && <input type="hidden" name="zonder_gesprek" value="1" />}
        <label className="grid gap-1 text-sm font-medium text-inkt-800">
          {zonderGesprek ? "Toch besproken? Datum (niet verplicht)" : "Besproken met de speler op"}
          <input name="besproken_op" type="date" defaultValue={besprokenOp ?? (zonderGesprek ? "" : vandaag)} className={veld} />
        </label>
        <label className="flex items-center gap-2 pb-3 text-sm text-inkt-800">
          <input type="checkbox" name="vrijgeven" defaultChecked={vrijgegeven || !besprokenOp} className="accent-primary-700" />
          Verslag tonen aan speler en ouders
        </label>
        <button className={knopLicht} disabled={bezig}>Bewaar</button>
      </form>
      {vrijgegeven && (
        <form action={verstuur}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="intrekken" value="1" />
          <button className="text-sm text-primary-700" disabled={bezig}>Verslag weer verbergen</button>
        </form>
      )}
      <Melding staat={staat} />
    </div>
  );
}

/** De coördinator duidt een vertrouwelijke opmerking aan als afgehandeld, of zet ze terug open. */
export function Afhandelen({ actie, id, af }: { actie: Actie; id: string; af: boolean }) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  return (
    <form action={verstuur} className="grid gap-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="af" value={af ? "0" : "1"} />
      <button
        disabled={bezig}
        className={
          af
            ? "w-fit text-sm font-medium text-primary-700 hover:underline disabled:opacity-60"
            : "inline-flex w-fit items-center gap-1.5 rounded-lg bg-inkt-900 px-3 py-2 text-sm font-semibold text-white hover:bg-inkt-800 disabled:opacity-60"
        }
      >
        {af ? "Terug openzetten" : bezig ? "Bewaren..." : "✓ Afgehandeld"}
      </button>
      {staat?.fout && <span className="text-xs text-primary-800">{staat.fout}</span>}
    </form>
  );
}

/**
 * Antwoorden op een vertrouwelijke opmerking: per mail vanuit KWS Linkhout,
 * ondertekend met de naam van wie antwoordt.
 */
export function Beantwoorden({
  actie,
  id,
  ontvangers,
  naam,
  functie,
  eerder,
}: {
  actie: Actie;
  id: string;
  ontvangers: { adres: string; naam: string; kreegLink: boolean }[];
  naam: string;
  functie: string;
  eerder: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [tekst, setTekst] = useState("");
  const [staat, zetStaat] = useState<Staat>(null);
  // Het voorbeeld met precies de gegevens die daarna vertrekken.
  const [voorbeeld, zetVoorbeeld] = useState<{ mails: MailVoorbeeld[]; form: FormData } | null>(null);
  const [bezig, start] = useTransition();
  const formulier = useRef<HTMLFormElement>(null);
  const bekijk = () => {
    const f = formulier.current;
    if (!f || !f.reportValidity()) return;
    const form = new FormData(f);
    form.set("stap", "voorbeeld");
    zetStaat(null);
    start(async () => {
      const uit = await actie(null, form);
      if (uit?.voorbeeld?.length) zetVoorbeeld({ mails: uit.voorbeeld, form });
      else zetStaat(uit);
    });
  };
  const verstuur = () => {
    if (!voorbeeld) return;
    const form = voorbeeld.form;
    form.set("stap", "verstuur");
    start(async () => {
      const uit = await actie(null, form);
      zetVoorbeeld(null);
      zetStaat(uit);
      if (uit?.ok) {
        setTekst("");
        setOpen(false);
      }
    });
  };
  if (!ontvangers.length) return <p className="text-sm text-inkt-600">Geen mailadres van de ouders bekend: voeg er een toe op de fiche om te antwoorden.</p>;
  const standaard = ontvangers.some((o) => o.kreegLink) ? ontvangers.filter((o) => o.kreegLink) : ontvangers.slice(0, 1);
  if (!open)
    return (
      <div className="grid gap-1">
        <button type="button" onClick={() => setOpen(true)} className={knopLicht + " w-fit"}>
          {eerder ? "Nog eens antwoorden" : "Antwoorden per mail"}
        </button>
        {staat?.ok && <span className="text-xs text-emerald-800">{staat.ok}</span>}
      </div>
    );
  return (
    <form
      ref={formulier}
      onSubmit={(e) => {
        e.preventDefault();
        bekijk();
      }}
      className="grid gap-3 rounded-xl border border-zand-200 bg-zand-50 p-3"
    >
      <input type="hidden" name="id" value={id} />
      <fieldset className="grid gap-1.5">
        <legend className="mb-1 text-sm font-medium text-inkt-900">Naar</legend>
        {ontvangers.map((o) => (
          <label key={o.adres} className="flex min-w-0 items-center gap-2 text-sm text-inkt-800">
            <input type="checkbox" name="naar" value={o.adres} defaultChecked={standaard.includes(o)} className="h-4 w-4 accent-primary-700" />
            <span className="min-w-0 break-all">
              {o.adres} <span className="text-inkt-600">({o.naam}{o.kreegLink ? ", kreeg de evaluatie" : ""})</span>
            </span>
          </label>
        ))}
      </fieldset>
      <label className="grid gap-1">
        <span className="text-sm font-medium text-inkt-900">Je antwoord</span>
        <textarea name="tekst" rows={6} maxLength={4000} required value={tekst} onChange={(e) => setTekst(e.target.value)} className={veld} />
      </label>
      <p className="text-xs leading-relaxed text-inkt-600">
        De mail vertrekt vanuit KWS Linkhout en eindigt met &quot;Vriendelijke groeten, {naam}, {functie}&quot;. De opmerking van de ouders staat eronder, met een knop
        &quot;Reageer&quot;: hun reactie komt dan hier bij het gesprek. Je antwoord is zichtbaar voor alle coördinatoren. Daarna staat de opmerking op
        afgehandeld; een reactie van de ouders zet ze weer open.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={bezig || tekst.trim().length < 2} className={knop}>
          {bezig && !voorbeeld ? "Even geduld..." : "Bekijk de mail"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={knopLicht}>
          Annuleren
        </button>
      </div>
      {staat?.fout && <p className="rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-800">{staat.fout}</p>}
      {voorbeeld && <MailVoorbeeldVenster mails={voorbeeld.mails} bezig={bezig} onVerstuur={verstuur} onSluit={() => zetVoorbeeld(null)} />}
    </form>
  );
}

/**
 * De trainer maakt een gesprek verplicht voor een speler, of laat de ouders
 * weer zelf kiezen.
 */
export function GesprekVerplicht({ actie, ronde, speler, aan }: { actie: Actie; ronde: string; speler: string; aan: boolean }) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  return (
    <form action={verstuur} className="grid gap-1">
      <input type="hidden" name="ronde" value={ronde} />
      <input type="hidden" name="speler" value={speler} />
      <input type="hidden" name="aan" value={aan ? "0" : "1"} />
      <button
        disabled={bezig}
        title={aan ? "De ouders krijgen geen keuze: jij wil een gesprek. Klik om de ouders weer zelf te laten kiezen." : "Maak een gesprek verplicht voor deze speler."}
        className={`w-fit rounded-md border px-2 py-1 text-xs font-medium disabled:opacity-60 ${
          aan ? "border-inkt-900 bg-inkt-900 text-white" : "border-zand-300 bg-white text-inkt-800 hover:border-inkt-600"
        }`}
      >
        {aan ? "Gesprek verplicht ✓" : "Gesprek verplichten"}
      </button>
      {staat?.fout && <span className="text-xs text-primary-800">{staat.fout}</span>}
      {staat?.ok && staat.ok.length > 20 && <span className="max-w-xs text-xs text-amber-900">{staat.ok}</span>}
    </form>
  );
}

/**
 * Gescheiden ouders: de coördinator zet "ouders vullen apart in" aan of uit.
 * Uitzetten vraagt een bevestiging; de uitkomst (bv. waar de mail naar de
 * andere ouder klaarstaat) blijft staan.
 */
export function OudersApart({ actie, speler, aan }: { actie: Actie; speler: string; aan: boolean }) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  const [zeker, setZeker] = useState(false);
  return (
    <form action={verstuur} className="grid gap-1.5">
      <input type="hidden" name="speler" value={speler} />
      <input type="hidden" name="aan" value={aan ? "0" : "1"} />
      {aan && !zeker ? (
        <button type="button" onClick={() => setZeker(true)} className="w-fit text-xs text-inkt-600 hover:text-primary-700">
          Terug samen laten invullen
        </button>
      ) : (
        <span className="flex flex-wrap items-center gap-2">
          {aan && <span className="text-xs">Vanaf de volgende evaluatie weer samen?</span>}
          <button
            disabled={bezig}
            className={`w-fit rounded-md border px-2.5 py-1 text-xs font-medium disabled:opacity-60 ${
              aan ? "border-primary-700 text-primary-700" : "border-zand-300 bg-white text-inkt-800 hover:border-inkt-600"
            }`}
          >
            {aan ? "Ja" : "Ouders vullen apart in"}
          </button>
          {aan && (
            <button type="button" onClick={() => setZeker(false)} className="text-xs text-inkt-600">
              Nee
            </button>
          )}
        </span>
      )}
      {staat?.fout && <span className="text-xs text-primary-800">{staat.fout}</span>}
      {staat?.ok && <span className="max-w-sm text-xs text-emerald-800">{staat.ok}</span>}
    </form>
  );
}

/**
 * Zet de opgemaakte mail op het klembord (html + gewone tekst) en opent een
 * lege mail in het mailprogramma van de trainer. Een mailto-link kan zelf
 * geen opmaak dragen, vandaar de omweg. Lukt het klembord niet, dan gaat de
 * gewone tekst mee in de mail.
 */
async function opgemaakteMail(email: string, u: Uitnodiging, aan: string): Promise<boolean> {
  const m = maakUitnodiging(u, aan);
  let gekopieerd = false;
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([m.html], { type: "text/html" }),
          "text/plain": new Blob([m.tekst], { type: "text/plain" }),
        }),
      ]);
      gekopieerd = true;
    }
  } catch {
    gekopieerd = false;
  }
  const delen = [`subject=${encodeURIComponent(m.onderwerp)}`];
  if (!gekopieerd) delen.push(`body=${encodeURIComponent(m.tekst)}`);
  window.location.href = `mailto:${email}?${delen.join("&")}`;
  return gekopieerd;
}

/** Kopieer- en deelknoppen voor één persoonlijke link. */
export function LinkKnoppen({
  link,
  bericht,
  ontvangers,
  uitnodiging,
}: {
  link: string;
  bericht: string;
  ontvangers: { naam: string; gsm: string | null; email: string | null }[];
  uitnodiging: Uitnodiging;
}) {
  const [gekopieerd, setGekopieerd] = useState<boolean | null>(null);
  const [plakken, setPlakken] = useState(false);
  const tekst = `${bericht}\n${link}`;
  const wa = (gsm: string) => `https://wa.me/${gsm.replace(/[^\d]/g, "").replace(/^0/, "32")}?text=${encodeURIComponent(tekst)}`;
  const voornaam = (naam: string) => (naam === "ouder" ? "" : naam.split(" ")[0]);
  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => kopieer(tekst).then(setGekopieerd)}
          className="rounded-md border border-zand-300 bg-white px-2 py-1 text-xs font-medium hover:border-inkt-600"
        >
          {gekopieerd ? "Gekopieerd" : gekopieerd === false ? "Lukt niet" : "Kopieer"}
        </button>
        {ontvangers.map((o, i) => (
          <span key={i} className="inline-flex gap-1">
            {o.gsm && (
              <a
                href={wa(o.gsm)}
                target="_blank"
                rel="noopener noreferrer"
                title={`WhatsApp naar ${o.naam}`}
                className="rounded-md bg-[#1f7a4d] px-2 py-1 text-xs font-medium text-white hover:bg-[#17603c]"
              >
                WhatsApp {o.naam.split(" ")[0]}
              </a>
            )}
            {o.email && (
              <button
                type="button"
                onClick={() => opgemaakteMail(o.email!, uitnodiging, voornaam(o.naam)).then(setPlakken)}
                title={`Opgemaakte mail naar ${o.naam}`}
                className="rounded-md border border-zand-300 bg-white px-2 py-1 text-xs font-medium hover:border-inkt-600"
              >
                Mail {o.naam.split(" ")[0]}
              </button>
            )}
          </span>
        ))}
      </div>
      {plakken && (
        <p className="rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-900">
          De opgemaakte mail staat op het klembord. Plak hem in de lege mail met Ctrl+V (op gsm: lang drukken en Plakken).
        </p>
      )}
    </div>
  );
}

export function KopieerAlles({ tekst, label }: { tekst: string; label: string }) {
  const [klaar, setKlaar] = useState<boolean | null>(null);
  return (
    <button
      type="button"
      onClick={() => kopieer(tekst).then(setKlaar)}
      className={knopLicht}
    >
      {klaar ? "Gekopieerd" : klaar === false ? "Kopiëren lukt niet" : label}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Fiche

export function NotitieToevoegen({ actie, spelerId }: { actie: Actie; spelerId: string }) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  const [soort, setSoort] = useState<"notitie" | "blessure">("notitie");
  const [sleutel, setSleutel] = useState(0);
  return (
    <form
      key={sleutel}
      action={async (f) => {
        verstuur(f);
        setSleutel((k) => k + 1);
      }}
      className="grid gap-2 rounded-lg bg-zand-50 p-3"
    >
      <input type="hidden" name="speler" value={spelerId} />
      <div className="flex gap-3 text-sm">
        {(
          [
            ["notitie", "Notitie"],
            ["blessure", "Blessure"],
          ] as const
        ).map(([k, t]) => (
          <label key={k} className="flex items-center gap-1.5">
            <input type="radio" name="soort" value={k} checked={soort === k} onChange={() => setSoort(k)} className="accent-primary-700" />
            {t}
          </label>
        ))}
      </div>
      <textarea
        name="tekst"
        rows={2}
        maxLength={2000}
        required
        placeholder={soort === "blessure" ? "Bv. verstuikte enkel, mag lopen maar nog geen duels" : "Bv. gesprek gehad over inzet op training"}
        className={veld}
      />
      {soort === "blessure" && (
        <div className="flex flex-wrap gap-3">
          <label className="grid gap-1 text-xs text-inkt-700">
            Sinds
            <input type="date" name="van" className="rounded-lg border border-zand-300 bg-white px-2 py-1.5 text-sm" />
          </label>
          <label className="grid gap-1 text-xs text-inkt-700">
            Terug op (als gekend)
            <input type="date" name="tot" className="rounded-lg border border-zand-300 bg-white px-2 py-1.5 text-sm" />
          </label>
        </div>
      )}
      <div>
        <button className={knopLicht} disabled={bezig}>Toevoegen</button>
      </div>
      <Melding staat={staat} />
    </form>
  );
}

export function KleineActie({ actie, id, label, vraag }: { actie: Actie; id: string; label: string; vraag?: string }) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  const [zeker, setZeker] = useState(false);
  return (
    <form action={verstuur} className="inline-flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      {vraag && !zeker ? (
        <button type="button" onClick={() => setZeker(true)} className="text-xs text-inkt-600 hover:text-primary-700">
          {label}
        </button>
      ) : (
        <>
          {vraag && <span className="text-xs">{vraag}</span>}
          <button className="text-xs font-medium text-primary-700" disabled={bezig}>
            {vraag ? "Ja" : label}
          </button>
          {vraag && (
            <button type="button" onClick={() => setZeker(false)} className="text-xs text-inkt-600">
              Nee
            </button>
          )}
        </>
      )}
      {staat?.fout && <span className="text-xs text-primary-700">{staat.fout}</span>}
    </form>
  );
}

export function GegevensAanpassen({
  actie,
  spelerId,
  rugnummer,
  voet,
  positie,
}: {
  actie: Actie;
  spelerId: string;
  rugnummer?: number;
  voet?: string;
  positie?: string;
}) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  return (
    <details className="group">
      <summary className="cursor-pointer text-sm font-medium text-primary-700">Positie, voet en rugnummer aanpassen</summary>
      <form action={verstuur} className="mt-3 grid gap-3 rounded-lg bg-zand-50 p-3">
        <input type="hidden" name="speler" value={spelerId} />
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="grid gap-1 text-sm text-inkt-800">
            Positie
            <select name="positie" defaultValue={positie ?? ""} className={veld}>
              <option value="">Niet ingevuld</option>
              <option value="K">Keeper</option>
              <option value="V">Verdediger</option>
              <option value="M">Middenvelder</option>
              <option value="A">Aanvaller</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm text-inkt-800">
            Voorkeursvoet
            <select name="voet" defaultValue={voet ?? ""} className={veld}>
              <option value="">Niet ingevuld</option>
              <option value="rechts">Rechts</option>
              <option value="links">Links</option>
              <option value="beide">Beide</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm text-inkt-800">
            Rugnummer
            <input name="rugnummer" inputMode="numeric" defaultValue={rugnummer ?? ""} maxLength={2} className={veld} />
          </label>
        </div>
        <Melding staat={staat} />
        <div>
          <button className={knopLicht} disabled={bezig}>Bewaar</button>
        </div>
      </form>
    </details>
  );
}

/** Een gsm of e-mail toevoegen die niet (juist) in Spond staat. */
export function ContactToevoegen({ actie, spelerId }: { actie: Actie; spelerId: string }) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  const [wie, setWie] = useState<"speler" | "ouder">("ouder");
  const [sleutel, setSleutel] = useState(0);
  return (
    <details className="group">
      <summary className="cursor-pointer text-sm font-medium text-primary-700">Gsm of e-mail toevoegen</summary>
      <form
        key={sleutel}
        action={async (f) => {
          await verstuur(f);
          setSleutel((k) => k + 1);
        }}
        className="mt-3 grid gap-3 rounded-lg bg-zand-50 p-3"
      >
        <input type="hidden" name="speler" value={spelerId} />
        <div className="flex flex-wrap gap-3 text-sm">
          {(
            [
              ["ouder", "Van een ouder"],
              ["speler", "Van de speler zelf"],
            ] as const
          ).map(([w, label]) => (
            <label key={w} className="flex items-center gap-1.5">
              <input type="radio" name="wie" value={w} checked={wie === w} onChange={() => setWie(w)} className="accent-primary-700" />
              {label}
            </label>
          ))}
        </div>
        {wie === "ouder" && (
          <label className="grid gap-1 text-sm text-inkt-800">
            Naam van de ouder
            <input name="naam" maxLength={80} className={veld} placeholder="Bv. mama Sofie" />
          </label>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm text-inkt-800">
            Gsm
            <input name="gsm" type="tel" inputMode="tel" maxLength={20} className={veld} placeholder="0470 12 34 56" />
          </label>
          <label className="grid gap-1 text-sm text-inkt-800">
            E-mail
            <input name="email" type="email" maxLength={120} className={veld} />
          </label>
        </div>
        <Melding staat={staat} />
        <p className="text-xs text-inkt-600">Blijft staan na elke synchronisatie met Spond, en verschijnt meteen bij de knoppen om links door te sturen.</p>
        <div>
          <button className={knopLicht} disabled={bezig}>Toevoegen</button>
        </div>
      </form>
    </details>
  );
}

/** Een speler als keeper aanduiden in deze ronde: hij krijgt dan de keepersevaluatie. */
export function KeeperKnop({ actie, ronde, speler, aan }: { actie: Actie; ronde: string; speler: string; aan: boolean }) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  return (
    <form action={verstuur} className="grid gap-1">
      <input type="hidden" name="ronde" value={ronde} />
      <input type="hidden" name="speler" value={speler} />
      <input type="hidden" name="aan" value={aan ? "0" : "1"} />
      <button
        disabled={bezig}
        title={aan ? "Krijgt de keepersevaluatie. Klik om terug de vragen voor een veldspeler te geven." : "Duid aan als keeper: trainer en speler krijgen dan de keepersvragen."}
        className={`w-fit rounded-md border px-2 py-1 text-xs font-medium disabled:opacity-60 ${
          aan ? "border-emerald-700 bg-emerald-700 text-white" : "border-zand-300 bg-white text-inkt-800 hover:border-inkt-600"
        }`}
      >
        {aan ? "Keeper ✓" : "Keeper?"}
      </button>
      {staat?.fout && <span className="text-xs text-primary-800">{staat.fout}</span>}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Versturen via info@kwslinkhout.be

/**
 * Verstuurt de mails van één ploeg in één keer via info@kwslinkhout.be. Past de
 * ploeg vandaag niet meer volledig binnen het daglimiet, dan kan het niet.
 */
export function PloegMailen({
  actie,
  ronde,
  ploeg,
  ploegNaam,
  aantal,
  vrij,
  perDag,
}: {
  actie: Actie;
  ronde: string;
  ploeg: string;
  ploegNaam: string;
  aantal: number;
  vrij: number;
  perDag: number;
}) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  // De bevestiging hoort bij de toestand waarin ze gevraagd werd: na het versturen staat de gewone knop er weer.
  const [zekerBij, setZekerBij] = useState<Staat | undefined>(undefined);
  const zeker = zekerBij === staat;
  const setZeker = (ja: boolean) => setZekerBij(ja ? staat : undefined);
  const past = aantal <= vrij;
  return (
    <div className="grid gap-2 rounded-lg border border-zand-200 bg-zand-50 p-3">
      {aantal === 0 ? (
        <p className="text-sm text-inkt-700">Iedereen van {ploegNaam} met een mailadres kreeg zijn mail via info@kwslinkhout.be.</p>
      ) : !past ? (
        <p className="text-sm text-inkt-800">
          {ploegNaam} heeft nog <strong>{aantal}</strong> {aantal === 1 ? "mail" : "mails"} nodig, maar vandaag zijn er nog maar <strong>{vrij}</strong> van de {perDag} vrij.
          Alle mails van een ploeg vertrekken samen: verstuur deze ploeg morgen.
        </p>
      ) : (
        <form action={verstuur} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="ronde" value={ronde} />
          <input type="hidden" name="ploeg" value={ploeg} />
          {!zeker ? (
            <button type="button" onClick={() => setZeker(true)} className={knop} disabled={bezig}>
              Mails versturen naar {ploegNaam} ({aantal})
            </button>
          ) : (
            <>
              <span className="text-sm text-inkt-800">
                Er vertrekken nu {aantal} {aantal === 1 ? "mail" : "mails"} vanaf info@kwslinkhout.be naar de spelers en ouders van {ploegNaam}. Klaar?
              </span>
              <button className={knop} disabled={bezig}>
                {bezig ? "Bezig met versturen..." : "Ja, versturen"}
              </button>
              {!bezig && (
                <button type="button" onClick={() => setZeker(false)} className={knopLicht}>
                  Nee
                </button>
              )}
            </>
          )}
        </form>
      )}
      <p className="text-xs text-inkt-600">
        Vandaag nog {vrij} van de {perDag} evaluatiemails vrij. Antwoorden op de mail komen in de mailbox van info@kwslinkhout.be.
      </p>
      <Melding staat={staat} />
    </div>
  );
}

/**
 * Herinnering voor wie de evaluatiemail kreeg en nog iets open heeft. Eerst
 * het voorbeeld van elke mail, pas daarna versturen.
 */
export function HerinneringMailen({
  actie,
  ronde,
  ploeg,
  ploegNaam,
  aantal,
  netHerinnerd,
  laatste,
  vrij,
}: {
  actie: Actie;
  ronde: string;
  ploeg: string;
  ploegNaam: string;
  aantal: number;
  netHerinnerd: number;
  laatste: string | null;
  vrij: number;
}) {
  const [staat, zetStaat] = useState<Staat>(null);
  const [voorbeeld, zetVoorbeeld] = useState<MailVoorbeeld[] | null>(null);
  const [bezig, start] = useTransition();
  const stuur = (stap: "voorbeeld" | "verstuur") => {
    const form = new FormData();
    form.set("ronde", ronde);
    form.set("ploeg", ploeg);
    form.set("stap", stap);
    start(async () => {
      const uit = await actie(null, form);
      if (stap === "voorbeeld" && uit?.voorbeeld?.length) {
        zetStaat(null);
        zetVoorbeeld(uit.voorbeeld);
      } else {
        zetVoorbeeld(null);
        zetStaat(uit);
      }
    });
  };
  return (
    <div className="grid gap-2 rounded-lg border border-zand-200 bg-white p-3">
      <p className="text-sm text-inkt-800">
        {aantal === 0 ? (
          netHerinnerd ? (
            <>
              Nog {netHerinnerd} {netHerinnerd === 1 ? "adres heeft" : "adressen hebben"} iets open, maar {netHerinnerd === 1 ? "kreeg" : "kregen"} de laatste 20 uur al een
              mail (de uitnodiging of een herinnering). Een herinnering kan daarna.
            </>
          ) : (
            <>Iedereen van {ploegNaam} die de mail kreeg, heeft alles verstuurd.</>
          )
        ) : (
          <>
            <strong>{aantal}</strong> {aantal === 1 ? "adres heeft" : "adressen hebben"} de evaluatie van de speler of de vragen voor de ouders nog niet verstuurd.
            {netHerinnerd > 0 && <> {netHerinnerd} andere kregen de laatste 20 uur al een mail (de uitnodiging of een herinnering).</>}
          </>
        )}
        {laatste && <span className="text-inkt-600"> Laatste herinnering: {laatste}.</span>}
      </p>
      {aantal > 0 &&
        (aantal > vrij ? (
          <p className="text-sm text-inkt-700">Vandaag zijn er nog maar {vrij} mails vrij: verstuur de herinnering morgen.</p>
        ) : (
          <button type="button" onClick={() => stuur("voorbeeld")} disabled={bezig} className={knopLicht + " w-fit"}>
            {bezig && !voorbeeld ? "Even geduld..." : `Herinnering bekijken (${aantal})`}
          </button>
        ))}
      <Melding staat={staat} />
      {voorbeeld && (
        <MailVoorbeeldVenster
          mails={voorbeeld}
          bezig={bezig}
          onVerstuur={() => stuur("verstuur")}
          onSluit={() => zetVoorbeeld(null)}
          uitleg="Van: KWS Linkhout (info@kwslinkhout.be). Enkel met de links die nog open staan."
        />
      )}
    </div>
  );
}

/** Voorbeeld van de mails die de club verstuurt, al opgemaakt op de server. */
export function ClubMailVoorbeeld({ mails }: { mails: { label: string; onderwerp: string; html: string }[] }) {
  const [keuze, setKeuze] = useState(0);
  const [hoogte, setHoogte] = useState(900);
  const kader = useRef<HTMLIFrameElement>(null);
  const meet = useCallback(() => {
    const mail = kader.current?.contentDocument?.body?.firstElementChild;
    const h = mail ? Math.ceil(mail.getBoundingClientRect().height) : 0;
    if (h > 0) setHoogte(h + 2);
  }, []);
  useEffect(() => {
    window.addEventListener("resize", meet);
    return () => window.removeEventListener("resize", meet);
  }, [meet]);
  if (!mails.length) return null;
  const m = mails[Math.min(keuze, mails.length - 1)];
  return (
    <details className="rounded-lg border border-zand-200 bg-white text-sm" onToggle={() => requestAnimationFrame(meet)}>
      <summary className="cursor-pointer px-3 py-2 font-medium text-inkt-800">Zo ziet de mail eruit</summary>
      <div className="grid gap-2 px-3 pb-3">
        {mails.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {mails.map((v, i) => (
              <button
                key={v.label}
                type="button"
                onClick={() => setKeuze(i)}
                className={`rounded-md px-2 py-1 text-xs font-medium ${i === keuze ? "bg-inkt-900 text-white" : "border border-zand-300 bg-white"}`}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}
        <p className="text-xs text-inkt-600">Van: KWS Linkhout &lt;info@kwslinkhout.be&gt; · Onderwerp: {m.onderwerp}</p>
        <iframe
          ref={kader}
          title="Voorbeeld van de mail"
          srcDoc={`<body style="margin:0">${m.html}</body>`}
          onLoad={() => {
            meet();
            setTimeout(meet, 400);
          }}
          scrolling="no"
          style={{ height: hoogte }}
          className="w-full overflow-hidden rounded-md border border-zand-200 bg-white"
        />
      </div>
    </details>
  );
}

/**
 * Een evaluatie afsluiten zonder in te vullen (bv. langdurig gekwetst), met
 * een reden. Staat ze al zo, dan toont het blok de reden en een knop om ze
 * toch in te vullen.
 */
export function NietInvullen({
  actie,
  id,
  voornaam,
  huidig,
  magAanpassen,
}: {
  actie: Actie;
  id: string;
  voornaam: string;
  huidig: { reden: string | null; door: string | null; op: string } | null;
  magAanpassen: boolean;
}) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  const [open, zetOpen] = useState(false);
  const [reden, zetReden] = useState<string>("");

  if (huidig) {
    const op = new Date(huidig.op).toLocaleDateString("nl-BE", { day: "numeric", month: "long", timeZone: "Europe/Brussels" });
    return (
      <div className="grid gap-2 rounded-xl border border-zand-300 bg-zand-50 p-4 text-sm text-inkt-800">
        <p className="font-semibold text-inkt-900">Afgesloten zonder invullen</p>
        <p>
          Reden: {huidig.reden ?? "geen reden opgegeven"}. Afgesloten{huidig.door ? ` door ${huidig.door}` : ""} op {op}.
        </p>
        <p className="text-inkt-600">
          Er komt geen verslag voor {voornaam}. Speler en ouders kunnen hun vragen nog invullen, maar krijgen geen herinneringen meer.
        </p>
        {magAanpassen && (
          <form action={verstuur}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="terug" value="1" />
            <button className={knopLicht} disabled={bezig}>{bezig ? "Even geduld..." : "Toch invullen"}</button>
          </form>
        )}
        <Melding staat={staat} />
      </div>
    );
  }
  if (!magAanpassen) return null;
  if (!open) {
    return (
      <button type="button" onClick={() => zetOpen(true)} className="w-fit text-sm font-medium text-inkt-600 underline decoration-zand-300 underline-offset-4 hover:text-primary-700">
        Kan je deze evaluatie niet invullen? Bijvoorbeeld bij een lange blessure.
      </button>
    );
  }
  return (
    <form action={verstuur} className="grid gap-3 rounded-xl border border-zand-300 bg-white p-4 text-sm">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-0.5">
        <p className="font-semibold text-inkt-900">Afsluiten zonder invullen</p>
        <p className="text-inkt-700">
          Dan telt deze evaluatie niet meer als &quot;nog te doen&quot;. Er komt geen verslag voor {voornaam}. Je kan het later nog ongedaan maken.
        </p>
      </div>
      <fieldset className="grid gap-1.5">
        <legend className="mb-1 font-medium text-inkt-800">Reden</legend>
        {REDENEN.map((r) => (
          <label key={r.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-zand-300 px-3 py-2 has-[:checked]:border-primary-700 has-[:checked]:bg-primary-50">
            <input type="radio" name="reden" value={r.id} checked={reden === r.id} onChange={() => zetReden(r.id)} className="accent-primary-700" />
            {r.tekst}
          </label>
        ))}
      </fieldset>
      <label className="grid gap-1 font-medium text-inkt-800">
        {reden === "andere" ? "Welke reden?" : "Toelichting (niet verplicht)"}
        <input name="uitleg" type="text" maxLength={UITLEG_MAX} required={reden === "andere"} className={veld} placeholder={reden === "gekwetst" ? "Bijvoorbeeld: kruisband, out tot maart" : ""} />
        <span className="text-xs font-normal text-inkt-600">De coördinator ziet de reden. Speler en ouders niet.</span>
      </label>
      <Melding staat={staat} />
      <div className="flex flex-wrap gap-2">
        <button className={knop} disabled={bezig || !reden}>{bezig ? "Even geduld..." : "Afsluiten zonder invullen"}</button>
        <button type="button" onClick={() => zetOpen(false)} className={knopLicht}>Annuleren</button>
      </div>
    </form>
  );
}
