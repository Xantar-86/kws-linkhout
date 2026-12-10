"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

const ELKE = 60_000;

/** Pagina's waar iets ingevuld wordt: daar vernieuwt er nooit iets. */
const INVULPAGINA = /^\/spelers\/evaluaties\/(nieuw|[^/]+\/(vragen|speler\/[^/]+))\/?$/;

/** Staat de cursor in een veld, of is er een venster open? */
function inEenVeld(): boolean {
  const actief = document.activeElement as HTMLElement | null;
  if (actief && (actief.matches("input, textarea, select") || actief.isContentEditable)) return true;
  return Boolean(document.querySelector("dialog[open]"));
}

/** Staat er in een veld iets anders dan wat de pagina zelf invulde? */
function ietsIngevuld(): boolean {
  for (const v of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("main input, main textarea, main select")) {
    if (v instanceof HTMLSelectElement) {
      if ([...v.options].some((o) => o.selected !== o.defaultSelected)) return true;
    } else if (v instanceof HTMLInputElement && (v.type === "checkbox" || v.type === "radio")) {
      if (v.checked !== v.defaultChecked) return true;
    } else if (v.type !== "hidden" && v.type !== "file" && v.value !== v.defaultValue) return true;
  }
  return false;
}

/**
 * Vernieuwt de gegevens van de pagina elke minuut, zodat bv. een nieuwe vraag
 * voor de coördinator er vanzelf bij komt. Wat iemand aan het invullen is, mag
 * nooit verloren gaan, dus vernieuwt er niets:
 * - op een pagina waar een evaluatie of vragen ingevuld worden;
 * - zodra iemand in een formulier begint te typen, te klikken of te kiezen,
 *   tot het verstuurd is of je naar een andere pagina gaat;
 * - als de cursor in een veld staat of er iets ingevuld is dat nog niet weg is;
 * - als het tabblad niet zichtbaar is.
 *
 * Komt het tabblad of de app terug in beeld, dan meteen als de laatste
 * vernieuwing langer dan `terugNa` geleden is. Voor Mijn KWS op de gsm is dat
 * kort: wie de app terug opent, wil zien wat er veranderd is.
 *
 * Gebruikt in het spelersdossier en in Mijn KWS.
 */
export function AutoVernieuwen({ terugNa = ELKE }: { terugNa?: number }) {
  const router = useRouter();
  const pad = usePathname();
  const laatst = useRef(0);
  const bezig = useRef(false);

  useEffect(() => {
    laatst.current = Date.now();
    bezig.current = false;
    if (INVULPAGINA.test(pad)) return;

    const probeer = (drempel: number) => {
      if (document.visibilityState !== "visible" || bezig.current || inEenVeld() || ietsIngevuld()) return;
      if (Date.now() - laatst.current < drempel - 1000) return;
      laatst.current = Date.now();
      router.refresh();
    };
    const tik = () => probeer(ELKE);
    const terug = () => probeer(terugNa);
    // Elke aanraking van een formulier telt: ook knoppen zoals scores of keuzes.
    const raakt = (e: Event) => {
      const doel = e.target as HTMLElement | null;
      if (!doel?.closest("main")) return;
      if (e.type === "click" && !doel.closest("form, details, [role=dialog]")) return;
      if (e.type === "click" && (doel.closest("button[type=submit], input[type=submit]") || doel.closest("a"))) return;
      bezig.current = true;
    };
    // Verstuurd: na een korte pauze mag er weer vernieuwd worden.
    const verstuurd = () => {
      setTimeout(() => {
        bezig.current = false;
        laatst.current = Date.now();
      }, 3000);
    };

    const klok = setInterval(tik, 15_000);
    document.addEventListener("visibilitychange", terug);
    window.addEventListener("pageshow", terug);
    document.addEventListener("input", raakt, true);
    document.addEventListener("change", raakt, true);
    document.addEventListener("click", raakt, true);
    document.addEventListener("submit", verstuurd, true);
    return () => {
      clearInterval(klok);
      document.removeEventListener("visibilitychange", terug);
      window.removeEventListener("pageshow", terug);
      document.removeEventListener("input", raakt, true);
      document.removeEventListener("change", raakt, true);
      document.removeEventListener("click", raakt, true);
      document.removeEventListener("submit", verstuurd, true);
    };
  }, [router, pad, terugNa]);

  return null;
}
