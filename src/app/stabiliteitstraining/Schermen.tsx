"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowRight, KeyRound, ShieldCheck, UserRound } from "lucide-react";
import { Figuur } from "@/components/stabiliteit/Figuur";
import { aanmelden, akkoordGeven } from "./acties";

/** Donkere achtergrond met een rode gloed, voor de schermen voor de training. */
export function Achtergrond({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[520px] -translate-x-1/2 rounded-full bg-primary-600/30 blur-[120px]" />
      <div aria-hidden className="pointer-events-none absolute -bottom-48 -right-32 h-[420px] w-[420px] rounded-full bg-primary-900/40 blur-[120px]" />
      <div className="relative mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">{children}</div>
    </div>
  );
}

function Merk() {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white shadow-lg shadow-primary-900/40">
        <Image src="/images/kwslinkhout-logo.png" alt="" width={32} height={32} className="h-8 w-8 object-contain" />
      </span>
      <span className="grid leading-tight">
        <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/50">KWS Linkhout</span>
        <span className="font-display text-lg font-bold uppercase tracking-wide">Stabiliteit</span>
      </span>
    </div>
  );
}

const invoer =
  "w-full rounded-2xl border border-white/10 bg-white/[0.06] py-4 pl-12 pr-4 text-[17px] text-white placeholder:text-white/35 outline-none transition focus:border-primary-500 focus:bg-white/[0.09] focus:ring-4 focus:ring-primary-500/20";

export function Aanmelden() {
  const [staat, actie, bezig] = useActionState(aanmelden, null);
  return (
    <Achtergrond>
      <Merk />
      <div className="mt-10 grid grid-cols-3 gap-2 opacity-90">
        {["voorplank", "birddog", "brug"].map((k, i) => (
          <div key={k} className={`grid aspect-square place-items-center rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.08] to-white/[0.02] ${i === 1 ? "-translate-y-3" : ""}`}>
            <Figuur k={k} className="w-[82%] text-white" />
          </div>
        ))}
      </div>
      <h1 className="mt-8 font-display text-[2.6rem] font-extrabold uppercase leading-[0.95] tracking-tight">
        Sterker
        <br />
        <span className="bg-gradient-to-r from-primary-400 to-primary-600 bg-clip-text text-transparent">elke dag</span>
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-white/60">Meld je aan met je voornaam en je pincode. Je pincode is je verjaardag: 15 juli wordt 1507.</p>

      <form action={actie} className="mt-7 grid gap-3">
        <label className="relative block">
          <span className="sr-only">Voornaam</span>
          <UserRound className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-white/40" />
          <input name="naam" required autoComplete="username" autoCapitalize="words" placeholder="Voornaam" className={invoer} />
        </label>
        <label className="relative block">
          <span className="sr-only">Pincode</span>
          <KeyRound className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-white/40" />
          <input
            name="pincode"
            required
            inputMode="numeric"
            pattern="\d{4}"
            maxLength={4}
            autoComplete="current-password"
            placeholder="Pincode"
            className={`${invoer} tracking-[0.5em] placeholder:tracking-normal`}
          />
        </label>
        {staat?.fout && <p role="alert" className="rounded-2xl border border-primary-500/30 bg-primary-500/10 px-4 py-3 text-sm text-primary-100">{staat.fout}</p>}
        <button
          disabled={bezig}
          className="group mt-1 flex items-center justify-center gap-2 rounded-2xl bg-primary-600 py-4 text-[17px] font-bold shadow-xl shadow-primary-900/50 transition active:scale-[0.98] disabled:opacity-60"
        >
          {bezig ? "Even kijken..." : "Aan de slag"}
          <ArrowRight className="h-5 w-5 transition group-hover:translate-x-0.5" />
        </button>
      </form>

      <div className="mt-auto pt-10 text-center text-sm text-white/45">
        Heb je Mijn KWS? Open daar de stabiliteitstraining,
        <br />
        dan hoef je niets in te typen.{" "}
        <Link href="/mijn-kws" className="font-semibold text-white/80 underline decoration-white/30 underline-offset-4">
          Naar Mijn KWS
        </Link>
      </div>
    </Achtergrond>
  );
}

export function Akkoord({ voornaam, opnieuw = false }: { voornaam: string; opnieuw?: boolean }) {
  const [staat, actie, bezig] = useActionState(akkoordGeven, null);
  const [ja, setJa] = useState(false);
  const [ouders, setOuders] = useState(false);
  const [klassement, setKlassement] = useState(true);
  const punten = [
    ["Wat", "Welke oefeningen je op welke dag afvinkt. Je naam en ploeg komen uit de ledenlijst van de club. Geen foto's, geen locatie."],
    ["Wie ziet het", "De trainers van je ploeg en de jeugdwerking van de club zien alles. Je ploegmaats zien in het klassement enkel je voornaam, je punten, je reeks en je badges, en dat alleen als je meedoet."],
    ["Waarom", "Zodat je trainer kan volgen wie de stabiliteitstraining doet en hoe ver je staat."],
    ["Wat niet", "Geen reclame. Je gegevens gaan niet naar iemand anders en staan op servers in Europa."],
    ["Stoppen", "Wil je dat alles gewist wordt? Zeg het tegen je trainer."],
  ];
  const vak = (aan: boolean) =>
    `flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-[15px] transition ${aan ? "border-primary-500 bg-primary-500/10" : "border-white/10 bg-white/[0.04]"}`;
  return (
    <Achtergrond>
      <Merk />
      <div className="mt-8 grid h-14 w-14 place-items-center rounded-2xl bg-primary-600/20 text-primary-400">
        <ShieldCheck className="h-7 w-7" />
      </div>
      <h1 className="mt-4 font-display text-3xl font-extrabold uppercase leading-none">Hoi {voornaam}!</h1>
      {opnieuw ? (
        <p className="mt-2 text-white/60">
          Nieuw: <span className="font-semibold text-white">badges en een klassement</span> met je ploegmaats. Lees even wat er veranderd is en bevestig opnieuw.
        </p>
      ) : (
        <p className="mt-2 text-white/60">Voor je begint: dit houdt de app over jou bij.</p>
      )}
      <dl className="mt-6 grid gap-3">
        {punten.map(([t, u]) => (
          <div key={t} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <dt className="text-xs font-bold uppercase tracking-[0.18em] text-primary-400">{t}</dt>
            <dd className="mt-1 text-[15px] leading-relaxed text-white/80">{u}</dd>
          </div>
        ))}
      </dl>
      <form action={actie} className="mt-6 grid gap-3">
        <label className={vak(ja)}>
          <input type="checkbox" name="ja" checked={ja} onChange={(e) => setJa(e.target.checked)} className="mt-0.5 h-5 w-5 accent-primary-600" />
          <span>Ik heb gelezen wat de app bijhoudt en ik ga akkoord.</span>
        </label>
        <label className={vak(ouders)}>
          <input type="checkbox" name="ouders" checked={ouders} onChange={(e) => setOuders(e.target.checked)} className="mt-0.5 h-5 w-5 accent-primary-600" />
          <span>Mijn ouders weten dat ik deze app gebruik.</span>
        </label>
        <label className={vak(klassement)}>
          <input type="checkbox" name="klassement" checked={klassement} onChange={(e) => setKlassement(e.target.checked)} className="mt-0.5 h-5 w-5 accent-primary-600" />
          <span>
            Ik doe mee aan het klassement van mijn ploeg.
            <span className="mt-0.5 block text-sm text-white/50">Niet verplicht. Je kan dit later nog veranderen.</span>
          </span>
        </label>
        {staat?.fout && <p role="alert" className="rounded-2xl border border-primary-500/30 bg-primary-500/10 px-4 py-3 text-sm text-primary-100">{staat.fout}</p>}
        <button
          disabled={!ja || !ouders || bezig}
          className="mt-1 rounded-2xl bg-primary-600 py-4 text-[17px] font-bold shadow-xl shadow-primary-900/50 transition active:scale-[0.98] disabled:bg-white/10 disabled:text-white/40 disabled:shadow-none"
        >
          Akkoord, naar de training
        </button>
      </form>
    </Achtergrond>
  );
}

export function GeenPloeg({ voornaam, afmelden }: { voornaam: string; afmelden: () => Promise<void> }) {
  return (
    <Achtergrond>
      <Merk />
      <h1 className="mt-12 font-display text-3xl font-extrabold uppercase">Hoi {voornaam}</h1>
      <p className="mt-3 text-white/60">Je staat nog bij geen jeugdploeg van de club. Vraag het aan je trainer.</p>
      <form action={afmelden} className="mt-8">
        <button className="rounded-2xl border border-white/15 px-5 py-3 font-semibold text-white/80">Afmelden</button>
      </form>
    </Achtergrond>
  );
}
