import type { TrainerBericht } from "@/lib/jeugd/trainerbericht";

/**
 * Het gesprek tussen de trainers en thuis, oudste eerst.
 *
 * kant "staf": in het spelersdossier, met naar wie het ging en wie een bericht
 *   van thuis al las.
 * kant "ouders" of "speler": op de antwoordpagina en in Mijn KWS; wat je zelf
 *   schreef heet "Jij".
 */

function wanneer(d: string): string {
  return new Date(d).toLocaleString("nl-BE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Brussels" });
}

export function TrainerGesprek({ berichten, kant, voornaam }: { berichten: TrainerBericht[]; kant: "staf" | "ouders" | "speler"; voornaam: string }) {
  if (!berichten.length) return null;
  return (
    <ol className="grid gap-2.5">
      {berichten.map((b) => {
        const trainer = b.van === "trainer";
        const zelf = !trainer && kant !== "staf" && ((kant === "speler" && b.van === "speler") || (kant === "ouders" && b.van === "ouders"));
        const wie = trainer
          ? `${b.door ?? "De trainer"}${b.functie ? `, ${b.functie.charAt(0).toLowerCase()}${b.functie.slice(1)}` : ""}`
          : zelf
            ? "Jij"
            : b.van === "speler"
              ? voornaam
              : kant === "staf"
                ? `Ouders${b.door ? ` (${b.door})` : ""}`
                : b.door || "Ouders";
        const nieuw = kant === "staf" && !trainer && !b.gelezen;
        return (
          <li
            key={b.id}
            className={`grid min-w-0 gap-1 rounded-xl px-3.5 py-2.5 ${
              trainer ? "mr-8 bg-zand-100" : nieuw ? "ml-8 border border-primary-200 bg-primary-50" : "ml-8 border border-amber-200 bg-amber-50"
            }`}
          >
            <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-inkt-600">
              <span className="font-semibold text-inkt-800">
                {wie}
                {nieuw && <span className="ml-2 rounded bg-primary-700 px-1.5 py-px text-[10px] font-bold uppercase text-white">nieuw</span>}
              </span>
              <span>{wanneer(b.aangemaakt)}</span>
            </span>
            <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-inkt-900">{b.tekst}</p>
            {kant === "staf" && trainer && b.naar.length > 0 && <span className="break-all text-xs text-inkt-500">naar {b.naar.join(", ")}</span>}
            {kant === "staf" && !trainer && b.gelezen_door && <span className="text-xs text-inkt-500">gelezen door {b.gelezen_door}</span>}
          </li>
        );
      })}
    </ol>
  );
}
