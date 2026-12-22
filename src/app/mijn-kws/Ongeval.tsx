"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileUp, Siren } from "lucide-react";
import { ongevalMelden, opladenKlaar, opladenStart, type OngevalStaat } from "./ongeval-acties";

const MAX = 10 * 1024 * 1024;
const PER_EXTENSIE: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", heic: "image/heic", heif: "image/heif", webp: "image/webp" };

const veld = "w-full rounded-xl border border-zand-300 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-100";

/** Stap 1: de gegevens van het ongeval. Daarna staat het formulier van de bond klaar om af te drukken. */
export function OngevalFormulier({ spelerId, voornaam, vandaag, jij }: { spelerId: string; voornaam: string; vandaag: string; jij: boolean }) {
  const [open, zet] = useState(false);
  const [staat, actie, bezig] = useActionState(async (vorige: OngevalStaat, form: FormData) => {
    const r = await ongevalMelden(vorige, form);
    if (r?.id) zet(false);
    return r;
  }, null);

  if (!open)
    return (
      <div className="grid gap-3">
        {staat?.ok && (
          <div className="grid gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-sm font-medium text-emerald-900">{staat.ok}</p>
            {staat.id && (
              <a
                href={`/mijn-kws/ongeval/${staat.id}/getuigschrift`}
                target="_blank"
                rel="noopener"
                className="flex w-fit items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800"
              >
                <Download className="h-4 w-4" /> Formulier afdrukken (pdf)
              </a>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => zet(true)}
          className="flex w-fit items-center gap-1.5 rounded-xl bg-primary-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-800"
        >
          <Siren className="h-4 w-4" /> Formulier voor een ongeval maken
        </button>
      </div>
    );

  return (
    <form action={actie} className="grid gap-3 rounded-xl border border-zand-200 bg-zand-50 p-4">
      <input type="hidden" name="speler" value={spelerId} />
      <p className="text-sm text-inkt-700">
        Vul in wat er gebeurde. Daarmee maken we het formulier van de bond al half in orde, zodat je het meteen kunt afdrukken. Er gaat nu nog niets
        naar de club; dat gebeurt pas als je het ingevulde formulier oplaadt.
      </p>
      <label className="grid gap-1 text-sm">
        <span className="font-medium">Datum van het ongeval</span>
        <input type="date" name="datum" required max={vandaag} defaultValue={vandaag} className={veld.replace("w-full", "w-fit")} />
      </label>
      <fieldset className="grid gap-1 text-sm">
        <legend className="mb-1 font-medium">Wanneer gebeurde het?</legend>
        <div className="flex flex-wrap gap-2">
          {[
            ["training", "Op training"],
            ["wedstrijd", "Tijdens een wedstrijd"],
            ["andere", "Andere clubactiviteit"],
          ].map(([w, t]) => (
            <label key={w} className="flex cursor-pointer items-center gap-2 rounded-xl border border-zand-300 bg-white px-3 py-2 has-[:checked]:border-primary-600 has-[:checked]:bg-primary-50">
              <input type="radio" name="tijdens" value={w} required className="accent-primary-700" /> {t}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="grid gap-1 text-sm">
        <span className="font-medium">Wat gebeurde er?</span>
        <span className="text-xs text-inkt-600">
          Hoe en waar het gebeurde, bijvoorbeeld een trap, een val, de voet verzwikt of de bal op de neus. Dit komt op het formulier van de bond.
        </span>
        <textarea name="beschrijving" required minLength={5} maxLength={3000} rows={4} className={`${veld} leading-relaxed`} />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="font-medium">Letsel (als je het al weet)</span>
        <input name="letsel" maxLength={500} placeholder={jij ? "bv. verstuikte enkel" : `bv. ${voornaam} heeft een verstuikte enkel`} className={veld} />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="font-medium">Telefoon (niet verplicht)</span>
        <span className="text-xs text-inkt-600">Zodat de club je kan bellen als er iets ontbreekt.</span>
        <input name="telefoon" type="tel" maxLength={40} autoComplete="tel" className={`${veld} sm:max-w-xs`} />
      </label>
      {staat?.fout && <p className="text-sm font-medium text-primary-800">{staat.fout}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={bezig} className="rounded-xl bg-primary-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-800 disabled:opacity-60">
          {bezig ? "Even geduld…" : "Formulier klaarmaken"}
        </button>
        <button type="button" onClick={() => zet(false)} className="text-sm font-medium text-inkt-600 hover:underline">
          Annuleren
        </button>
      </div>
    </form>
  );
}

/**
 * Een iPhone-foto (heic) in de browser omzetten naar jpg: de server kan heic
 * niet lezen en maakt van de foto een pdf voor de club. Safari kan heic wel
 * openen (en zet de foto meteen rechtop). Lukt het niet, dan gaat het
 * origineel mee.
 */
async function heicNaarJpg(f: File): Promise<File> {
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  if (!/^image\/hei[cf]$/.test(f.type) && ext !== "heic" && ext !== "heif") return f;
  try {
    const beeld = await createImageBitmap(f);
    const schaal = Math.min(1, 2400 / Math.max(beeld.width, beeld.height));
    const doek = document.createElement("canvas");
    doek.width = Math.round(beeld.width * schaal);
    doek.height = Math.round(beeld.height * schaal);
    doek.getContext("2d")!.drawImage(beeld, 0, 0, doek.width, doek.height);
    beeld.close();
    const blob = await new Promise<Blob | null>((ok) => doek.toBlob(ok, "image/jpeg", 0.88));
    if (!blob) return f;
    return new File([blob], f.name.replace(/\.hei[cf]$/i, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return f;
  }
}

/**
 * Het ingevulde getuigschrift opladen: een foto of scan, rechtstreeks naar de
 * private opslag. Meerdere bestanden kan (voor- en achterkant).
 */
export function Opladen({ spelerId, ongevalId, eerste }: { spelerId: string; ongevalId: string; eerste: boolean }) {
  const kiezer = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [bezig, zetBezig] = useState<string | null>(null);
  const [melding, zetMelding] = useState<{ ok?: string; fout?: string } | null>(null);

  async function een(origineel: File): Promise<{ ok?: string; fout?: string }> {
    const f = await heicNaarJpg(origineel);
    const type = f.type || PER_EXTENSIE[f.name.split(".").pop()?.toLowerCase() ?? ""] || "";
    if (!type || !Object.values(PER_EXTENSIE).includes(type)) return { fout: `${f.name}: laad een pdf of een foto (jpg, png, heic) op.` };
    if (f.size > MAX) return { fout: `${f.name} is groter dan 10 MB. Neem een kleinere foto of scan.` };
    const start = await opladenStart({ speler: spelerId, ongeval: ongevalId, type, grootte: f.size });
    if ("fout" in start) return { fout: start.fout };
    const r = await fetch(start.url, { method: "PUT", headers: { "content-type": type, "x-upsert": "false" }, body: f }).catch(() => null);
    if (!r?.ok) return { fout: `${f.name} kwam niet aan. Controleer je verbinding en probeer opnieuw.` };
    return opladenKlaar({ speler: spelerId, ongeval: ongevalId, pad: start.pad, naam: f.name });
  }

  async function gekozen(lijst: FileList | null) {
    if (!lijst?.length) return;
    zetMelding(null);
    let laatste: { ok?: string; fout?: string } = {};
    for (const [i, f] of [...lijst].entries()) {
      zetBezig(lijst.length > 1 ? `Bezig met ${i + 1} van ${lijst.length}…` : "Bezig met opladen…");
      try {
        laatste = await een(f);
      } catch {
        laatste = { fout: "Opladen mislukt. Probeer opnieuw." };
      }
      if (laatste.fout) break;
    }
    zetBezig(null);
    zetMelding(laatste);
    if (kiezer.current) kiezer.current.value = "";
    router.refresh();
  }

  return (
    <div className="grid gap-2">
      <input
        ref={kiezer}
        type="file"
        multiple
        accept="application/pdf,image/*"
        className="hidden"
        onChange={(e) => gekozen(e.target.files)}
      />
      <button
        type="button"
        disabled={bezig !== null}
        onClick={() => kiezer.current?.click()}
        className="flex w-fit items-center gap-1.5 rounded-xl bg-inkt-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-700 disabled:opacity-60"
      >
        <FileUp className="h-4 w-4" /> {bezig ?? (eerste ? "Ingevuld formulier opladen en doorsturen" : "Nog een bestand opladen")}
      </button>
      <p className="text-xs text-inkt-600">Een pdf of een duidelijke foto (scherp, het hele blad in beeld), maximaal 10 MB. Voor- en achterkant mag allebei.</p>
      {melding?.fout && <p className="text-sm font-medium text-primary-800">{melding.fout}</p>}
      {melding?.ok && <p className="text-sm font-medium text-emerald-800">{melding.ok}</p>}
    </div>
  );
}
