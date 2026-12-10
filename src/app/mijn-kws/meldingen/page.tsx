import type { Metadata } from "next";
import Link from "next/link";
import { Bell, Trash2 } from "lucide-react";
import { vereisAccount } from "@/lib/mijn-kws/toegang";
import { allesGelezen, meldingenVan, publiekeSleutel } from "@/lib/mijn-kws/push";
import { Meldingen } from "../Meldingen";
import { meldingWissen } from "../acties";
import { WisAlles } from "./WisAlles";
import { Blok } from "../Onderdelen";

export const metadata: Metadata = { title: "Meldingen" };

function wanneer(iso: string): string {
  return new Date(iso).toLocaleString("nl-BE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Brussels",
  });
}

/** Het belletje: alle meldingen van dit account, nieuwste eerst. */
export default async function MeldingenPagina() {
  const ik = await vereisAccount();
  const lijst = await meldingenVan(ik.id);
  // Eerst lezen, dan als gelezen zetten: zo zie je hier nog welke nieuw waren.
  if (lijst.some((m) => !m.gelezen)) await allesGelezen(ik.id);
  const sleutel = publiekeSleutel();

  return (
    <div className="grid gap-6">
      <Link href="/mijn-kws" className="text-sm text-inkt-600 hover:text-primary-700">
        ← Mijn KWS
      </Link>
      <Blok titel="Meldingen" rechts={lijst.length > 0 ? <WisAlles /> : undefined}>
        {lijst.length === 0 ? (
          <p className="text-sm text-inkt-700">
            Nog geen meldingen. Je krijgt er een bij een nieuw verslag van de trainer, een antwoord van de jeugdcoördinator of een
            evaluatie om in te vullen. Trainingen en wedstrijden blijven in Spond.
          </p>
        ) : (
          <ul className="grid gap-2">
            {lijst.map((m) => (
              <li key={m.id} className="flex items-stretch gap-2">
                <div
                  className={`flex min-w-0 grow items-center gap-3 rounded-xl border px-4 py-3 ${m.gelezen ? "border-zand-200 bg-white" : "border-primary-200 bg-primary-50"}`}
                >
                  <span
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${m.gelezen ? "bg-zand-100 text-inkt-600" : "bg-primary-600 text-white"}`}
                  >
                    <Bell className="h-4 w-4" />
                  </span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="font-semibold text-inkt-900">
                      {m.titel}
                      {!m.gelezen && <span className="ml-2 text-xs font-bold uppercase text-primary-700">Nieuw</span>}
                    </span>
                    <span className="text-sm text-inkt-700">{m.tekst}</span>
                    <span className="text-xs text-inkt-600">
                      {wanneer(m.aangemaakt)}
                      {/* Enkel een link als de melding ergens anders naartoe leidt (verslag, gesprek, evaluatie). */}
                      {m.pad !== "/mijn-kws/meldingen" && (
                        <>
                          {" · "}
                          <Link href={m.pad} className="font-semibold text-primary-700 hover:underline">
                            Bekijken
                          </Link>
                        </>
                      )}
                    </span>
                  </span>
                </div>
                <form action={meldingWissen} className="grid">
                  <input type="hidden" name="id" value={m.id} />
                  <button
                    aria-label={`Melding "${m.titel}" wissen`}
                    className="grid w-11 place-items-center rounded-xl border border-zand-200 bg-white text-inkt-600 transition hover:border-primary-600 hover:text-primary-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </Blok>
      {sleutel && <Meldingen sleutel={sleutel} />}
    </div>
  );
}
