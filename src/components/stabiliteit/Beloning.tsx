"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarCheck, Crown, EyeOff, Flame, Footprints, Gem, Lock, Medal, Rocket, Star, Sun, Trophy, Users, X } from "lucide-react";
import { BONUS_VOLLEDIG, badgeDef, volgendeBadge, type BadgeDef, type BadgeStand, type Icoon, type KlassementRij, type Niveau } from "@/lib/stabiliteit/beloning";

const ICOON: Record<Icoon, typeof Star> = {
  voet: Footprints,
  ster: Star,
  vlam: Flame,
  kalender: CalendarCheck,
  kroon: Crown,
  weekend: Sun,
  comeback: Rocket,
  schild: Gem,
};

const NIVEAU: Record<Niveau, { vlak: string; rand: string; tekst: string; gloed: string; label: string }> = {
  brons: { vlak: "from-orange-300 via-amber-600 to-orange-900", rand: "ring-orange-300/40", tekst: "text-orange-950", gloed: "shadow-orange-600/30", label: "Brons" },
  zilver: { vlak: "from-white via-slate-300 to-slate-500", rand: "ring-white/50", tekst: "text-slate-800", gloed: "shadow-slate-300/25", label: "Zilver" },
  goud: { vlak: "from-yellow-100 via-amber-300 to-amber-600", rand: "ring-yellow-200/60", tekst: "text-amber-950", gloed: "shadow-amber-400/40", label: "Goud" },
  legende: { vlak: "from-fuchsia-300 via-primary-500 to-amber-300", rand: "ring-fuchsia-200/60", tekst: "text-white", gloed: "shadow-fuchsia-500/40", label: "Legende" },
};

const eenheid = (def: BadgeDef, n: number) => (n === 1 ? def.eenheid.replace("dagen", "dag").replace("trainingen", "training") : def.eenheid);

/** Een badge als medaille. Niet behaald: grijs met een slotje. */
export function Medaille({ id, behaald, grootte = 64 }: { id: string; behaald: boolean; grootte?: number }) {
  const def = badgeDef(id);
  const I = ICOON[def.icoon];
  const n = NIVEAU[def.niveau];
  const icoon = Math.round(grootte * 0.42);
  if (!behaald)
    return (
      <span className="relative grid shrink-0 place-items-center rounded-full border border-dashed border-white/15 bg-white/[0.04] text-white/20" style={{ width: grootte, height: grootte }}>
        <I style={{ width: icoon, height: icoon }} />
        <span className="absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full bg-inkt-800 text-white/50 ring-2 ring-inkt-950">
          <Lock className="h-2.5 w-2.5" />
        </span>
      </span>
    );
  return (
    <span
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br ring-2 ${n.vlak} ${n.rand} ${n.tekst} shadow-lg ${n.gloed}`}
      style={{ width: grootte, height: grootte }}
    >
      <span aria-hidden className="absolute inset-[12%] rounded-full border border-white/35" />
      <span aria-hidden className="absolute -left-1/4 -top-1/2 h-full w-[150%] rotate-12 bg-gradient-to-b from-white/45 to-transparent" />
      <I className="relative" style={{ width: icoon, height: icoon }} strokeWidth={2.4} />
    </span>
  );
}

function datumKort(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-BE", { day: "numeric", month: "long", timeZone: "UTC" });
}

/** Het tabblad Badges. */
export function BadgesScherm({ standen, nu }: { standen: BadgeStand[]; nu: string }) {
  const [gekozen, setGekozen] = useState<string | null>(null);
  const behaald = standen.filter((s) => s.behaald).length;
  const volgende = volgendeBadge(standen);
  const keuze = gekozen ? standen.find((s) => s.id === gekozen) : null;
  return (
    <section className="mt-7">
      <div className="flex items-end justify-between">
        <h1 className="font-display text-[2.2rem] font-extrabold uppercase leading-none tracking-tight">Badges</h1>
        <span className="text-sm font-semibold tabular-nums text-white/50">
          {behaald} van {standen.length}
        </span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
        <motion.div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-amber-500" initial={false} animate={{ width: `${(behaald / standen.length) * 100}%` }} />
      </div>

      {volgende && <VolgendeBadge v={volgende} className="mt-5" />}

      <div className="mt-6 grid grid-cols-3 gap-x-3 gap-y-5">
        {standen.map((s) => {
          const def = badgeDef(s.id);
          const nieuw = s.behaald === nu;
          return (
            <button key={s.id} type="button" onClick={() => setGekozen(s.id)} className="relative grid justify-items-center gap-2 text-center">
              <Medaille id={s.id} behaald={Boolean(s.behaald)} grootte={68} />
              {nieuw && <span className="absolute -top-1 right-2 rounded-full bg-primary-500 px-1.5 py-0.5 text-[10px] font-bold uppercase">Nieuw</span>}
              <span className={`text-[13px] font-semibold leading-tight ${s.behaald ? "text-white" : "text-white/40"}`}>{def.naam}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-8 text-center text-xs leading-relaxed text-white/40">Een dag telt mee vanaf de helft van de training.</p>

      <AnimatePresence>
        {keuze && (
          <motion.div className="fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setGekozen(null)}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={badgeDef(keuze.id).naam}
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              className="mx-auto grid w-full max-w-md justify-items-center rounded-t-[32px] border-t border-white/10 bg-inkt-900 px-6 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-3 text-center"
            >
              <div className="h-1.5 w-12 rounded-full bg-white/20" />
              <button onClick={() => setGekozen(null)} aria-label="Sluiten" className="ml-auto grid h-9 w-9 place-items-center rounded-xl border border-white/10 text-white/60">
                <X className="h-4 w-4" />
              </button>
              <Medaille id={keuze.id} behaald={Boolean(keuze.behaald)} grootte={112} />
              <p className="mt-4 text-xs font-bold uppercase tracking-[0.2em] text-white/45">{NIVEAU[badgeDef(keuze.id).niveau].label}</p>
              <h2 className="mt-1 font-display text-3xl font-extrabold uppercase">{badgeDef(keuze.id).naam}</h2>
              <p className="mt-1 text-white/70">{badgeDef(keuze.id).uitleg}</p>
              {keuze.behaald ? (
                <p className="mt-4 rounded-full bg-emerald-400/15 px-4 py-1.5 text-sm font-semibold text-emerald-300">Behaald op {datumKort(keuze.behaald)}</p>
              ) : (
                <div className="mt-5 w-full">
                  <div className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
                    <div className="h-full rounded-full bg-primary-500" style={{ width: `${(keuze.stand / keuze.doel) * 100}%` }} />
                  </div>
                  <p className="mt-2 text-sm text-white/55 tabular-nums">
                    {keuze.stand} van {keuze.doel} {eenheid(badgeDef(keuze.id), keuze.doel)}
                  </p>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/** "Nog 2 dagen op rij tot Weekstrijder", met voortgangsbalk. */
export function VolgendeBadge({ v, className = "", onClick }: { v: BadgeStand & { def: BadgeDef }; className?: string; onClick?: () => void }) {
  const rest = v.doel - v.stand;
  const Tag = onClick ? "button" : "div";
  return (
    <Tag type={onClick ? "button" : undefined} onClick={onClick} className={`flex w-full items-center gap-4 rounded-[24px] border border-white/10 bg-white/[0.04] p-4 text-left ${className}`}>
      <Medaille id={v.id} behaald={false} grootte={52} />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/45">Volgende badge</p>
        <p className="mt-0.5 font-semibold">
          {v.def.naam} <span className="font-normal text-white/50">· nog {rest} {eenheid(v.def, rest)}</span>
        </p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
          <motion.div className="h-full rounded-full bg-gradient-to-r from-primary-400 to-primary-600" initial={false} animate={{ width: `${(v.stand / v.doel) * 100}%` }} />
        </div>
      </div>
    </Tag>
  );
}

type Periode = "week" | "maand" | "badges";
const PERIODES: [Periode, string][] = [
  ["week", "Deze week"],
  ["maand", "Deze maand"],
  ["badges", "Badges"],
];

function rangschik(rijen: KlassementRij[], p: Periode) {
  const waarde = (r: KlassementRij) => r[p];
  const lijst = [...rijen].sort((a, b) => waarde(b) - waarde(a) || b.reeks - a.reeks || a.naam.localeCompare(b.naam));
  let plaats = 0;
  return lijst.map((r, i) => {
    if (i === 0 || waarde(r) !== waarde(lijst[i - 1])) plaats = i + 1;
    return { ...r, plaats, waarde: waarde(r) };
  });
}

function Avatar({ naam, ik, grootte = 40 }: { naam: string; ik?: boolean; grootte?: number }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full font-display font-extrabold uppercase ${ik ? "bg-primary-600 text-white" : "bg-white/10 text-white/80"}`}
      style={{ width: grootte, height: grootte, fontSize: grootte * 0.4 }}
    >
      {naam.trim()[0]}
    </span>
  );
}

const PODIUM = [
  { hoogte: "h-20", plaats: 2 },
  { hoogte: "h-28", plaats: 1 },
  { hoogte: "h-14", plaats: 3 },
];
const PODIUMKLEUR: Record<number, string> = {
  1: "from-yellow-200 to-amber-500 text-amber-950",
  2: "from-slate-200 to-slate-400 text-slate-900",
  3: "from-orange-300 to-orange-700 text-orange-950",
};

/** Het tabblad Klassement. */
export function KlassementScherm({
  rijen,
  ploeg,
  inKlassement,
  onKlassement,
}: {
  rijen: KlassementRij[];
  ploeg: string;
  inKlassement: boolean;
  onKlassement?: (aan: boolean) => void;
}) {
  const [p, setP] = useState<Periode>("week");
  const zichtbaar = rijen.filter((r) => !r.verborgen || r.ik);
  const lijst = rangschik(zichtbaar, p);
  const soort = p === "badges" ? "badges" : "punten";
  const top = lijst.filter((r) => r.plaats <= 3 && r.waarde > 0).slice(0, 3);
  const podium = top.length === 3 ? [top[1], top[0], top[2]] : null;
  return (
    <section className="mt-7">
      <p className="text-sm font-medium text-white/50">{ploeg}</p>
      <h1 className="mt-1 font-display text-[2.2rem] font-extrabold uppercase leading-none tracking-tight">Klassement</h1>

      <div className="mt-5 flex gap-1 rounded-2xl border border-white/10 bg-white/[0.04] p-1" role="tablist">
        {PERIODES.map(([k, t]) => (
          <button
            key={k}
            role="tab"
            aria-selected={p === k}
            onClick={() => setP(k)}
            className={`flex-1 rounded-xl py-2 text-sm font-semibold transition ${p === k ? "bg-white text-inkt-950" : "text-white/60"}`}
          >
            {t}
          </button>
        ))}
      </div>

      {!inKlassement && (
        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-amber-300/25 bg-amber-300/10 p-4">
          <EyeOff className="h-5 w-5 shrink-0 text-amber-200" />
          <p className="flex-1 text-sm text-amber-50/90">Je doet niet mee. Je ploegmaats zien jou niet in het klassement.</p>
          {onKlassement && (
            <button onClick={() => onKlassement(true)} className="shrink-0 rounded-xl bg-amber-300 px-3 py-2 text-sm font-bold text-inkt-950">
              Doe mee
            </button>
          )}
        </div>
      )}

      {podium && (
        <div className="mt-6 grid grid-cols-3 items-end gap-2">
          {podium.map((r, i) => (
            <motion.div
              key={r.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 * PODIUM[i].plaats }}
              className="grid justify-items-center gap-2 text-center"
            >
              {r.plaats === 1 && <Crown className="h-6 w-6 text-amber-300" />}
              <Avatar naam={r.naam} ik={r.ik} grootte={PODIUM[i].plaats === 1 ? 60 : 48} />
              <span className="max-w-full truncate text-sm font-semibold">{r.ik ? "Jij" : r.naam}</span>
              <div className={`grid w-full place-items-center rounded-t-2xl bg-gradient-to-b ${PODIUMKLEUR[r.plaats]} ${PODIUM[i].hoogte}`}>
                <div>
                  <div className="font-display text-2xl font-extrabold leading-none">{r.plaats}</div>
                  <div className="mt-1 text-xs font-bold tabular-nums opacity-80">
                    {r.waarde} {soort === "badges" ? (r.waarde === 1 ? "badge" : "badges") : "pt"}
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <ol className={`grid gap-2 ${podium ? "mt-3" : "mt-6"}`}>
        {lijst.map((r) => (
          <motion.li
            layout
            key={r.id}
            className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 ${r.ik ? "border-primary-500/50 bg-primary-500/10" : "border-white/[0.07] bg-white/[0.03]"} ${r.verborgen ? "opacity-60" : ""}`}
          >
            <span className={`w-6 text-center font-display text-lg font-extrabold tabular-nums ${r.plaats <= 3 && r.waarde > 0 ? "text-amber-300" : "text-white/40"}`}>{r.plaats}</span>
            <Avatar naam={r.naam} ik={r.ik} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">
                {r.naam}
                {r.ik && <span className="ml-1.5 text-xs font-bold uppercase text-primary-300">jij</span>}
              </div>
              <div className="mt-0.5 flex items-center gap-3 whitespace-nowrap text-xs text-white/50">
                <span className="flex items-center gap-1">
                  <Flame className={`h-3.5 w-3.5 ${r.reeks ? "text-orange-400" : ""}`} />
                  {r.reeks} {r.reeks === 1 ? "dag" : "dagen"}
                </span>
                <span className="flex items-center gap-1">
                  <Medal className="h-3.5 w-3.5" />
                  {r.badges}
                </span>
                <span className="flex -space-x-1.5">
                  {r.laatste.map((b) => (
                    <Medaille key={b} id={b} behaald grootte={18} />
                  ))}
                </span>
              </div>
            </div>
            <div className="text-right">
              <div className="font-display text-2xl font-extrabold tabular-nums leading-none">{r.waarde}</div>
              <div className="text-[11px] text-white/45">{soort === "badges" ? (r.waarde === 1 ? "badge" : "badges") : "punten"}</div>
            </div>
          </motion.li>
        ))}
      </ol>

      {zichtbaar.filter((r) => !r.ik).length === 0 && (
        <div className="mt-4 grid justify-items-center gap-2 rounded-3xl border border-white/10 p-6 text-center">
          <Users className="h-7 w-7 text-white/40" />
          <p className="text-white/70">Nog geen ploegmaats in het klassement.</p>
          <p className="text-sm text-white/45">Daag ze uit om ook mee te doen!</p>
        </div>
      )}

      <div className="mt-6 flex items-start gap-3 rounded-2xl bg-white/[0.04] p-4 text-sm text-white/55">
        <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <p>
          1 punt per vinkje, {BONUS_VOLLEDIG} extra voor een volledige training. De week begint op maandag, de maand op de eerste.
        </p>
      </div>

      {inKlassement && onKlassement && (
        <button onClick={() => onKlassement(false)} className="mx-auto mt-5 block text-xs text-white/35 underline underline-offset-4">
          Liever niet in het klassement staan
        </button>
      )}
    </section>
  );
}

/** Melding bovenaan als er een badge vrijgespeeld wordt. */
export function BadgeMelding({ id, onTik, onWeg }: { id: string | null; onTik: () => void; onWeg: () => void }) {
  return (
    <AnimatePresence>
      {id && (
        <motion.button
          key={id}
          type="button"
          onClick={onTik}
          initial={{ y: -120, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -120, opacity: 0 }}
          transition={{ type: "spring", stiffness: 380, damping: 28 }}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          onDragEnd={(_, i) => i.offset.y < -30 && onWeg()}
          className="fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[70] mx-auto flex w-[calc(100%-2rem)] max-w-sm items-center gap-3.5 rounded-[24px] border border-amber-300/30 bg-inkt-900/95 p-3 pr-5 text-left shadow-2xl shadow-black/60 backdrop-blur"
          role="status"
        >
          <motion.span initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 12, delay: 0.15 }}>
            <Medaille id={id} behaald grootte={56} />
          </motion.span>
          <span className="min-w-0">
            <span className="block text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Badge vrijgespeeld!</span>
            <span className="block font-display text-xl font-extrabold uppercase leading-tight">{badgeDef(id).naam}</span>
            <span className="block truncate text-sm text-white/60">{badgeDef(id).uitleg}</span>
          </span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}
