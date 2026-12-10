import type { Bericht } from "@/lib/jeugd/antwoord";

/**
 * Het gesprek over een vertrouwelijke opmerking: antwoorden van de club en
 * reacties van de ouders, oudste eerst. Op de coördinatorpagina en op de
 * reactiepagina van de ouders (`voorOuders`: "Jij" in plaats van "Ouders").
 */

function wanneer(d: string): string {
  return new Date(d).toLocaleString("nl-BE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Brussels" });
}

export function Berichten({ berichten, voorOuders = false, metNaam = false }: { berichten: Bericht[]; voorOuders?: boolean; metNaam?: boolean }) {
  if (!berichten.length) return null;
  return (
    <ol className="grid gap-2">
      {berichten.map((b) => {
        const club = b.van === "club";
        const wie = club ? `${b.door ?? "KWS Linkhout"}${voorOuders ? ", KWS Linkhout" : ""}` : voorOuders ? (metNaam && b.door ? b.door : "Jij") : `Ouders${b.door ? ` (${b.door})` : ""}`;
        return (
          <li
            key={b.id}
            className={`grid min-w-0 gap-1 rounded-xl px-3 py-2.5 ${club ? "mr-6 bg-zand-100" : "ml-6 border border-amber-200 bg-amber-50"}`}
          >
            <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-inkt-600">
              <span className="font-semibold text-inkt-800">{wie}</span>
              <span>{wanneer(b.aangemaakt)}</span>
            </span>
            <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-inkt-900">{b.tekst}</p>
            {club && !voorOuders && b.naar.length > 0 && <span className="break-all text-xs text-inkt-500">naar {b.naar.join(", ")}</span>}
          </li>
        );
      })}
    </ol>
  );
}
