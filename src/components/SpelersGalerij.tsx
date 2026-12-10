"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, User, X } from "lucide-react";
import type { Speler } from "@/lib/spelers";
import { GEEN_VERGROTING, type Kernlid } from "@/lib/kernen";
import { alKlaar } from "@/lib/beelden";

/** Een lid van de kern waar wél een foto van is. */
type MetFoto = Kernlid & { klein: string; groot: string };

function heeftFoto(lid: Kernlid): lid is MetFoto {
  return Boolean(lid.klein && lid.groot);
}

/** Het eerste woord van de naam. */
function voornaam(naam: string): string {
  return naam.split(" ")[0];
}

/** Alles na het eerste woord; "Jacob Van Genechten" blijft dus samen. */
function achternaam(naam: string): string {
  return naam.split(" ").slice(1).join(" ");
}

/**
 * Het vergrote portret met de naam eronder.
 *
 * Zowel het spelersraster als de trainer gebruiken dit, zodat een foto overal
 * op dezelfde manier opengaat.
 */
/**
 * Haalt de foto's links en rechts alvast op.
 *
 * Zonder dit begint het ophalen pas als je op de pijl duwt en kijk je een
 * tel of twee naar een leeg vak. Deze beelden staan onzichtbaar in een hoekje
 * met precies dezelfde eigenschappen als het grote beeld, zodat de browser
 * hetzelfde adres opvraagt en het straks uit zijn geheugen haalt.
 */
function Voorlader({
  bronnen,
  breedte,
  hoogte,
  sizes,
}: {
  bronnen: string[];
  breedte: number;
  hoogte: number;
  sizes: string;
}) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute h-px w-px overflow-hidden opacity-0"
    >
      {bronnen.map((bron) => (
        <Image
          key={bron}
          src={bron}
          unoptimized={alKlaar(bron)}
          alt=""
          width={breedte}
          height={hoogte}
          sizes={sizes}
          loading="eager"
        />
      ))}
    </div>
  );
}

function Vergroting({
  personen,
  index,
  onSluit,
  onWissel,
}: {
  personen: MetFoto[];
  index: number;
  onSluit: () => void;
  onWissel: (nieuw: number) => void;
}) {
  const vorige = useCallback(
    () => onWissel((index - 1 + personen.length) % personen.length),
    [index, personen.length, onWissel]
  );
  const volgende = useCallback(
    () => onWissel((index + 1) % personen.length),
    [index, personen.length, onWissel]
  );

  useEffect(() => {
    const opToets = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSluit();
      else if (e.key === "ArrowLeft") vorige();
      else if (e.key === "ArrowRight") volgende();
    };
    window.addEventListener("keydown", opToets);
    // Achtergrond niet laten meescrollen zolang het beeld openstaat.
    const vorigeOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", opToets);
      document.body.style.overflow = vorigeOverflow;
    };
  }, [onSluit, vorige, volgende]);

  const persoon = personen[index];

  // Alleen de buren, want alle portretten tegelijk ophalen zou de lijn dichtslibben.
  const buren = [
    personen[(index - 1 + personen.length) % personen.length]?.groot,
    personen[(index + 1) % personen.length]?.groot,
  ].filter((b): b is string => Boolean(b) && b !== persoon.groot);

  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center bg-black/85 p-4"
      onClick={onSluit}
      role="dialog"
      aria-modal="true"
      aria-label={persoon.naam}
    >
      <button
        type="button"
        onClick={onSluit}
        className="absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
        aria-label="Sluiten"
      >
        <X className="h-6 w-6" />
      </button>

      {personen.length > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              vorige();
            }}
            className="absolute left-1 sm:left-6 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
            aria-label="Vorige"
          >
            <ChevronLeft className="h-6 w-6 sm:h-7 sm:w-7" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              volgende();
            }}
            className="absolute right-1 sm:right-6 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
            aria-label="Volgende"
          >
            <ChevronRight className="h-6 w-6 sm:h-7 sm:w-7" />
          </button>
        </>
      )}

      {/* Op een smal scherm blijft er ruimte vrij voor de pijlen naast het
          beeld, anders staan die er bovenop. */}
      <figure
        className="max-h-full max-w-3xl px-10 sm:px-0"
        onClick={(e) => e.stopPropagation()}
      >
        <Image
          src={persoon.groot}
          unoptimized={alKlaar(persoon.groot)}
          alt={persoon.naam}
          width={1400}
          height={1400}
          sizes="(max-width: 768px) 80vw, 700px"
          className="max-h-[70vh] w-auto rounded-lg object-contain sm:max-h-[78vh]"
          priority
        />
        <Voorlader
          bronnen={buren}
          breedte={1400}
          hoogte={1400}
          sizes="(max-width: 768px) 80vw, 700px"
        />
        <figcaption className="mt-3 text-center text-base font-medium text-white sm:text-lg">
          {persoon.naam}
        </figcaption>
      </figure>
    </div>
  );
}

/**
 * De spelers van een ploeg als raster van portretten.
 *
 * Wijs een speler aan en de foto springt fors naar voren, over de buren heen;
 * klik erop en je krijgt hem groot te zien, met de pijltjestoetsen om door de
 * ploeg te bladeren.
 */
export function SpelersGalerij({ spelers }: { spelers: Kernlid[] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (spelers.length === 0) return null;

  // Bladeren gaat alleen langs de portretten die er zijn, dus de lege vakjes
  // slaan we over in het vergrote beeld.
  const metFoto = spelers.filter(heeftFoto);

  return (
    <>
      {/* De uitvergroting bij het aanwijzen mag buiten het raster komen, dus
          hier geen overflow afkappen. */}
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 overflow-visible">
        {spelers.map((speler) =>
          !heeftFoto(speler) ? (
            // Nog geen portret: wel in het raster, zodat de kern volledig is.
            <div key={speler.naam} className="text-left">
              <div className="flex aspect-square items-center justify-center rounded-lg border border-dashed border-gray-200 bg-gray-50">
                <User className="h-7 w-7 text-gray-300" />
              </div>
              <p className="mt-1.5 h-7 text-[11px] leading-3.5 text-gray-400 sm:h-8 sm:text-xs sm:leading-4">
                <span className="block truncate">{voornaam(speler.naam)}</span>
                <span className="block truncate">{achternaam(speler.naam)}</span>
              </p>
            </div>
          ) : (
          <button
            key={speler.klein}
            type="button"
            onClick={() => setOpen(metFoto.indexOf(speler))}
            // Tailwind past hover alleen toe op toestellen die het kennen, dus
            // op een telefoon blijft de tegel gewoon staan. Daar geeft de
            // indruk bij het aantikken de terugkoppeling.
            className="group relative origin-center text-left transition-transform duration-200 ease-out active:scale-95 hover:z-20 hover:scale-[1.9] hover:active:scale-[1.9] focus-visible:z-20 focus-visible:scale-[1.9] focus:outline-none"
            aria-label={`Foto van ${speler.naam} groter bekijken`}
          >
            <div className="relative aspect-square overflow-hidden rounded-lg bg-gray-100 shadow-sm ring-0 transition-shadow duration-200 group-hover:shadow-2xl group-hover:ring-2 group-hover:ring-primary/40">
              {/* Ruim genomen, want bij het aanwijzen wordt de tegel bijna
                  dubbel zo groot en moet hij scherp blijven. */}
              <Image
                src={speler.klein}
                unoptimized={alKlaar(speler.klein)}
                alt={speler.naam}
                fill
                sizes="(max-width: 640px) 60vw, 440px"
                className="object-cover"
              />
            </div>
            {/* Altijd twee regels, ook als de achternaam kort is. Anders
                worden de tegels ongelijk hoog en loopt het raster scheef.
                Bij het aanwijzen verdwijnt de naam, want die zou onder de
                uitvergrote foto toch niet meer leesbaar staan. */}
            <p className="mt-1.5 h-7 text-[11px] leading-3.5 text-gray-700 transition-opacity duration-150 group-hover:opacity-0 sm:h-8 sm:text-xs sm:leading-4">
              <span className="block truncate">{voornaam(speler.naam)}</span>
              <span className="block truncate">{achternaam(speler.naam)}</span>
            </p>
          </button>
          )
        )}
      </div>

      {open !== null && (
        <Vergroting
          personen={metFoto}
          index={open}
          onSluit={() => setOpen(null)}
          onWissel={setOpen}
        />
      )}
    </>
  );
}

/**
 * Het ronde portret van een trainer naast zijn naam.
 *
 * Doet hetzelfde als een speler in het raster: groter worden bij aanwijzen en
 * opengaan bij klikken.
 */
export function TrainerAvatar({ trainer }: { trainer: Speler }) {
  const [open, setOpen] = useState(false);

  // Van sommige trainers is de foto nog niet goed genoeg om te vergroten;
  // die blijft klein en is niet aanklikbaar.
  if (GEEN_VERGROTING.includes(trainer.naam)) {
    return (
      <div className="relative mr-3 h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gray-100 shadow-sm">
        <Image
          src={trainer.klein}
          unoptimized={alKlaar(trainer.klein)}
          alt={trainer.naam}
          fill
          sizes="80px"
          className="object-cover"
        />
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative mr-3 h-10 w-10 shrink-0 origin-center overflow-hidden rounded-full bg-gray-100 shadow-sm transition-transform duration-200 ease-out active:scale-95 hover:z-20 hover:scale-[2.4] hover:shadow-2xl hover:active:scale-[2.4] focus-visible:z-20 focus-visible:scale-[2.4] focus:outline-none"
        aria-label={`Foto van ${trainer.naam} groter bekijken`}
      >
        {/* De foto staat op veertig pixels maar groeit bij het aanwijzen tot
            ruim het dubbele. Zonder een ruimere hint haalt Next een minuscule
            versie op en wordt het uitvergrote beeld wazig. */}
        <Image
          src={trainer.klein}
          unoptimized={alKlaar(trainer.klein)}
          alt={trainer.naam}
          fill
          sizes="256px"
          className="object-cover"
        />
      </button>

      {open && (
        <Vergroting
          personen={[trainer]}
          index={0}
          onSluit={() => setOpen(false)}
          onWissel={() => {}}
        />
      )}
    </>
  );
}
