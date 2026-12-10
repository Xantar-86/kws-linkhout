"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share, X } from "lucide-react";

/**
 * Mijn KWS als app op de gsm. Het is een web-app: geen winkel nodig, gewoon
 * "Zet op beginscherm". Op Android (Chrome) kan dat met een knop, op een
 * iPhone toont de kaart de twee stappen in Safari.
 */

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const WEG = "mijnkws-installeren-weg";
let opgevangen: InstallEvent | null = null;
const luisteraars = new Set<() => void>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    opgevangen = e as InstallEvent;
    luisteraars.forEach((f) => f());
  });
  window.addEventListener("appinstalled", () => {
    opgevangen = null;
    localStorage.setItem(WEG, "1");
    luisteraars.forEach((f) => f());
  });
}

function abonneer(f: () => void) {
  luisteraars.add(f);
  return () => luisteraars.delete(f);
}

type Omgeving = "server" | "app" | "weg" | "ios" | "knop" | "niets";

function omgeving(): Omgeving {
  const app = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (app) return "app";
  if (localStorage.getItem(WEG)) return "weg";
  if (opgevangen) return "knop";
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return "ios";
  return "niets";
}

/** Registreert de service worker (enkel voor /mijn-kws). Toont zelf niets. */
export function AppKoppeling() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/mijn-kws-sw.js", { scope: "/mijn-kws" }).catch(() => {});
  }, []);
  return null;
}

export function InstallKaart() {
  const [, herteken] = useState(0);
  const waar = useSyncExternalStore(abonneer, omgeving, () => "server" as Omgeving);
  if (waar === "server" || waar === "app" || waar === "weg" || waar === "niets") return null;

  const sluit = () => {
    localStorage.setItem(WEG, "1");
    herteken((n) => n + 1);
    luisteraars.forEach((f) => f());
  };

  return (
    <section className="relative grid gap-3 overflow-hidden rounded-2xl bg-inkt-900 p-5 text-white shadow-zwevend">
      <div aria-hidden className="pointer-events-none absolute -right-10 top-0 h-full w-40 skew-x-[-20deg] bg-primary-700/80" />
      <button onClick={sluit} aria-label="Niet meer tonen" className="absolute right-3 top-3 z-10 rounded-full p-1.5 text-white/70 hover:bg-white/10 hover:text-white">
        <X className="h-4 w-4" />
      </button>
      <div className="relative grid gap-1 pr-24">
        <h2 className="font-display text-xl font-bold uppercase">Mijn KWS als app</h2>
        <p className="text-sm text-white/75">Zet Mijn KWS op het beginscherm van je gsm. Dan open je het met één tik, net als een app.</p>
      </div>
      {waar === "knop" ? (
        <button
          onClick={async () => {
            if (!opgevangen) return;
            await opgevangen.prompt();
            const keuze = await opgevangen.userChoice;
            if (keuze.outcome === "accepted") sluit();
          }}
          className="relative flex w-fit items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-inkt-900"
        >
          <Download className="h-4 w-4" /> Installeren
        </button>
      ) : (
        <ol className="relative grid gap-1.5 text-sm text-white/90">
          <li className="flex items-center gap-2">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-primary-600 text-xs font-bold">1</span>
            Tik in Safari onderaan op <Share className="inline h-4 w-4" /> <strong>Deel</strong>.
          </li>
          <li className="flex items-center gap-2">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-primary-600 text-xs font-bold">2</span>
            Kies <strong>Zet op beginscherm</strong>.
          </li>
        </ol>
      )}
    </section>
  );
}
