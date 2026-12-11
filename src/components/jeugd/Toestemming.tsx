"use client";

import { kopieer } from "@/lib/kopieer";
import { useActionState, useRef, useState } from "react";
import { KANALEN, type Keuze } from "@/lib/toestemming/velden";
import { aanspreeknaam, maakToestemmingMail } from "@/lib/toestemming/uitnodiging";
import { keuzesBewaren, oplaadPlekken, scanRegistreren, toestemmingKoppelen, toestemmingMailen } from "@/app/spelers/toestemming-acties";
import { Melding, knop, knopLicht, veld } from "./Formulieren";

type Staat = { fout?: string; ok?: string } | null;

/** Ja/Nee per kanaal, zoals in deel 3 van het blad. Velden heten k_<kanaal-id>. */
function KeuzeRaster({ waarden }: { waarden?: Record<string, Keuze> | null }) {
  return (
    <div className="overflow-hidden rounded-lg border border-zand-200">
      <div className="grid grid-cols-[1fr_3.25rem_3.25rem] bg-inkt-900 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-white">
        <span>Kanaal</span>
        <span className="text-center">Ja</span>
        <span className="text-center">Nee</span>
      </div>
      {KANALEN.map((k, i) => (
        <div key={k.id} className={`grid grid-cols-[1fr_3.25rem_3.25rem] items-center px-3 py-1.5 text-sm ${i % 2 ? "bg-white" : "bg-zand-50"}`}>
          <span className="pr-2 leading-snug">{k.label}</span>
          {(["Ja", "Nee"] as const).map((w) => (
            <label key={w} className="grid cursor-pointer place-items-center py-1">
              <input
                type="radio"
                name={`k_${k.id}`}
                value={w}
                defaultChecked={waarden?.[k.id] === w}
                aria-label={`${k.label}: ${w}`}
                className={`h-4 w-4 ${w === "Ja" ? "accent-emerald-700" : "accent-primary-700"}`}
              />
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Een scan of foto van het ondertekende blad opladen, met de keuzes erbij. */
export function ScanOpladen({ spelerId }: { spelerId: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [staat, setStaat] = useState<Staat>(null);
  const [bezig, setBezig] = useState<string | null>(null);
  const [gekozen, setGekozen] = useState<File[]>([]);

  async function verstuur(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Het formulier nu vastnemen: na een await is e.currentTarget leeg.
    const formulier = e.currentTarget;
    setStaat(null);
    if (!gekozen.length) return setStaat({ fout: "Kies eerst de scan of foto's van het blad." });
    try {
      setBezig("Voorbereiden");
      const r = await oplaadPlekken(
        spelerId,
        gekozen.map((f) => ({ naam: f.name, type: f.type, grootte: f.size })),
      );
      if (r.fout || !r.plekken) return setStaat({ fout: r.fout ?? "Opladen lukt niet." });
      for (let i = 0; i < gekozen.length; i++) {
        setBezig(`Opladen ${i + 1} van ${gekozen.length}`);
        const put = await fetch(r.plekken[i].url, { method: "PUT", headers: { "content-type": gekozen[i].type }, body: gekozen[i] });
        if (!put.ok) return setStaat({ fout: `Opladen van ${gekozen[i].name} mislukt (${put.status}).` });
      }
      setBezig("Bewaren");
      const fd = new FormData(formulier);
      fd.delete("bestand");
      fd.set("speler", spelerId);
      fd.set(
        "bestanden",
        JSON.stringify(gekozen.map((f, i) => ({ pad: r.plekken![i].pad, naam: f.name, type: f.type, grootte: f.size }))),
      );
      const uit = await scanRegistreren(null, fd);
      setStaat(uit);
      if (uit?.ok) {
        formRef.current?.reset();
        setGekozen([]);
      }
    } catch (fout) {
      setStaat({ fout: fout instanceof Error ? fout.message : "Er ging iets mis." });
    } finally {
      setBezig(null);
    }
  }

  return (
    <form ref={formRef} onSubmit={verstuur} className="grid gap-3">
      <label className="grid gap-1.5 text-sm">
        <span className="font-medium text-inkt-800">Scan of foto&apos;s van het blad</span>
        <input
          type="file"
          name="bestand"
          multiple
          accept="application/pdf,image/jpeg,image/png,image/heic,image/heif,image/webp"
          onChange={(e) => setGekozen(Array.from(e.target.files ?? []))}
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-inkt-900 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-inkt-800"
        />
        <span className="text-xs text-inkt-600">Pdf of foto, ook rechtstreeks met de camera van je gsm. Twee pagina&apos;s? Kies beide foto&apos;s tegelijk.</span>
      </label>
      {gekozen.length > 0 && (
        <ul className="grid gap-0.5 text-xs text-inkt-700">
          {gekozen.map((f) => (
            <li key={f.name}>
              {f.name} · {(f.size / 1024 / 1024).toFixed(1)} MB
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-1.5">
        <span className="text-sm font-medium text-inkt-800">Keuzes zoals aangekruist op het blad</span>
        <KeuzeRaster />
        <span className="text-xs text-inkt-600">
          Een oud blad zonder de lijn over het tv-scherm: laat die lijn leeg. Geen tijd nu? Laat alles leeg en neem de keuzes later over.
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium text-inkt-800">Datum op het blad</span>
          <input type="date" name="ondertekend" className={veld} max={new Date().toISOString().slice(0, 10)} />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium text-inkt-800">Opmerking</span>
          <input name="opmerking" className={veld} placeholder="Bv. afgegeven aan de afgevaardigde" maxLength={500} />
        </label>
      </div>
      <Melding staat={staat} />
      <div>
        <button className={knop} disabled={Boolean(bezig)}>
          {bezig ? `${bezig}…` : "Toevoegen aan het dossier"}
        </button>
      </div>
    </form>
  );
}

/** Keuzes van een papieren formulier overnemen of verbeteren. */
export function KeuzesAanpassen({ id, keuzes }: { id: string; keuzes: Record<string, Keuze> | null }) {
  const [staat, verstuur, bezig] = useActionState(keuzesBewaren, null);
  return (
    <form action={verstuur} className="grid gap-3">
      <input type="hidden" name="id" value={id} />
      <KeuzeRaster waarden={keuzes} />
      <Melding staat={staat} />
      <div>
        <button className={knop} disabled={bezig}>
          Keuzes bewaren
        </button>
      </div>
    </form>
  );
}

/** Een formulier dat niet vanzelf gekoppeld raakte, aan een speler hangen. */
export function Koppelen({ id, groepen, voorstel }: { id: string; groepen: { ploeg: string; spelers: { id: string; naam: string }[] }[]; voorstel?: string }) {
  const [staat, verstuur, bezig] = useActionState(toestemmingKoppelen, null);
  return (
    <form action={verstuur} className="grid gap-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap gap-2">
        <select name="speler" defaultValue={voorstel ?? ""} className={`${veld} max-w-xs flex-1 py-2`}>
          <option value="">Kies de speler</option>
          {groepen.map((g) => (
            <optgroup key={g.ploeg} label={g.ploeg}>
              {g.spelers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.naam}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <button className={knopLicht} disabled={bezig}>
          Koppelen
        </button>
      </div>
      <Melding staat={staat} />
    </form>
  );
}

/**
 * Een mailto-link kan geen opmaak dragen. Daarom gaat de opgemaakte mail op
 * het klembord en opent er een lege mail met ontvanger en onderwerp. Lukt het
 * klembord niet, dan gaat de gewone tekst mee in de mail.
 */
async function opgemaakteMail(adres: string, m: { onderwerp: string; html: string; tekst: string }): Promise<boolean> {
  let opKlembord = false;
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([m.html], { type: "text/html" }),
          "text/plain": new Blob([m.tekst], { type: "text/plain" }),
        }),
      ]);
      opKlembord = true;
    }
  } catch {
    opKlembord = false;
  }
  const delen = [`subject=${encodeURIComponent(m.onderwerp)}`];
  if (!opKlembord) delen.push(`body=${encodeURIComponent(m.tekst)}`);
  window.location.href = `mailto:${adres}?${delen.join("&")}`;
  return opKlembord;
}

/**
 * Verstuurt de opgemaakte mail rechtstreeks vanaf info@kwslinkhout.be, zonder
 * eigen mailprogramma. Eerst bevestigen, want een verstuurde mail is weg.
 */
function MailVanClub({ spelerId, adres, naam, voornaam, k }: { spelerId: string; adres: string; naam: string; voornaam: string; k: string }) {
  const [staat, actie, bezig] = useActionState(toestemmingMailen, null);
  return (
    <form
      action={actie}
      onSubmit={(e) => {
        if (!window.confirm(`De toestemmingsmail voor ${voornaam} versturen vanaf info@kwslinkhout.be naar ${naam} (${adres})?`)) e.preventDefault();
      }}
      className="inline-flex flex-wrap items-center gap-1.5"
    >
      <input type="hidden" name="speler" value={spelerId} />
      <input type="hidden" name="adres" value={adres} />
      <button
        type="submit"
        disabled={bezig}
        title={`Opgemaakte mail vanaf info@kwslinkhout.be naar ${adres}`}
        className={`rounded-md bg-primary-700 font-medium text-white hover:bg-primary-800 disabled:opacity-60 ${k}`}
      >
        {bezig ? "Versturen..." : `Mail ${naam.split(" ")[0]} vanaf info@`}
      </button>
      {staat?.ok && <span className="text-xs text-emerald-800">{staat.ok}</span>}
      {staat?.fout && <span className="text-xs text-primary-800">{staat.fout}</span>}
    </form>
  );
}

/** De persoonlijke link naar het online formulier, om door te sturen. */
export function LinkDelen({
  link,
  voornaam,
  ouders,
  klein,
  spelerId,
}: {
  link: string;
  voornaam: string;
  ouders: { naam: string; gsm: string | null; email: string | null }[];
  klein?: boolean;
  /** Met een speler erbij vertrekt de mail rechtstreeks vanaf info@kwslinkhout.be. */
  spelerId?: string;
}) {
  const [gekopieerd, setGekopieerd] = useState<boolean | null>(null);
  const [plakken, setPlakken] = useState(false);
  const tekst = `Dag, wil je voor ${voornaam} het formulier over foto's en filmpjes bij KWS Linkhout invullen? Het duurt een paar minuten en je kiest zelf per kanaal wat mag:\n${link}`;
  const wa = (gsm: string) => `https://wa.me/${gsm.replace(/[^\d]/g, "").replace(/^0/, "32")}?text=${encodeURIComponent(tekst)}`;
  const mail = (adres: string, naam: string) =>
    opgemaakteMail(adres, maakToestemmingMail({ voornaam, aan: aanspreeknaam(naam), link, basis: new URL(link).origin })).then(setPlakken);

  const k = klein ? "px-2 py-1 text-xs" : "px-2.5 py-1.5 text-sm";
  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => kopieer(tekst).then(setGekopieerd)}
          className={`rounded-md border border-zand-300 bg-white font-medium hover:border-inkt-600 ${k}`}
        >
          {gekopieerd ? "Gekopieerd" : gekopieerd === false ? "Lukt niet" : "Kopieer link"}
        </button>
        {ouders.map((o, i) => (
          <span key={i} className="inline-flex gap-1.5">
            {o.gsm && (
              <a href={wa(o.gsm)} target="_blank" rel="noopener noreferrer" title={`WhatsApp naar ${o.naam}`} className={`rounded-md bg-[#1f7a4d] font-medium text-white hover:bg-[#17603c] ${k}`}>
                WhatsApp {o.naam.split(" ")[0]}
              </a>
            )}
            {o.email && spelerId && <MailVanClub spelerId={spelerId} adres={o.email} naam={o.naam} voornaam={voornaam} k={k} />}
            {o.email && !spelerId && (
              <button
                type="button"
                onClick={() => mail(o.email!, o.naam)}
                title={`Opgemaakte mail naar ${o.naam}`}
                className={`rounded-md border border-zand-300 bg-white font-medium hover:border-inkt-600 ${k}`}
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
