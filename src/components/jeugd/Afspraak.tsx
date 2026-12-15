"use client";

import { useActionState, useMemo, useRef, useState, useTransition } from "react";
import { CalendarCheck, CalendarPlus, Clock, MapPin } from "lucide-react";
import { MailVoorbeeldVenster, type MailVoorbeeld } from "./MailVoorbeeldVenster";
import {
  DUREN,
  MAX_MOMENTEN,
  PLAATSEN,
  dagLang,
  momentKort,
  momentLang,
  nuInBelgie,
  uurKort,
  voorbij,
  voorstelUitAgenda,
  vrijeMomenten,
  type Bezet,
  type Blok,
  type Moment,
} from "@/lib/jeugd/afspraak-tekst";

type Staat = { fout?: string; ok?: string; voorbeeld?: MailVoorbeeld[] } | null;
type Actie = (vorige: Staat, form: FormData) => Promise<Staat>;

const veld =
  "w-full min-w-0 rounded-lg border border-zand-300 bg-white px-3 py-2.5 text-[15px] text-inkt-900 outline-none focus:border-primary-700 focus:ring-2 focus:ring-primary-700/15";
const knop =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-800 disabled:opacity-60";
const knopLicht =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-zand-300 bg-white px-3 py-2 text-sm font-medium text-inkt-800 hover:border-inkt-600 disabled:opacity-60";

function Melding({ staat }: { staat: Staat }) {
  if (!staat) return null;
  if (staat.fout) return <p className="rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-800">{staat.fout}</p>;
  return <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{staat.ok}</p>;
}

export type AfspraakInfo = {
  momenten: Moment[];
  duur: number;
  uitleg: string | null;
  versie: number;
  gekozen: number | null;
  gekozen_door: string | null;
  antwoord: string | null;
};

/** Wat er afgesproken is, kort: voor de overzichten van trainer en coördinator. */
export function AfspraakLabel({ a }: { a: Pick<AfspraakInfo, "momenten" | "gekozen"> | null }) {
  if (!a) return null;
  const m = a.gekozen !== null && a.gekozen >= 0 ? a.momenten[a.gekozen] : null;
  if (m)
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${voorbij(m.op) ? "bg-zand-100 text-inkt-700" : "bg-emerald-100 text-emerald-900"}`}
      >
        <CalendarCheck className="h-3.5 w-3.5" /> {momentKort(m.op)}
      </span>
    );
  if (a.gekozen === -1) return <span className="rounded-md bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-800">Geen moment past</span>;
  return <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Wacht op keuze ouders</span>;
}

/** De stand van de afspraak, uitgebreid: voor de trainer op de pagina van de speler. */
export function AfspraakStand({ a, agendaLink }: { a: AfspraakInfo; agendaLink?: string }) {
  const m = a.gekozen !== null && a.gekozen >= 0 ? a.momenten[a.gekozen] : null;
  if (m)
    return (
      <div className="grid gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-950">
        <p className="flex items-center gap-2 font-semibold">
          <CalendarCheck className="h-4 w-4 shrink-0" /> Afgesproken: {momentLang(m.op)}
        </p>
        <p className="flex items-center gap-2">
          <MapPin className="h-4 w-4 shrink-0" /> {m.waar} · ongeveer {a.duur} minuten
        </p>
        {a.gekozen_door && <p className="text-emerald-900/80">Gekozen door {a.gekozen_door}.</p>}
        {agendaLink && (
          <a href={agendaLink} className="flex w-fit items-center gap-1.5 font-medium text-emerald-900 underline">
            <CalendarPlus className="h-4 w-4" /> In mijn agenda zetten
          </a>
        )}
      </div>
    );
  if (a.gekozen === -1)
    return (
      <div className="grid gap-1 rounded-lg border border-primary-200 bg-primary-50 p-3 text-sm text-primary-900">
        <p className="font-semibold">
          Geen van de momenten past
          {a.gekozen_door ? ` (${a.gekozen_door})` : ""}.
        </p>
        {a.antwoord && <p className="whitespace-pre-wrap">“{a.antwoord}”</p>}
        <p>Stel andere momenten voor, of bel de ouders.</p>
      </div>
    );
  return (
    <div className="grid gap-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
      <p className="font-semibold">Voorgesteld, de ouders kozen nog niet:</p>
      <ul className="grid gap-0.5">
        {a.momenten.map((x) => (
          <li key={x.op} className={voorbij(x.op) ? "text-amber-900/60 line-through" : ""}>
            {momentKort(x.op)} · {x.waar}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Hoeveel vrije momenten uit de agenda we tonen. */
const MAX_VRIJ_TONEN = 40;

/**
 * De trainer stelt een tot vier momenten voor. Staan er blokken in zijn
 * agenda, dan staan de vrije momenten eruit klaar en zijn er al een paar
 * aangevinkt; hij kan er ook zelf een intikken.
 */
export function MomentenVoorstellen({
  actie,
  ronde,
  speler,
  voornaam,
  vorige,
  open = true,
  blokken = [],
  bezet = [],
}: {
  actie: Actie;
  ronde: string;
  speler: string;
  voornaam: string;
  vorige?: Pick<AfspraakInfo, "duur" | "uitleg"> & { waar?: string };
  open?: boolean;
  blokken?: Blok[];
  bezet?: Bezet[];
}) {
  const [duur, zetDuur] = useState<number>(vorige?.duur ?? 30);
  const vrij = useMemo(() => vrijeMomenten(blokken, duur, bezet).slice(0, MAX_VRIJ_TONEN), [blokken, duur, bezet]);
  const [aangevinkt, zetAangevinkt] = useState<string[]>(() => voorstelUitAgenda(vrij).map((m) => m.op));
  const kiesDuur = (d: number) => {
    zetDuur(d);
    zetAangevinkt(voorstelUitAgenda(vrijeMomenten(blokken, d, bezet).slice(0, MAX_VRIJ_TONEN)).map((m) => m.op));
  };
  const vrijPerDag = useMemo(() => {
    const dagen = new Map<string, Moment[]>();
    for (const m of vrij) dagen.set(m.op.slice(0, 10), [...(dagen.get(m.op.slice(0, 10)) ?? []), m]);
    return [...dagen.entries()];
  }, [vrij]);
  const [zichtbaar, zet] = useState(open);
  const [staat, zetStaat] = useState<Staat>(null);
  // Eerst de mail bekijken; versturen gebeurt met precies dezelfde gegevens.
  const [voorbeeld, zetVoorbeeld] = useState<{
    mails: MailVoorbeeld[];
    form: FormData;
  } | null>(null);
  const [bezig, start] = useTransition();
  const formulier = useRef<HTMLFormElement>(null);
  const bekijk = () => {
    const f = formulier.current;
    if (!f || !f.reportValidity()) return;
    const form = new FormData(f);
    form.set("stap", "voorbeeld");
    zetStaat(null);
    start(async () => {
      const r = await actie(null, form);
      if (r?.voorbeeld?.length) zetVoorbeeld({ mails: r.voorbeeld, form });
      else zetStaat(r);
    });
  };
  const verstuur = () => {
    if (!voorbeeld) return;
    const form = voorbeeld.form;
    form.set("stap", "verstuur");
    start(async () => {
      const r = await actie(null, form);
      zetVoorbeeld(null);
      zetStaat(r);
      if (r?.ok) zet(false);
    });
  };
  const [aantal, zetAantal] = useState(vrij.length ? 0 : 2);
  const zelfMax = MAX_MOMENTEN - aangevinkt.length;
  const vandaag = nuInBelgie().slice(0, 10);
  if (!zichtbaar)
    return (
      <div className="grid gap-2">
        <button type="button" className={knopLicht + " w-fit"} onClick={() => zet(true)}>
          <CalendarPlus className="h-4 w-4" /> Andere momenten voorstellen
        </button>
        <Melding staat={staat} />
      </div>
    );
  return (
    <form
      ref={formulier}
      onSubmit={(e) => {
        e.preventDefault();
        bekijk();
      }}
      className="grid gap-3 rounded-lg border border-zand-200 bg-white p-3"
    >
      <input type="hidden" name="ronde" value={ronde} />
      <input type="hidden" name="speler" value={speler} />
      <div className="grid gap-0.5">
        <p className="text-sm font-semibold text-inkt-900">Momenten voorstellen aan de ouders van {voornaam}</p>
        <p className="text-xs text-inkt-600">
          De ouders krijgen een mail en een melding in Mijn KWS, en kiezen er een. Jij krijgt een mail met een agenda-uitnodiging.
        </p>
      </div>
      <datalist id="kws-plaatsen">
        {PLAATSEN.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      {vrij.length > 0 && (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium text-inkt-900">
            Uit je agenda{" "}
            <span className="font-normal text-inkt-600">
              ({aangevinkt.length} van maximaal {MAX_MOMENTEN} aangevinkt)
            </span>
          </legend>
          {vrijPerDag.map(([dag, lijst]) => (
            <div key={dag} className="grid gap-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-inkt-600 first-letter:uppercase">
                {dagLang(dag)} · {lijst[0].waar}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {lijst.map((m) => {
                  const aan = aangevinkt.includes(m.op);
                  const vol = !aan && aangevinkt.length + aantal >= MAX_MOMENTEN;
                  return (
                    <label
                      key={m.op}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm ${aan ? "border-primary-700 bg-primary-50 font-semibold text-primary-900" : vol ? "border-zand-200 text-inkt-500" : "cursor-pointer border-zand-300 bg-white text-inkt-800 hover:border-inkt-600"}`}
                    >
                      <input
                        type="checkbox"
                        name="vrij"
                        value={`${m.op}|${m.waar}`}
                        checked={aan}
                        disabled={vol}
                        onChange={() => zetAangevinkt((x) => (aan ? x.filter((o) => o !== m.op) : [...x, m.op]))}
                        className="h-3.5 w-3.5 accent-primary-700"
                      />
                      {uurKort(m.op)}
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
          <p className="text-xs text-inkt-600">
            Enkel wat nog vrij is: momenten die een ander gezin al koos, staan er niet bij. Kiezen twee gezinnen hetzelfde moment, dan heeft wie eerst kiest
            het.
          </p>
        </fieldset>
      )}
      {vrij.length > 0 && aantal === 0 && zelfMax > 0 && (
        <button type="button" className={knopLicht + " w-fit"} onClick={() => zetAantal(1)}>
          + Zelf een moment intikken
        </button>
      )}
      {blokken.length === 0 && (
        <p className="text-xs text-inkt-600">
          Tip: zet bij Trainer, Mijn agenda wanneer je tijd hebt. Dan staan de vrije momenten hier klaar om aan te vinken.
        </p>
      )}
      {aantal > 0 && (
        <ol className="grid gap-2">
          {Array.from({ length: aantal }, (_, i) => (
            <li key={i} className="grid grid-cols-[1.5rem_minmax(0,1fr)] items-start gap-2">
              <span className="mt-2.5 text-center text-sm font-bold text-primary-700">{i + 1}</span>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,10rem)_minmax(0,7rem)_minmax(0,1fr)]">
                <input
                  type="date"
                  name={`dag_${i}`}
                  min={vandaag}
                  required={i === 0 && !aangevinkt.length}
                  aria-label={`Datum moment ${i + 1}`}
                  className={veld}
                />
                <input type="time" name={`uur_${i}`} step={900} required={i === 0 && !aangevinkt.length} aria-label={`Uur moment ${i + 1}`} className={veld} />
                <input
                  name={`waar_${i}`}
                  list="kws-plaatsen"
                  defaultValue={vorige?.waar ?? PLAATSEN[0]}
                  maxLength={120}
                  aria-label={`Plaats moment ${i + 1}`}
                  className={veld}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
      {aantal > 0 && (
        <div className="flex flex-wrap gap-2">
          {aantal > 0 && aantal < zelfMax && (
            <button type="button" className={knopLicht} onClick={() => zetAantal((x) => x + 1)}>
              + Nog een moment
            </button>
          )}
          {(aantal > 1 || (aantal === 1 && vrij.length > 0)) && (
            <button type="button" className="text-sm text-inkt-600 hover:underline" onClick={() => zetAantal((x) => x - 1)}>
              Laatste moment weg
            </button>
          )}
        </div>
      )}
      <label className="grid w-fit gap-1 text-sm font-medium text-inkt-800">
        Duur
        <select name="duur" value={duur} onChange={(e) => kiesDuur(Number(e.target.value))} className={veld}>
          {DUREN.map((d) => (
            <option key={d} value={d}>
              ongeveer {d} minuten
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-medium text-inkt-800">
        Woordje erbij (niet verplicht)
        <textarea name="uitleg" rows={2} maxLength={1000} defaultValue={vorige?.uitleg ?? ""} className={veld} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button className={knop} disabled={bezig}>
          {bezig && !voorbeeld ? "Even geduld…" : "Bekijk de mail"}
        </button>
        {!open && (
          <button type="button" className="text-sm text-inkt-600 hover:underline" onClick={() => zet(false)}>
            Annuleren
          </button>
        )}
      </div>
      <Melding staat={staat} />
      {voorbeeld && (
        <MailVoorbeeldVenster
          mails={voorbeeld.mails}
          bezig={bezig}
          onVerstuur={verstuur}
          onSluit={() => zetVoorbeeld(null)}
          uitleg="Van: KWS Linkhout (info@kwslinkhout.be). De ouders kiezen een moment via de knop; jij krijgt dan een mail met een agenda-uitnodiging."
        />
      )}
    </form>
  );
}

/** Een knopje om het voorstel in te trekken. */
export function MomentenSchrappen({ actie, ronde, speler }: { actie: Actie; ronde: string; speler: string }) {
  const [staat, verstuur, bezig] = useActionState(actie, null);
  const [zeker, zet] = useState(false);
  return (
    <form action={verstuur} className="grid gap-1">
      <input type="hidden" name="ronde" value={ronde} />
      <input type="hidden" name="speler" value={speler} />
      {zeker ? (
        <span className="flex flex-wrap items-center gap-2 text-sm">
          De ouders zien de momenten dan niet meer. Zeker?
          <button className="font-semibold text-primary-700" disabled={bezig}>
            Ja, schrappen
          </button>
          <button type="button" className="text-inkt-600" onClick={() => zet(false)}>
            Nee
          </button>
        </span>
      ) : (
        <button type="button" className="w-fit text-sm text-primary-700 hover:underline" onClick={() => zet(true)}>
          Momenten schrappen
        </button>
      )}
      {staat?.fout && <span className="text-xs text-primary-800">{staat.fout}</span>}
    </form>
  );
}

/** De ouders kiezen een moment (via hun link of in Mijn KWS). */
export function MomentKiezen({
  actie,
  verborgen,
  a,
  trainer,
  door,
  agendaLink,
  bezet = [],
}: {
  actie: Actie;
  verborgen: Record<string, string>;
  a: AfspraakInfo;
  trainer: string;
  door: string;
  agendaLink?: string;
  /** Momenten die intussen door een ander gezin gekozen zijn (volgnummers). */
  bezet?: number[];
}) {
  const [wijzigen, zetWijzigen] = useState(false);
  const [staat, verstuur, bezig] = useActionState(async (vorige: Staat, form: FormData) => {
    const r = await actie(vorige, form);
    if (r?.ok) zetWijzigen(false);
    return r;
  }, null);
  const gekozen = a.gekozen !== null && a.gekozen >= 0 ? a.momenten[a.gekozen] : null;
  const [keuze, zetKeuze] = useState<string>(a.gekozen === -1 ? "geen" : a.gekozen !== null ? String(a.gekozen) : "");
  const meer = a.momenten.length > 1;

  if (gekozen && !wijzigen && !staat?.fout)
    return (
      <div className="grid gap-3">
        <div className="grid gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-emerald-950">
          <p className="flex items-center gap-2 text-lg font-bold">
            <CalendarCheck className="h-5 w-5 shrink-0" /> {momentLang(gekozen.op)}
          </p>
          <p className="flex items-center gap-2 text-sm">
            <MapPin className="h-4 w-4 shrink-0" /> {gekozen.waar}
          </p>
          <p className="flex items-center gap-2 text-sm">
            <Clock className="h-4 w-4 shrink-0" /> ongeveer {a.duur} minuten, met {trainer}
          </p>
          {agendaLink && (
            <a href={agendaLink} className={knopLicht + " mt-1 w-fit"}>
              <CalendarPlus className="h-4 w-4" /> In mijn agenda zetten
            </a>
          )}
        </div>
        {staat?.ok && <Melding staat={staat} />}
        {!voorbij(gekozen.op) && (
          <button type="button" className="w-fit text-sm font-medium text-primary-700 hover:underline" onClick={() => zetWijzigen(true)}>
            Toch een ander moment nodig?
          </button>
        )}
      </div>
    );

  return (
    <form action={verstuur} className="grid gap-3">
      {Object.entries(verborgen).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input type="hidden" name="versie" value={a.versie} />
      {a.uitleg && <p className="whitespace-pre-wrap border-l-4 border-zand-300 pl-3 text-[15px] text-inkt-800">{a.uitleg}</p>}
      <div role="radiogroup" aria-label="Moment voor het gesprek" className="grid gap-2">
        {a.momenten.map((m, i) => {
          const voorbijMoment = voorbij(m.op);
          const weg = voorbijMoment || (bezet.includes(i) && a.gekozen !== i);
          return (
            <label
              key={m.op}
              className={`flex items-start gap-3 rounded-lg border p-3 ${weg ? "cursor-not-allowed border-zand-200 bg-zand-50 text-inkt-500" : "cursor-pointer border-zand-300 bg-white has-[:checked]:border-primary-700 has-[:checked]:bg-primary-50"}`}
            >
              <input
                type="radio"
                name="keuze"
                value={i}
                disabled={weg}
                checked={keuze === String(i)}
                onChange={() => zetKeuze(String(i))}
                className="mt-1 accent-primary-700"
              />
              <span className="grid gap-0.5">
                <span className="font-semibold first-letter:uppercase">{momentLang(m.op)}</span>
                <span className="text-sm text-inkt-600">
                  {m.waar} · ongeveer {a.duur} minuten
                  {voorbijMoment ? " · voorbij" : weg ? " · niet meer vrij" : ""}
                </span>
              </span>
            </label>
          );
        })}
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-zand-300 bg-white p-3 has-[:checked]:border-primary-700 has-[:checked]:bg-primary-50">
          <input type="radio" name="keuze" value="geen" checked={keuze === "geen"} onChange={() => zetKeuze("geen")} className="mt-1 accent-primary-700" />
          <span className="font-semibold">{meer ? "Geen enkel moment past" : "Dit moment past niet"}</span>
        </label>
      </div>
      {keuze === "geen" && (
        <label className="grid gap-1 text-sm font-medium text-inkt-800">
          Wanneer lukt het wel?
          <textarea name="antwoord" rows={3} maxLength={1000} required defaultValue={a.antwoord ?? ""} className={veld} />
        </label>
      )}
      <label className="grid gap-1 text-sm font-medium text-inkt-800">
        Je naam (niet verplicht)
        <input name="door" defaultValue={door} maxLength={120} className={veld} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button className={knop} disabled={bezig || !keuze}>
          {bezig ? "Bewaren…" : keuze === "geen" ? "Doorsturen" : "Dit moment kiezen"}
        </button>
        {gekozen && (
          <button type="button" className="text-sm text-inkt-600 hover:underline" onClick={() => zetWijzigen(false)}>
            Annuleren
          </button>
        )}
      </div>
      <Melding staat={staat} />
    </form>
  );
}

/** De trainer zet een blok in zijn agenda waarin hij tijd heeft voor gesprekken. */
export function BeschikbaarheidToevoegen({ actie }: { actie: Actie }) {
  const formulier = useRef<HTMLFormElement>(null);
  const [staat, verstuur, bezig] = useActionState(async (vorige: Staat, form: FormData) => {
    const r = await actie(vorige, form);
    if (r?.ok) formulier.current?.reset();
    return r;
  }, null);
  const vandaag = nuInBelgie().slice(0, 10);
  return (
    <form ref={formulier} action={verstuur} className="grid gap-3 rounded-lg border border-zand-200 bg-zand-50 p-3">
      <p className="text-sm font-semibold text-inkt-900">Wanneer heb je tijd voor gesprekken?</p>
      <datalist id="kws-plaatsen-agenda">
        {PLAATSEN.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,10rem)_minmax(0,6.5rem)_minmax(0,6.5rem)_minmax(0,1fr)_auto] sm:items-end">
        <label className="grid gap-1 text-xs font-medium text-inkt-700">
          Datum
          <input type="date" name="datum" min={vandaag} required className={veld} />
        </label>
        <label className="grid gap-1 text-xs font-medium text-inkt-700">
          Van
          <input type="time" name="van" step={900} required className={veld} />
        </label>
        <label className="grid gap-1 text-xs font-medium text-inkt-700">
          Tot
          <input type="time" name="tot" step={900} required className={veld} />
        </label>
        <label className="grid gap-1 text-xs font-medium text-inkt-700">
          Waar
          <input name="waar" list="kws-plaatsen-agenda" defaultValue={PLAATSEN[0]} maxLength={120} required className={veld} />
        </label>
        <button className={knop} disabled={bezig}>
          {bezig ? "Bewaren…" : "Toevoegen"}
        </button>
      </div>
      <Melding staat={staat} />
    </form>
  );
}
