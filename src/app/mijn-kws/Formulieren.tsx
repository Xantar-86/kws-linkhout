"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { akkoordGeven, aanmelden, linkAanvragen, wachtwoordBewaren, type Staat } from "./acties";

const veld =
  "w-full rounded-xl border border-zand-300 bg-white px-4 py-3 text-base text-inkt-900 outline-none transition focus:border-primary-600 focus:ring-4 focus:ring-primary-100";
const knop =
  "w-full rounded-xl bg-primary-700 px-5 py-3.5 text-base font-bold text-white shadow-blad transition hover:bg-primary-800 disabled:opacity-60";
const label = "grid gap-1.5 text-sm font-semibold text-inkt-800";

function Melding({ staat }: { staat: Staat }) {
  if (!staat) return null;
  if (staat.fout)
    return (
      <p role="alert" className={`rounded-xl px-4 py-3 text-sm ${staat.limiet ? "border border-amber-200 bg-amber-50 text-amber-900" : "bg-primary-50 text-primary-800"}`}>
        {staat.limiet && <span className="mb-1 block font-bold">Even geduld tot morgen</span>}
        {staat.fout}
      </p>
    );
  return (
    <div role="status" className="grid gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
      <p>{staat.ok}</p>
      {staat.link && (
        <a href={staat.link} className="break-all font-semibold text-primary-700 underline">
          {staat.link}
        </a>
      )}
    </div>
  );
}

/** Aanmelden, met daaronder het aanvragen van een link voor de eerste keer of een vergeten wachtwoord. */
export function Aanmelden() {
  const [modus, zetModus] = useState<"aanmelden" | "link">("aanmelden");
  const [staat, actie, bezig] = useActionState(aanmelden, null);
  const [linkStaat, linkActie, linkBezig] = useActionState(linkAanvragen, null);

  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 rounded-2xl bg-zand-100 p-1 text-sm font-semibold">
        {(["aanmelden", "link"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => zetModus(m)}
            className={`rounded-xl px-3 py-2.5 transition ${modus === m ? "bg-white text-inkt-900 shadow-zacht" : "text-inkt-600 hover:text-inkt-900"}`}
          >
            {m === "aanmelden" ? "Aanmelden" : "Eerste keer?"}
          </button>
        ))}
      </div>

      {modus === "aanmelden" ? (
        <form action={actie} className="grid gap-4">
          <label className={label}>
            E-mailadres
            <input name="email" type="email" autoComplete="username" required className={veld} />
          </label>
          <label className={label}>
            Wachtwoord
            <input name="wachtwoord" type="password" autoComplete="current-password" required className={veld} />
          </label>
          <Melding staat={staat} />
          <button className={knop} disabled={bezig}>{bezig ? "Even geduld..." : "Aanmelden"}</button>
          <button type="button" onClick={() => zetModus("link")} className="text-sm font-medium text-primary-700 hover:underline">
            Wachtwoord vergeten?
          </button>
        </form>
      ) : (
        <form action={linkActie} className="grid gap-4">
          <p className="text-sm leading-relaxed text-inkt-700">
            Vul het e-mailadres in dat in <strong>Spond</strong> staat. Je krijgt een mail met een link om je wachtwoord te kiezen. Dat
            werkt ook als je je wachtwoord vergeten bent.
          </p>
          <label className={label}>
            E-mailadres uit Spond
            <input name="email" type="email" autoComplete="email" required className={veld} />
          </label>
          <Melding staat={linkStaat} />
          <button className={knop} disabled={linkBezig}>{linkBezig ? "Even geduld..." : "Stuur me een link"}</button>
        </form>
      )}
    </div>
  );
}

function Akkoord() {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zand-300 bg-zand-50 p-4 text-sm leading-relaxed text-inkt-800 has-[:checked]:border-primary-600 has-[:checked]:bg-primary-50">
      <input type="checkbox" name="akkoord" value="ja" required className="mt-1 h-5 w-5 shrink-0 accent-primary-700" />
      <span>
        Ik heb de{" "}
        <Link href="/mijn-kws/privacy" target="_blank" className="font-semibold text-primary-700 underline">
          privacyverklaring van Mijn KWS
        </Link>{" "}
        gelezen en ga ermee akkoord.
      </span>
    </label>
  );
}

export function WachtwoordKiezen({ code }: { code: string }) {
  const [staat, actie, bezig] = useActionState(wachtwoordBewaren, null);
  return (
    <form action={actie} className="grid gap-4">
      <input type="hidden" name="code" value={code} />
      <label className={label}>
        Kies een wachtwoord (minstens 8 tekens)
        <input name="wachtwoord" type="password" autoComplete="new-password" minLength={8} required className={veld} />
      </label>
      <label className={label}>
        Nog eens hetzelfde wachtwoord
        <input name="herhaal" type="password" autoComplete="new-password" minLength={8} required className={veld} />
      </label>
      <Akkoord />
      <Melding staat={staat} />
      <button className={knop} disabled={bezig}>{bezig ? "Even geduld..." : "Bewaren en naar Mijn KWS"}</button>
    </form>
  );
}

export function AkkoordFormulier() {
  const [staat, actie, bezig] = useActionState(akkoordGeven, null);
  return (
    <form action={actie} className="grid gap-4">
      <Akkoord />
      <Melding staat={staat} />
      <button className={knop} disabled={bezig}>{bezig ? "Even geduld..." : "Verder naar Mijn KWS"}</button>
    </form>
  );
}
