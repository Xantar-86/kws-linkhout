"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";

type MetBadge = Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

/** Het rode cijfer ook op het icoon van de app op het beginscherm, waar dat kan. */
function appBadge(aantal: number) {
  const n = navigator as MetBadge;
  if (aantal > 0) n.setAppBadge?.(aantal).catch(() => {});
  else n.clearAppBadge?.().catch(() => {});
}

/**
 * Het belletje bovenaan het spelersdossier (zoals in Mijn KWS), met het aantal nieuwe meldingen. Werkt zichzelf bij:
 * een app op het beginscherm laat een open pagina staan in plaats van ze
 * opnieuw te laden, dus vragen we het aantal opnieuw als de app terug naar
 * voren komt, bij elke andere pagina en als er een melding binnenkomt.
 */
export function Belletje({ start }: { start: number }) {
  const pad = usePathname();
  const opLijst = pad === "/spelers/meldingen";
  const [aantal, zet] = useState(start);

  const ververs = useCallback(async () => {
    try {
      const r = await fetch("/spelers/meldingen/aantal", { cache: "no-store" });
      if (!r.ok) return;
      const { aantal: n } = (await r.json()) as { aantal: number };
      zet(n);
      appBadge(n);
    } catch {
      // Geen verbinding: het oude aantal blijft staan.
    }
  }, []);

  useEffect(() => {
    // Op de lijst zelf is alles meteen gelezen; daar tonen we 0 (zie getoond).
    if (opLijst) {
      appBadge(0);
      return;
    }
    const t = setTimeout(ververs, 0);
    return () => clearTimeout(t);
  }, [pad, opLijst, ververs]);

  // De service worker van de app "KWS Trainer": nodig om ze op het beginscherm te zetten en voor meldingen.
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/spelers-sw.js", { scope: "/spelers" }).catch(() => {});
  }, []);

  useEffect(() => {
    const zichtbaar = () => document.visibilityState === "visible" && ververs();
    const bericht = (e: MessageEvent) => (e.data as { type?: string } | null)?.type === "melding" && ververs();
    document.addEventListener("visibilitychange", zichtbaar);
    window.addEventListener("focus", ververs);
    navigator.serviceWorker?.addEventListener("message", bericht);
    return () => {
      document.removeEventListener("visibilitychange", zichtbaar);
      window.removeEventListener("focus", ververs);
      navigator.serviceWorker?.removeEventListener("message", bericht);
    };
  }, [ververs]);

  const getoond = opLijst ? 0 : aantal;
  return (
    <Link
      href="/spelers/meldingen"
      aria-label={getoond ? `Meldingen, ${getoond} nieuw` : "Meldingen"}
      className="relative grid h-9 w-9 place-items-center rounded-full border border-white/20 text-white/85 transition hover:border-white/60 hover:text-white"
    >
      <Bell className="h-4 w-4" />
      {getoond > 0 && (
        <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-primary-600 px-1 text-[11px] font-bold leading-none text-white">
          {getoond > 9 ? "9+" : getoond}
        </span>
      )}
    </Link>
  );
}
