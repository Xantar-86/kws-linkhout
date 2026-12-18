"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, ChevronLeft, Dumbbell, Flame, Lock, LogOut, Medal, Pause, Play, RotateCcw, SkipForward, Timer, Trophy, X, Zap } from "lucide-react";
import { BadgeMelding, BadgesScherm, KlassementScherm, Medaille, VolgendeBadge } from "@/components/stabiliteit/Beloning";
import { badgeDef, badgesVan, klassementRij, reeksNu as reeksVan, volgendeBadge, type KlassementRij } from "@/lib/stabiliteit/beloning";
import { Figuur } from "@/components/stabiliteit/Figuur";
import type { Blok } from "@/lib/stabiliteit/schema";

type Dag = { datum: string; gedaan: number; totaal: number };
type Vinkje = { oefening_id: string; ronde: number };
type Stap = { blok: Blok; ronde: number; oef: Blok["oefeningen"][number]; index: number };

const sleutel = (o: string, r: number) => `${o}:${r}`;
const DAGNAMEN = ["zo", "ma", "di", "wo", "do", "vr", "za"];

/** "45 sec" of "1 min" als seconden (zelfde regel als op de server). */
function seconden(dosering: string): number | null {
  const t = dosering.toLowerCase().replace(",", ".");
  const min = t.match(/(\d+(?:\.\d+)?)\s*(min|minuut|minuten)\b/);
  const sec = t.match(/(\d+)\s*(s|sec|seconden|seconde)\b/);
  const s = (min ? Math.round(Number(min[1]) * 60) : 0) + (sec ? Number(sec[1]) : 0);
  return s > 0 && s <= 600 ? s : null;
}

function datumMooi(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-BE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}

function dagenTot(eind: string, aantal: number): string[] {
  const e = new Date(`${eind}T12:00:00Z`).getTime();
  return [...Array(aantal)].map((_, i) => new Date(e - (aantal - 1 - i) * 864e5).toISOString().slice(0, 10));
}

/** Korte pieptoon aan het einde van de timer. */
function piep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.18, 0.36].forEach((t, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = i === 2 ? 1320 : 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.15);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.16);
    });
    navigator.vibrate?.([120, 60, 120]);
  } catch {}
}

function Ring({ deel, grootte = 168, dikte = 14, children, kleur = "url(#ringverloop)" }: { deel: number; grootte?: number; dikte?: number; children?: React.ReactNode; kleur?: string }) {
  const r = (grootte - dikte) / 2;
  const omtrek = 2 * Math.PI * r;
  return (
    <div className="relative grid place-items-center" style={{ width: grootte, height: grootte }}>
      <svg width={grootte} height={grootte} className="-rotate-90">
        <defs>
          <linearGradient id="ringverloop" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f87171" />
            <stop offset="100%" stopColor="#dc2626" />
          </linearGradient>
        </defs>
        <circle cx={grootte / 2} cy={grootte / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={dikte} />
        <motion.circle
          cx={grootte / 2}
          cy={grootte / 2}
          r={r}
          fill="none"
          stroke={kleur}
          strokeWidth={dikte}
          strokeLinecap="round"
          strokeDasharray={omtrek}
          initial={false}
          animate={{ strokeDashoffset: omtrek * (1 - Math.min(1, Math.max(0, deel))) }}
          transition={{ type: "spring", stiffness: 60, damping: 18 }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

function RondeKnop({ aan, nummer, onClick, label, tijd = false }: { aan: boolean; nummer: number; onClick: () => void; label: string; tijd?: boolean }) {
  return (
    <motion.button
      type="button"
      aria-pressed={aan}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      whileTap={{ scale: 0.85 }}
      className={`relative grid h-11 w-11 place-items-center rounded-full border-2 text-sm font-bold transition-colors ${
        aan ? "border-emerald-400 bg-emerald-400 text-inkt-950" : "border-white/15 bg-white/[0.04] text-white/60"
      }`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {aan ? (
          <motion.span key="v" initial={{ scale: 0, rotate: -45 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}>
            <Check className="h-5 w-5" strokeWidth={3} />
          </motion.span>
        ) : (
          <motion.span key="n" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="relative">
            {nummer}
            {tijd && <Timer className="absolute -bottom-2.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 text-white/40" />}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

export function Training({
  voornaam,
  ploeg,
  keuzes,
  datum,
  schema,
  vinkjesStart,
  dagen,
  klassement = [],
  ikId,
  inKlassementStart = true,
  onVink,
  onTimer,
  onPloeg,
  onAfmelden,
  onKlassement,
  voorbeeld = false,
}: {
  voornaam: string;
  ploeg: string;
  keuzes: { id: string; kort: string; gekozen: boolean }[];
  datum: string;
  schema: Blok[];
  vinkjesStart: Vinkje[];
  /** Alle dagen met iets gedaan (voor reeks en badges). */
  dagen: Dag[];
  klassement?: KlassementRij[];
  ikId?: string;
  inKlassementStart?: boolean;
  onVink?: (oefeningId: string, ronde: number, aan: boolean, bewijs?: string) => Promise<Dag | null>;
  /** Start van een timer: geeft het bewijs dat bij het afvinken mee moet. */
  onTimer?: (oefeningId: string, ronde: number) => Promise<string | null>;
  onPloeg?: (ploegId: string) => Promise<void>;
  onAfmelden?: () => Promise<void>;
  onKlassement?: (aan: boolean) => Promise<boolean>;
  /** Voor de trainer: niets wordt bewaard. */
  voorbeeld?: boolean;
}) {
  const [vinkjes, setVinkjes] = useState(() => new Set(vinkjesStart.map((v) => sleutel(v.oefening_id, v.ronde))));
  const [open, setOpen] = useState<string | null>(null);
  const [geleid, setGeleid] = useState(false);
  // Timer voor een oefening met een tijd, geopend vanuit de lijst.
  const [blad, setBlad] = useState<{ oef: Blok["oefeningen"][number]; blok: Blok; ronde: number; sec: number } | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [tab, setTab] = useState<"vandaag" | "badges" | "klassement">("vandaag");
  const [inKlassement, setInKlassement] = useState(inKlassementStart);
  const [, startTransition] = useTransition();

  const totaal = useMemo(() => schema.reduce((t, b) => t + b.oefeningen.length * b.rondes, 0), [schema]);
  const gedaan = useMemo(() => {
    let n = 0;
    for (const b of schema) for (const o of b.oefeningen) for (let r = 1; r <= b.rondes; r++) if (vinkjes.has(sleutel(o.id, r))) n++;
    return n;
  }, [schema, vinkjes]);
  const deel = totaal ? gedaan / totaal : 0;

  const stappen = useMemo(() => {
    const lijst: Stap[] = [];
    for (const blok of schema) for (let ronde = 1; ronde <= blok.rondes; ronde++) for (const oef of blok.oefeningen) lijst.push({ blok, ronde, oef, index: lijst.length });
    return lijst;
  }, [schema]);

  // De dagen met vandaag live, voor de weekstrook en de reeks.
  const perDag = useMemo(() => {
    const m = new Map(dagen.map((d) => [d.datum, d]));
    m.set(datum, { datum, gedaan, totaal });
    return m;
  }, [dagen, datum, gedaan, totaal]);
  const week = dagenTot(datum, 7).map((d) => perDag.get(d) ?? { datum: d, gedaan: 0, totaal: 0 });
  const alleDagen = useMemo(() => [...perDag.values()], [perDag]);
  const reeksNu = reeksVan(alleDagen, datum);
  const standen = useMemo(() => badgesVan(alleDagen, datum), [alleDagen, datum]);
  const volgende = volgendeBadge(standen);
  const behaaldNu = standen.filter((b) => b.behaald).map((b) => b.id);

  // Nieuwe badge vrijgespeeld sinds het openen: even tonen.
  const [bekend, setBekend] = useState(() => new Set(behaaldNu));
  const [melding, setMelding] = useState<string[]>([]);
  const erbij = behaaldNu.filter((id) => !bekend.has(id));
  if (erbij.length) {
    setBekend(new Set(behaaldNu));
    setMelding((m) => [...m, ...erbij]);
  }
  useEffect(() => {
    if (!melding.length) return;
    const t = setTimeout(() => setMelding((m) => m.slice(1)), 4500);
    return () => clearTimeout(t);
  }, [melding]);

  // Het klassement met mijn eigen rij live bijgewerkt.
  const rijen = useMemo(() => {
    const ik = klassement.find((r) => r.ik || r.id === ikId);
    const basis = { id: ik?.id ?? ikId ?? "ik", naam: ik?.naam ?? voornaam, ik: true, verborgen: !inKlassement };
    return [...klassement.filter((r) => r !== ik), klassementRij(basis, alleDagen, datum)];
  }, [klassement, ikId, voornaam, inKlassement, alleDagen, datum]);
  const wisselKlassement = (aan: boolean) => {
    setInKlassement(aan);
    if (voorbeeld || !onKlassement) return;
    startTransition(async () => {
      if (!(await onKlassement(aan).catch(() => false))) setInKlassement(!aan);
    });
  };
  const volledig30 = dagenTot(datum, 30).filter((d) => {
    const x = perDag.get(d);
    return x && x.totaal > 0 && x.gedaan >= x.totaal;
  }).length;

  const zet = useCallback(
    (oefId: string, ronde: number, aan: boolean, bewijs?: string) => {
      const k = sleutel(oefId, ronde);
      setVinkjes((v) => {
        const n = new Set(v);
        if (aan) n.add(k);
        else n.delete(k);
        return n;
      });
      if (voorbeeld || !onVink) return;
      startTransition(async () => {
        try {
          const r = await onVink(oefId, ronde, aan, bewijs);
          if (!r) throw new Error();
          setFout(null);
        } catch {
          setVinkjes((v) => {
            const n = new Set(v);
            if (aan) n.delete(k);
            else n.add(k);
            return n;
          });
          setFout(
            aan && bewijs !== undefined
              ? "Dat vinkje is niet bewaard: de timer moet helemaal gelopen hebben. Probeer opnieuw."
              : "Dat vinkje is niet bewaard. Controleer je internet en probeer opnieuw.",
          );
        }
      });
    },
    [onVink, voorbeeld],
  );

  const knopTekst = gedaan === 0 ? "Start training" : gedaan >= totaal ? "Nog een keer" : "Verder trainen";

  return (
    <div className="relative min-h-dvh overflow-x-hidden pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      <div aria-hidden className="pointer-events-none absolute -top-48 left-1/2 h-[560px] w-[560px] -translate-x-1/2 rounded-full bg-primary-600/25 blur-[130px]" />

      <div className="relative mx-auto max-w-md px-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
        {/* Kop */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white">
              <Image src="/images/kwslinkhout-logo.png" alt="" width={28} height={28} className="h-7 w-7 object-contain" />
            </span>
            <span className="grid leading-tight">
              <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/45">Stabiliteit</span>
              <span className="text-sm font-semibold text-white/90">{ploeg}</span>
            </span>
          </div>
          {voorbeeld ? (
            <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1 text-xs font-semibold text-amber-200">Voorbeeld</span>
          ) : (
            onAfmelden && (
              <form action={onAfmelden}>
                <button className="grid h-10 w-10 place-items-center rounded-2xl border border-white/10 bg-white/[0.04] text-white/60" aria-label="Afmelden">
                  <LogOut className="h-[18px] w-[18px]" />
                </button>
              </form>
            )
          )}
        </header>

        {keuzes.length > 1 && (
          <div className="mt-4 flex gap-2 overflow-x-auto">
            {keuzes.map((k) => (
              <form key={k.id} action={() => onPloeg?.(k.id)}>
                <button
                  disabled={k.gekozen}
                  className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold ${k.gekozen ? "bg-white text-inkt-950" : "border border-white/15 text-white/70"}`}
                >
                  {k.kort}
                </button>
              </form>
            ))}
          </div>
        )}

        {tab === "badges" && <BadgesScherm standen={standen} nu={datum} />}
        {tab === "klassement" && <KlassementScherm rijen={rijen} ploeg={ploeg} inKlassement={inKlassement} onKlassement={wisselKlassement} />}

        {tab === "vandaag" && (
        <>
        {/* Held */}
        <section className="mt-7">
          <p className="text-sm font-medium text-white/50 first-letter:uppercase">{datumMooi(datum)}</p>
          <h1 className="mt-1 font-display text-[2.4rem] font-extrabold uppercase leading-none tracking-tight">Hoi {voornaam}</h1>

          <div className="mt-6 flex items-center gap-5 rounded-[28px] border border-white/10 bg-gradient-to-br from-white/[0.08] to-white/[0.02] p-5 shadow-2xl shadow-black/40">
            <Ring deel={deel} grootte={132} dikte={12}>
              <div className="text-center">
                <div className="font-display text-4xl font-extrabold tabular-nums leading-none">{Math.round(deel * 100)}%</div>
                <div className="mt-1 text-xs text-white/50 tabular-nums">
                  {gedaan} van {totaal}
                </div>
              </div>
            </Ring>
            <div className="grid flex-1 gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-orange-500/15 text-orange-400">
                  <Flame className="h-5 w-5" />
                </span>
                <div className="leading-tight">
                  <div className="text-lg font-bold tabular-nums">{reeksNu}</div>
                  <div className="text-xs text-white/50">{reeksNu === 1 ? "dag op rij" : "dagen op rij"}</div>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
                  <Trophy className="h-5 w-5" />
                </span>
                <div className="leading-tight">
                  <div className="text-lg font-bold tabular-nums">{volledig30}</div>
                  <div className="text-xs text-white/50">volledig in 30 dagen</div>
                </div>
              </div>
            </div>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => setGeleid(true)}
            disabled={!stappen.length}
            className="mt-4 flex w-full items-center justify-center gap-2.5 rounded-[22px] bg-gradient-to-r from-primary-500 to-primary-700 py-[18px] text-lg font-bold shadow-xl shadow-primary-900/50 disabled:opacity-50"
          >
            <Play className="h-5 w-5 fill-current" />
            {knopTekst}
          </motion.button>
          <p className="mt-2 text-center text-xs text-white/40">Stap voor stap, met timer. Of vink hieronder zelf af.</p>
        </section>

        {/* Week */}
        <section className="mt-8">
          <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-white/45">Deze week</h2>
          <div className="mt-3 grid grid-cols-7 gap-1.5">
            {week.map((d) => {
              const p = d.totaal ? d.gedaan / d.totaal : 0;
              const nu = d.datum === datum;
              const dagNr = new Date(`${d.datum}T12:00:00Z`).getUTCDay();
              return (
                <div key={d.datum} className={`grid justify-items-center gap-1.5 rounded-2xl py-2.5 ${nu ? "bg-white/[0.07]" : ""}`}>
                  <span className={`text-[11px] font-semibold uppercase ${nu ? "text-white" : "text-white/40"}`}>{DAGNAMEN[dagNr]}</span>
                  <div className="relative h-9 w-9">
                    <Ring deel={p} grootte={36} dikte={4} kleur={p >= 1 ? "#34d399" : "url(#ringverloop)"}>
                      {p >= 1 ? <Check className="h-4 w-4 text-emerald-300" strokeWidth={3} /> : <span className="text-[10px] font-bold text-white/50">{d.gedaan ? Math.round(p * 100) : ""}</span>}
                    </Ring>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {gedaan > 0 && gedaan * 2 < totaal && (
          <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-sm text-white/55">
            <Flame className="h-4 w-4 text-orange-400" />
            Nog {Math.ceil(totaal / 2) - gedaan} {Math.ceil(totaal / 2) - gedaan === 1 ? "vinkje" : "vinkjes"} en vandaag telt mee voor je reeks.
          </p>
        )}
        {volgende && <VolgendeBadge v={volgende} className="mt-5" onClick={() => setTab("badges")} />}

        {fout && <p role="alert" className="mt-6 rounded-2xl border border-primary-500/30 bg-primary-500/10 px-4 py-3 text-sm text-primary-100">{fout}</p>}

        {/* Schema */}
        <section className="mt-8 grid gap-5">
          {schema.map((b) => {
            const bTot = b.oefeningen.length * b.rondes;
            const bGed = b.oefeningen.reduce((n, o) => n + [...Array(b.rondes)].filter((_, i) => vinkjes.has(sleutel(o.id, i + 1))).length, 0);
            const af = bGed >= bTot;
            return (
              <div key={b.id} className="overflow-hidden rounded-[28px] border border-white/10 bg-white/[0.03]">
                <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
                  <div>
                    <h3 className="font-display text-xl font-bold uppercase tracking-wide">{b.titel}</h3>
                    <p className="mt-0.5 text-sm text-white/50">
                      {b.rondes > 1 ? `${b.rondes} rondes` : "1 ronde"}
                      {b.notitie ? ` · ${b.notitie}` : ""}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${af ? "bg-emerald-400/15 text-emerald-300" : "bg-white/[0.06] text-white/60"}`}>
                    {bGed}/{bTot}
                  </span>
                </div>
                <div className="mx-5 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <motion.div className={`h-full rounded-full ${af ? "bg-emerald-400" : "bg-primary-500"}`} initial={false} animate={{ width: `${(bGed / bTot) * 100}%` }} />
                </div>
                <ul className="mt-2 divide-y divide-white/[0.06]">
                  {b.oefeningen.map((o) => {
                    const alles = [...Array(b.rondes)].every((_, i) => vinkjes.has(sleutel(o.id, i + 1)));
                    const isOpen = open === o.id;
                    const sec = seconden(o.dosering);
                    return (
                      <li key={o.id}>
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => setOpen(isOpen ? null : o.id)}
                          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setOpen(isOpen ? null : o.id)}
                          className="flex cursor-pointer items-center gap-3.5 px-5 py-3.5"
                        >
                          <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl transition-colors ${alles ? "bg-emerald-400/15 text-emerald-200" : "bg-white/[0.06] text-white"}`}>
                            {o.figuur ? <Figuur k={o.figuur} className="w-12" /> : <Zap className="h-6 w-6 text-white/50" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className={`line-clamp-2 font-semibold leading-snug ${alles ? "text-white/60 line-through decoration-emerald-400/60" : ""}`}>{o.naam}</div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-sm text-white/50">
                              {sec && <Timer className="h-3.5 w-3.5" />}
                              {o.dosering}
                              {(o.beschrijving || sec) && <ChevronDown className={`h-4 w-4 transition ${isOpen ? "rotate-180" : ""}`} />}
                            </div>
                          </div>
                          <div className="flex shrink-0 gap-1.5">
                            {[...Array(b.rondes)].map((_, i) => (
                              <RondeKnop
                                key={i}
                                nummer={i + 1}
                                aan={vinkjes.has(sleutel(o.id, i + 1))}
                                label={`${o.naam}, ronde ${i + 1}`}
                                tijd={Boolean(sec)}
                                onClick={() => {
                                  const aan = vinkjes.has(sleutel(o.id, i + 1));
                                  // Met een tijd: eerst de timer helemaal laten lopen.
                                  if (!aan && sec) setBlad({ oef: o, blok: b, ronde: i + 1, sec });
                                  else zet(o.id, i + 1, !aan);
                                }}
                              />
                            ))}
                          </div>
                        </div>
                        <AnimatePresence initial={false}>
                          {isOpen && (
                            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                              <div className="flex items-center gap-4 px-5 pb-5">
                                {o.figuur && (
                                  <div className="grid h-28 w-36 shrink-0 place-items-center rounded-2xl bg-gradient-to-b from-white/[0.09] to-white/[0.02]">
                                    <Figuur k={o.figuur} className="w-32 text-white" />
                                  </div>
                                )}
                                <div className="grid gap-3">
                                  {o.beschrijving && <p className="text-[15px] leading-relaxed text-white/75">{o.beschrijving}</p>}
                                  {sec && (
                                    <p className="flex items-center gap-1.5 text-sm text-white/45">
                                      <Timer className="h-4 w-4" /> Tik op een ronde: die vinkt af als de timer om is.
                                    </p>
                                  )}
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
          {!schema.length && <p className="rounded-3xl border border-white/10 p-6 text-center text-white/60">Je trainer heeft nog geen oefeningen klaargezet.</p>}
        </section>
        </>
        )}

        <p className="mt-10 text-center text-xs text-white/30">KWS Linkhout · Eén club. Eén familie.</p>
      </div>

      <nav
        aria-label="Onderdelen"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-inkt-950/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
      >
        <div className="mx-auto grid max-w-md grid-cols-3 px-3 py-2">
          {(
            [
              ["vandaag", "Training", Dumbbell],
              ["badges", "Badges", Medal],
              ["klassement", "Klassement", Trophy],
            ] as const
          ).map(([k, t, I]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setTab(k);
                window.scrollTo({ top: 0, behavior: "instant" });
              }}
              aria-current={tab === k ? "page" : undefined}
              className={`relative grid justify-items-center gap-1 rounded-2xl py-1.5 text-[11px] font-semibold transition ${tab === k ? "text-white" : "text-white/45"}`}
            >
              {tab === k && <motion.span layoutId="tabvlak" className="absolute inset-x-3 inset-y-0 rounded-2xl bg-white/[0.08]" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
              <I className="relative h-[22px] w-[22px]" strokeWidth={tab === k ? 2.4 : 2} />
              <span className="relative">{t}</span>
              {k === "badges" && standen.some((b) => b.behaald === datum) && <span className="absolute right-[30%] top-1 h-2 w-2 rounded-full bg-primary-500" />}
            </button>
          ))}
        </div>
      </nav>

      <BadgeMelding
        id={melding[0] ?? null}
        onWeg={() => setMelding((m) => m.slice(1))}
        onTik={() => {
          setMelding((m) => m.slice(1));
          if (!geleid) setTab("badges");
        }}
      />

      <AnimatePresence>
        {geleid && (
          <Geleid
            stappen={stappen}
            vinkjes={vinkjes}
            zet={zet}
            sluit={() => setGeleid(false)}
            voornaam={voornaam}
            totaal={totaal}
            vraagBewijs={voorbeeld ? undefined : onTimer}
            badgesVandaag={standen.filter((b) => b.behaald === datum).map((b) => b.id)}
            reeks={reeksNu}
          />
        )}
        {blad && (
          <TimerBlad
            key={sleutel(blad.oef.id, blad.ronde)}
            {...blad}
            vraagBewijs={voorbeeld ? undefined : onTimer}
            klaar={(bewijs) => zet(blad.oef.id, blad.ronde, true, bewijs ?? (voorbeeld ? undefined : ""))}
            sluit={() => setBlad(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * De timer van een oefening. Bij de eerste start vraagt hij de server een
 * bewijs met het starttijdstip; afvinken kan pas als hij helemaal gelopen heeft.
 */
function useOefTimer(totaal: number, oefId: string, ronde: number, vraagBewijs: ((o: string, r: number) => Promise<string | null>) | undefined, opKlaar: (bewijs?: string) => void) {
  const k = `${totaal}|${oefId}|${ronde}`;
  const [voor, setVoor] = useState(k);
  const [rest, setRest] = useState(totaal);
  const [loopt, setLoopt] = useState(false);
  // Andere oefening of ronde: de timer staat terug op nul.
  if (voor !== k) {
    setVoor(k);
    setRest(totaal);
    setLoopt(false);
  }
  const bewijs = useRef<{ k: string; t?: string } | null>(null);
  const klaarRef = useRef(opKlaar);
  useEffect(() => {
    klaarRef.current = opKlaar;
  });
  useEffect(() => {
    if (!loopt) return;
    const t = setInterval(() => {
      setRest((r) => {
        if (r <= 1) {
          clearInterval(t);
          setLoopt(false);
          piep();
          setTimeout(() => klaarRef.current(bewijs.current?.t), 500);
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [loopt]);
  const start = async () => {
    if (rest === 0 || bewijs.current?.k !== k) {
      // Van voor af aan: ook een nieuw bewijs van de server.
      setRest(totaal);
      bewijs.current = { k, t: vraagBewijs ? ((await vraagBewijs(oefId, ronde)) ?? undefined) : undefined };
    }
    setLoopt(true);
  };
  const opnieuw = () => {
    setLoopt(false);
    setRest(totaal);
    bewijs.current = null;
  };
  return { rest, loopt, start, pauze: () => setLoopt(false), opnieuw };
}

const klok = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Timer vanuit de lijst: de ronde vinkt vanzelf af als de tijd om is. */
function TimerBlad({
  oef,
  blok,
  ronde,
  sec,
  vraagBewijs,
  klaar,
  sluit,
}: {
  oef: Blok["oefeningen"][number];
  blok: Blok;
  ronde: number;
  sec: number;
  vraagBewijs?: (o: string, r: number) => Promise<string | null>;
  klaar: (bewijs?: string) => void;
  sluit: () => void;
}) {
  const [af, setAf] = useState(false);
  const t = useOefTimer(sec, oef.id, ronde, vraagBewijs, (bewijs) => {
    klaar(bewijs);
    setAf(true);
    setTimeout(sluit, 1100);
  });
  return (
    <motion.div className="fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={sluit}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={oef.naam}
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 320, damping: 34 }}
        onClick={(e) => e.stopPropagation()}
        className="mx-auto w-full max-w-md rounded-t-[32px] border-t border-white/10 bg-inkt-900 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3"
      >
        <div className="mx-auto h-1.5 w-12 rounded-full bg-white/20" />
        <div className="mt-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary-400">
              {blok.titel}
              {blok.rondes > 1 ? ` · ronde ${ronde}` : ""}
            </p>
            <h2 className="mt-1 font-display text-2xl font-extrabold uppercase leading-tight">{oef.naam}</h2>
          </div>
          <button onClick={sluit} aria-label="Sluiten" className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-white/10 text-white/60">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4 flex items-center gap-4">
          {oef.figuur && (
            <div className="grid h-28 flex-1 place-items-center rounded-3xl bg-gradient-to-b from-white/[0.09] to-white/[0.02]">
              <Figuur k={oef.figuur} className="w-36 text-white" />
            </div>
          )}
          <Ring deel={t.rest / sec} grootte={112} dikte={9} kleur={af ? "#34d399" : "url(#ringverloop)"}>
            {af ? <Check className="h-10 w-10 text-emerald-300" strokeWidth={3} /> : <span className="font-display text-3xl font-extrabold tabular-nums">{klok(t.rest)}</span>}
          </Ring>
        </div>
        {oef.beschrijving && <p className="mt-4 text-[15px] leading-relaxed text-white/70">{oef.beschrijving}</p>}
        <div className="mt-5 flex gap-2">
          {t.rest !== sec && !af && (
            <button onClick={t.opnieuw} aria-label="Timer opnieuw" className="grid h-14 w-14 place-items-center rounded-2xl border border-white/15 text-white/70">
              <RotateCcw className="h-5 w-5" />
            </button>
          )}
          <motion.button
            whileTap={{ scale: 0.97 }}
            disabled={af}
            onClick={() => (t.loopt ? t.pauze() : t.start())}
            className={`flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl text-lg font-bold ${
              af ? "bg-emerald-400 text-inkt-950" : t.loopt ? "bg-white/10 text-white" : "bg-primary-600 text-white shadow-lg shadow-primary-900/50"
            }`}
          >
            {af ? <Check className="h-5 w-5" strokeWidth={3} /> : t.loopt ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 fill-current" />}
            {af ? "Gedaan!" : t.loopt ? "Pauze" : t.rest === sec ? "Start de timer" : "Verder"}
          </motion.button>
        </div>
        <p className="mt-3 text-center text-xs text-white/40">Deze ronde vinkt vanzelf af als de tijd om is.</p>
      </motion.div>
    </motion.div>
  );
}

/** Stap voor stap door de training, met timer en rust tussen de rondes. */
function Geleid({
  stappen,
  vinkjes,
  zet,
  sluit,
  voornaam,
  totaal,
  vraagBewijs,
  badgesVandaag,
  reeks,
}: {
  stappen: Stap[];
  vinkjes: Set<string>;
  zet: (o: string, r: number, aan: boolean, bewijs?: string) => void;
  sluit: () => void;
  voornaam: string;
  totaal: number;
  vraagBewijs?: (o: string, r: number) => Promise<string | null>;
  badgesVandaag: string[];
  reeks: number;
}) {
  const eersteOpen = stappen.findIndex((s) => !vinkjes.has(sleutel(s.oef.id, s.ronde)));
  const [i, setI] = useState(eersteOpen === -1 ? 0 : eersteOpen);
  const [richting, setRichting] = useState(1);
  const [klaar, setKlaar] = useState(false);
  const [rust, setRust] = useState<{ rest: number; tekst: string; volgende: number } | null>(null);
  const stap = stappen[i];
  const sec = stap ? seconden(stap.oef.dosering) : null;
  const afvinkenRef = useRef<(bewijs?: string) => void>(() => {});
  const timer = useOefTimer(sec ?? 0, stap?.oef.id ?? "", stap?.ronde ?? 0, vraagBewijs, (bewijs) => afvinkenRef.current(bewijs));
  const { rest, loopt } = timer;
  const wissel = () => (loopt ? timer.pauze() : timer.start());
  const slot = useRef<{ release: () => Promise<void> } | null>(null);

  // Scherm aan laten tijdens de training.
  useEffect(() => {
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((s) => (slot.current = s)).catch(() => {});
    document.body.style.overflow = "hidden";
    return () => {
      slot.current?.release().catch(() => {});
      document.body.style.overflow = "";
    };
  }, []);

  const naar = (n: number) => {
      setRichting(n > i ? 1 : -1);
      timer.pauze();
      if (n >= stappen.length) {
        const alles = stappen.every((s) => vinkjes.has(sleutel(s.oef.id, s.ronde)) || s.index === i);
        if (alles) setKlaar(true);
        else {
          const open = stappen.findIndex((s) => s.index !== i && !vinkjes.has(sleutel(s.oef.id, s.ronde)));
          if (open === -1) setKlaar(true);
          else setI(open);
        }
        return;
      }
      setI(Math.max(0, n));
  };
  const naarRef = useRef(naar);
  useEffect(() => {
    naarRef.current = naar;
  });

  const volgende = () => {
    const nu = stappen[i];
    const daarna = stappen[i + 1];
    // Na de laatste oefening van een ronde: even rusten.
    if (nu && daarna && (daarna.blok.id !== nu.blok.id || daarna.ronde !== nu.ronde)) {
      timer.pauze();
      const tekst =
        daarna.blok.id === nu.blok.id ? `Straks ronde ${daarna.ronde} van ${nu.blok.titel}` : `Straks: ${daarna.blok.titel}`;
      setRust({ rest: nu.blok.notitie.includes("2 min") && daarna.blok.id === nu.blok.id ? 120 : 30, tekst, volgende: i + 1 });
      return;
    }
    naar(i + 1);
  };

  // Afvinken en door. Met een tijd gebeurt dat enkel vanuit de timer (met bewijs).
  const afvinken = (bewijs?: string) => {
    if (!stap) return;
    if (!vinkjes.has(sleutel(stap.oef.id, stap.ronde))) zet(stap.oef.id, stap.ronde, true, sec ? (bewijs ?? (vraagBewijs ? "" : undefined)) : undefined);
    volgende();
  };
  useEffect(() => {
    afvinkenRef.current = afvinken;
  });
  const alGedaan = stap ? vinkjes.has(sleutel(stap.oef.id, stap.ronde)) : false;
  const wachtOpTimer = Boolean(sec) && !alGedaan;

  // Rusttimer.
  useEffect(() => {
    if (!rust) return;
    const t = setInterval(() => {
      setRust((r) => {
        if (!r) return r;
        if (r.rest <= 1) {
          clearInterval(t);
          piep();
          setTimeout(() => {
            setRust(null);
            naarRef.current(r.volgende);
          }, 300);
          return { ...r, rest: 0 };
        }
        return { ...r, rest: r.rest - 1 };
      });
    }, 1000);
    return () => clearInterval(t);
  }, [rust?.volgende]); // eslint-disable-line react-hooks/exhaustive-deps

  const gedaanAantal = stappen.filter((s) => vinkjes.has(sleutel(s.oef.id, s.ronde))).length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 40 }}
      transition={{ type: "spring", stiffness: 260, damping: 30 }}
      className="fixed inset-0 z-50 flex flex-col bg-inkt-950"
      role="dialog"
      aria-modal="true"
      aria-label="Training"
    >
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[480px] -translate-x-1/2 rounded-full bg-primary-600/25 blur-[120px]" />

      <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
        {/* Voortgang */}
        <div className="flex items-center gap-3">
          <button onClick={sluit} aria-label="Sluiten" className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-white/10 bg-white/[0.04] text-white/70">
            <X className="h-5 w-5" />
          </button>
          <div className="flex flex-1 gap-[3px]">
            {stappen.map((s) => (
              <div key={s.index} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full transition-all duration-300 ${vinkjes.has(sleutel(s.oef.id, s.ronde)) ? "w-full bg-emerald-400" : s.index === i && !klaar ? "w-full bg-white/70" : "w-0"}`}
                />
              </div>
            ))}
          </div>
          <span className="w-12 text-right text-sm font-bold tabular-nums text-white/60">
            {gedaanAantal}/{totaal}
          </span>
        </div>

        <AnimatePresence mode="wait" custom={richting}>
          {klaar ? (
            <motion.div key="klaar" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-1 flex-col items-center justify-center text-center">
              <div className="relative">
                {[...Array(12)].map((_, k) => (
                  <motion.span
                    key={k}
                    className="absolute left-1/2 top-1/2 h-2.5 w-2.5 rounded-full"
                    style={{ background: ["#f87171", "#34d399", "#fbbf24", "#ffffff"][k % 4] }}
                    initial={{ x: 0, y: 0, opacity: 1 }}
                    animate={{ x: Math.cos((k / 12) * Math.PI * 2) * 120, y: Math.sin((k / 12) * Math.PI * 2) * 120, opacity: 0 }}
                    transition={{ duration: 1.2, ease: "easeOut", delay: 0.15 }}
                  />
                ))}
                <motion.div
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 260, damping: 14 }}
                  className="grid h-32 w-32 place-items-center rounded-full bg-gradient-to-br from-amber-300 to-amber-500 text-inkt-950 shadow-2xl shadow-amber-500/30"
                >
                  <Trophy className="h-16 w-16" />
                </motion.div>
              </div>
              <h2 className="mt-8 font-display text-4xl font-extrabold uppercase">Topper, {voornaam}!</h2>
              <p className="mt-2 text-white/60">De training van vandaag zit erop. Morgen weer?</p>
              {reeks > 1 && (
                <p className="mt-4 flex items-center gap-1.5 rounded-full bg-orange-500/15 px-4 py-1.5 text-sm font-bold text-orange-300">
                  <Flame className="h-4 w-4" /> {reeks} dagen op rij
                </p>
              )}
              {badgesVandaag.length > 0 && (
                <div className="mt-6 grid w-full gap-2">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">Vandaag vrijgespeeld</p>
                  {badgesVandaag.map((id, k) => (
                    <motion.div
                      key={id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.5 + k * 0.15 }}
                      className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.05] p-2.5 pr-4 text-left"
                    >
                      <Medaille id={id} behaald grootte={44} />
                      <span>
                        <span className="block font-bold">{badgeDef(id).naam}</span>
                        <span className="block text-sm text-white/55">{badgeDef(id).uitleg}</span>
                      </span>
                    </motion.div>
                  ))}
                </div>
              )}
              <button onClick={sluit} className="mt-10 w-full rounded-[22px] bg-white py-4 text-lg font-bold text-inkt-950">
                Sluiten
              </button>
            </motion.div>
          ) : rust ? (
            <motion.div key="rust" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-1 flex-col items-center justify-center text-center">
              <p className="text-xs font-bold uppercase tracking-[0.25em] text-sky-300">Even rusten</p>
              <div className="mt-6">
                <Ring deel={rust.rest / (rust.rest > 30 ? 120 : 30)} grootte={220} dikte={14} kleur="#7dd3fc">
                  <span className="font-display text-6xl font-extrabold tabular-nums">
                    {Math.floor(rust.rest / 60)}:{String(rust.rest % 60).padStart(2, "0")}
                  </span>
                </Ring>
              </div>
              <p className="mt-6 text-lg font-semibold">{rust.tekst}</p>
              <p className="mt-1 text-sm text-white/50">Drink wat water en adem rustig.</p>
              <button
                onClick={() => {
                  const v = rust.volgende;
                  setRust(null);
                  naar(v);
                }}
                className="mt-auto flex w-full items-center justify-center gap-2 rounded-[22px] bg-white py-4 text-lg font-bold text-inkt-950"
              >
                <SkipForward className="h-5 w-5" /> Ga verder
              </button>
            </motion.div>
          ) : stap ? (
            <motion.div
              key={stap.index}
              custom={richting}
              initial={{ opacity: 0, x: richting * 60 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: richting * -60 }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              className="flex flex-1 flex-col"
            >
              <p className="mt-6 text-xs font-bold uppercase tracking-[0.22em] text-primary-400">
                {stap.blok.titel}
                {stap.blok.rondes > 1 ? ` · ronde ${stap.ronde} van ${stap.blok.rondes}` : ""}
              </p>
              <h2 className="mt-2 font-display text-[2.1rem] font-extrabold uppercase leading-[1.02]">{stap.oef.naam}</h2>

              <div className="relative mt-5 grid aspect-[4/3] place-items-center overflow-hidden rounded-[32px] border border-white/10 bg-gradient-to-b from-white/[0.10] to-white/[0.02]">
                {stap.oef.figuur ? <Figuur k={stap.oef.figuur} className="w-[82%] text-white" /> : <Zap className="h-16 w-16 text-white/30" />}
                {vinkjes.has(sleutel(stap.oef.id, stap.ronde)) && (
                  <span className="absolute right-4 top-4 flex items-center gap-1 rounded-full bg-emerald-400 px-3 py-1 text-xs font-bold text-inkt-950">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} /> Gedaan
                  </span>
                )}
              </div>

              {stap.oef.beschrijving && <p className="mt-4 text-[15px] leading-relaxed text-white/70">{stap.oef.beschrijving}</p>}

              <div className="mt-auto pt-5">
                {sec ? (
                  <div className="flex items-center justify-between gap-4 rounded-[28px] border border-white/10 bg-white/[0.04] p-4">
                    <Ring deel={rest / sec} grootte={96} dikte={8}>
                      <span className="font-display text-2xl font-extrabold tabular-nums">
                        {Math.floor(rest / 60)}:{String(rest % 60).padStart(2, "0")}
                      </span>
                    </Ring>
                    <div className="flex flex-1 items-center justify-end gap-2">
                      {rest !== sec && (
                        <button onClick={timer.opnieuw} aria-label="Timer opnieuw" className="grid h-14 w-14 place-items-center rounded-2xl border border-white/15 text-white/70">
                          <RotateCcw className="h-5 w-5" />
                        </button>
                      )}
                      <motion.button
                        whileTap={{ scale: 0.95 }}
                        onClick={wissel}
                        className={`flex h-14 items-center gap-2 rounded-2xl px-6 text-lg font-bold ${loopt ? "bg-white/10 text-white" : "bg-primary-600 text-white shadow-lg shadow-primary-900/50"}`}
                      >
                        {loopt ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 fill-current" />}
                        {loopt ? "Pauze" : "Start"}
                      </motion.button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[28px] border border-white/10 bg-white/[0.04] p-5 text-center">
                    <div className="font-display text-5xl font-extrabold">{stap.oef.dosering || "Doe maar"}</div>
                    <div className="mt-1 text-sm text-white/50">Op je eigen tempo, goed uitvoeren gaat voor snel.</div>
                  </div>
                )}

                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => naar(i - 1)}
                    disabled={i === 0}
                    aria-label="Vorige"
                    className="grid h-16 w-16 shrink-0 place-items-center rounded-[22px] border border-white/10 bg-white/[0.04] text-white/70 disabled:opacity-30"
                  >
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    onClick={() => (alGedaan ? volgende() : afvinken())}
                    disabled={wachtOpTimer}
                    className="flex h-16 flex-1 items-center justify-center gap-2 rounded-[22px] bg-emerald-400 text-lg font-extrabold text-inkt-950 shadow-lg shadow-emerald-900/40 disabled:bg-white/[0.07] disabled:text-white/45 disabled:shadow-none"
                  >
                    {wachtOpTimer ? (
                      <>
                        <Lock className="h-5 w-5" /> {loopt ? "Hou vol!" : "Start de timer"}
                      </>
                    ) : (
                      <>
                        <Check className="h-6 w-6" strokeWidth={3} /> {alGedaan ? "Volgende" : "Gedaan"}
                      </>
                    )}
                  </motion.button>
                  <button
                    onClick={volgende}
                    aria-label="Overslaan"
                    className="grid h-16 w-16 shrink-0 place-items-center rounded-[22px] border border-white/10 bg-white/[0.04] text-white/70"
                  >
                    <SkipForward className="h-6 w-6" />
                  </button>
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
