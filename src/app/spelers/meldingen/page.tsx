import type { Metadata } from "next";
import Link from "next/link";
import { Bell, Trash2 } from "lucide-react";
import { db } from "@/lib/supabase";
import { vereisGebruiker } from "@/lib/jeugd/toegang";
import { KEUZES, allesGelezen, meldingenVan } from "@/lib/jeugd/meldingen";
import { publiekeSleutel } from "@/lib/mijn-kws/push";
import { Kaart } from "../Onderdelen";
import { PushKnop } from "../PushKnop";
import { EvaluatieKeuze } from "./Keuze";
import { trainerMeldingWissen, trainerMeldingenWissen } from "../meldingen-acties";

export const metadata: Metadata = { title: "Meldingen" };

function wanneer(iso: string): string {
  return new Date(iso).toLocaleString("nl-BE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Brussels" });
}

/** Het belletje van het spelersdossier: berichten van thuis en ingevulde evaluaties. */
export default async function TrainerMeldingen() {
  const ik = await vereisGebruiker();
  const [lijst, { data: mij }] = await Promise.all([
    meldingenVan(ik.id),
    db().from("jeugd_gebruikers").select("melding_evaluaties").eq("id", ik.id).maybeSingle(),
  ]);
  if (lijst.some((m) => !m.gelezen)) await allesGelezen(ik.id);
  const sleutel = publiekeSleutel();

  return (
    <div className="grid max-w-3xl gap-6">
      <div className="grid gap-1">
        <h1 className="font-display text-3xl font-bold uppercase">Meldingen</h1>
        <p className="text-sm text-inkt-700">Berichten van ouders en spelers, en ingevulde evaluaties van je ploegen.</p>
      </div>

      {sleutel && <PushKnop sleutel={sleutel} />}

      <Kaart
        titel="Laatste meldingen"
        rechts={
          lijst.length > 0 ? (
            <form action={trainerMeldingenWissen}>
              <button className="flex items-center gap-1.5 rounded-full border border-zand-300 px-3 py-1.5 text-sm font-medium text-inkt-700 hover:border-primary-600 hover:text-primary-700">
                <Trash2 className="h-3.5 w-3.5" /> Alles wissen
              </button>
            </form>
          ) : undefined
        }
      >
        {lijst.length === 0 ? (
          <p className="text-sm text-inkt-700">Nog geen meldingen.</p>
        ) : (
          <ul className="grid gap-2">
            {lijst.map((m) => (
              <li key={m.id} className="flex items-stretch gap-2">
                <Link
                  href={m.pad}
                  className={`flex min-w-0 grow items-center gap-3 rounded-xl border px-4 py-3 transition hover:border-primary-600 ${m.gelezen ? "border-zand-200 bg-white" : "border-primary-200 bg-primary-50"}`}
                >
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${m.gelezen ? "bg-zand-100 text-inkt-600" : "bg-primary-600 text-white"}`}>
                    <Bell className="h-4 w-4" />
                  </span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="font-semibold text-inkt-900">
                      {m.titel}
                      {!m.gelezen && <span className="ml-2 text-xs font-bold uppercase text-primary-700">Nieuw</span>}
                    </span>
                    {m.tekst && <span className="text-sm text-inkt-700">{m.tekst}</span>}
                    <span className="text-xs text-inkt-600">{wanneer(m.aangemaakt)}</span>
                  </span>
                </Link>
                <form action={trainerMeldingWissen} className="grid">
                  <input type="hidden" name="id" value={m.id} />
                  <button
                    aria-label={`Melding "${m.titel}" wissen`}
                    className="grid w-11 place-items-center rounded-xl border border-zand-200 bg-white text-inkt-600 hover:border-primary-600 hover:text-primary-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </Kaart>

      {ik.rol === "trainer" && (
        <Kaart titel="Ingevulde evaluaties">
          <p className="text-sm text-inkt-700">
            Wanneer een speler of ouder van je ploeg een evaluatie invult. Berichten van spelers en ouders krijg je altijd meteen.
          </p>
          <EvaluatieKeuze huidig={(mij?.melding_evaluaties as string | undefined) ?? "direct"} keuzes={KEUZES} />
        </Kaart>
      )}

      <Kaart titel="Als app op je gsm">
        <p className="text-sm text-inkt-700">
          Zet het spelersdossier op je beginscherm, dan opent het als de app &quot;KWS Trainer&quot;. Op Android: menu van Chrome, &quot;App
          installeren&quot; of &quot;Toevoegen aan startscherm&quot;. Op een iPhone: in Safari op Delen, dan &quot;Zet op beginscherm&quot;.
        </p>
      </Kaart>
    </div>
  );
}
