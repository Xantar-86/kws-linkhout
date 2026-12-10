import Link from "next/link";
import { ArrowUpRight, BookOpen, Camera, ChevronRight, Download, Dumbbell, Euro, FileText, HeartPulse, Tent } from "lucide-react";
import type { Icoon, Tegel } from "@/lib/mijn-kws/tegels";

/** Bouwstenen van Mijn KWS. */

/** Donkere band met de rode strepen van de clubbanner. */
export function Band({ children, klein = false }: { children: React.ReactNode; klein?: boolean }) {
  return (
    <section className={`relative isolate overflow-hidden rounded-3xl bg-inkt-900 text-white shadow-opgetild ${klein ? "px-5 py-6" : "px-6 py-8 sm:px-8 sm:py-10"}`}>
      <div aria-hidden className="absolute inset-y-0 right-[-6rem] -z-10 w-56 skew-x-[-24deg] bg-primary-700 sm:right-8" />
      <div aria-hidden className="absolute inset-y-0 right-[-11rem] -z-10 w-16 skew-x-[-24deg] bg-primary-700 sm:right-[-2rem]" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-inkt-900 via-inkt-900/90 to-transparent" />
      {children}
    </section>
  );
}

/** Een ring met een percentage, voor de aanwezigheid. */
export function Ring({ procent, label, licht = false }: { procent: number | null; label: string; licht?: boolean }) {
  const r = 26;
  const omtrek = 2 * Math.PI * r;
  const p = procent ?? 0;
  const kleur = procent === null ? "#d8d1c7" : p >= 80 ? "#059669" : p >= 60 ? "#f59e0b" : "#dc2626";
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden>
        <circle cx="32" cy="32" r={r} fill="none" stroke={licht ? "rgb(255 255 255 / 0.12)" : "#e9e4dc"} strokeWidth="7" />
        <circle cx="32" cy="32" r={r} fill="none" stroke={kleur} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(p / 100) * omtrek} ${omtrek}`} />
      </svg>
      <div className="grid leading-tight">
        <span className="font-display text-2xl font-bold tabular-nums">{procent === null ? "nog geen" : `${procent}%`}</span>
        <span className={`text-xs ${licht ? "text-white/60" : "text-inkt-600"}`}>{label}</span>
      </div>
    </div>
  );
}

const ICONEN: Record<Icoon, React.ComponentType<{ className?: string }>> = {
  camera: Camera,
  spier: Dumbbell,
  tent: Tent,
  boek: BookOpen,
  euro: Euro,
  kruis: HeartPulse,
  attest: FileText,
};

export function TegelKaart({ t }: { t: Tegel }) {
  const I = ICONEN[t.icoon];
  const binnen = (
    <>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700 transition group-hover:bg-primary-700 group-hover:text-white">
        <I className="h-5 w-5" />
      </span>
      <span className="grid min-w-0 gap-0.5">
        <span className="font-semibold text-inkt-900">{t.titel}</span>
        <span className="text-sm leading-snug text-inkt-600">{t.tekst}</span>
      </span>
      {t.extern ? <ArrowUpRight className="ml-auto h-4 w-4 shrink-0 text-inkt-600" /> : <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-inkt-600" />}
    </>
  );
  const klasse =
    "group flex items-center gap-3 rounded-2xl border border-zand-200 bg-white p-4 shadow-zacht transition hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-blad";
  if (t.keuzes?.length) {
    // Een knop per speler; de kaart zelf is dan geen link.
    return (
      <div className="grid gap-3 rounded-2xl border border-zand-200 bg-white p-4 shadow-zacht">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700">
            <I className="h-5 w-5" />
          </span>
          <span className="grid min-w-0 gap-0.5">
            <span className="font-semibold text-inkt-900">{t.titel}</span>
            <span className="text-sm leading-snug text-inkt-600">{t.tekst}</span>
          </span>
        </div>
        <div className="flex flex-wrap gap-2 pl-14">
          {t.keuzes.map((k) => {
            const extern = k.extern ?? t.extern;
            const Pijl = k.bestand ? Download : extern ? ArrowUpRight : ChevronRight;
            return (
              <a
                key={k.href}
                href={k.href}
                target={extern ? "_blank" : undefined}
                rel={extern ? "noopener" : undefined}
                className="flex items-center gap-1 rounded-full bg-inkt-900 px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-primary-700"
              >
                {k.label}
                <Pijl className="h-3.5 w-3.5" />
              </a>
            );
          })}
        </div>
      </div>
    );
  }
  return t.extern ? (
    <a href={t.href} target="_blank" rel="noopener" className={klasse}>
      {binnen}
    </a>
  ) : (
    <Link href={t.href} className={klasse}>
      {binnen}
    </Link>
  );
}

export function Blok({ titel, children, rechts }: { titel: string; children: React.ReactNode; rechts?: React.ReactNode }) {
  return (
    <section className="grid min-w-0 grid-cols-1 content-start gap-4 rounded-2xl border border-zand-200 bg-white p-5 shadow-zacht">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-bold uppercase tracking-wide">{titel}</h2>
        {rechts}
      </div>
      {children}
    </section>
  );
}

export function Kop({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="grid gap-1">
      <h2 className="font-display text-xl font-bold uppercase tracking-wide">{children}</h2>
      {sub && <p className="text-sm text-inkt-600">{sub}</p>}
    </div>
  );
}

export function datum(iso: string): string {
  return new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("nl-BE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Brussels" });
}

export function datumKort(iso: string): string {
  return new Date(iso).toLocaleDateString("nl-BE", { day: "numeric", month: "short", timeZone: "Europe/Brussels" });
}
