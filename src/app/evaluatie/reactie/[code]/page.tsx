import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { CODE_DAGEN, gesprekVanCode } from "@/lib/jeugd/antwoord";
import { CLUB_ADRES } from "@/lib/jeugd/clubmail";
import { Berichten } from "@/components/jeugd/Berichten";
import { ReactieFormulier } from "./ReactieFormulier";

/**
 * Het gesprek over de vertrouwelijke opmerking, voor de ouders. Ze komen hier
 * via de knop "Reageer" in een antwoord van de club. Geen aanmelden nodig:
 * wie de link heeft, ziet enkel dit ene gesprek.
 */
export const metadata: Metadata = {
  title: "Gesprek met de jeugdcoördinator",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

function datum(d: string): string {
  return new Date(d).toLocaleDateString("nl-BE", { day: "numeric", month: "long", timeZone: "Europe/Brussels" });
}

export default async function Reactie({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const g = await gesprekVanCode(code);
  if (!g) notFound();

  return (
    <div className="min-h-screen bg-zand-50 text-inkt-900">
      <header className="bg-inkt-900 text-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4">
          <Image src="/images/kwslinkhout-logo.png" alt="KWS Linkhout" width={44} height={44} className="h-11 w-11 object-contain" />
          <div className="grid leading-tight">
            <span className="font-display text-xl font-bold uppercase tracking-wide">{g.ronde}</span>
            <span className="text-sm text-white/70">KWS Linkhout jeugd{g.ploeg ? ` · ${g.ploeg}` : ""}</span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-3xl gap-6 px-4 pb-24 pt-6">
        <section className="grid gap-2">
          <h1 className="font-display text-3xl font-bold uppercase leading-tight">Gesprek over {g.voornaam}</h1>
          <p className="text-inkt-700">
            Je opmerking voor de jeugdcoördinator en de antwoorden van de club. De jeugdcoördinatoren zien dit gesprek, de trainer niet.
          </p>
        </section>

        <section className="grid gap-3 rounded-xl border border-zand-200 bg-white p-5">
          <div className="grid gap-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-inkt-600">
              Je schreef bij de evaluatie{g.ingediend ? `, ${datum(g.ingediend)}` : ""}
            </span>
            <p className="whitespace-pre-wrap break-words border-l-4 border-primary-600 pl-3 text-[15px] leading-relaxed text-inkt-900">
              {g.opmerking || "(Je opmerking werd intussen aangepast of weggehaald.)"}
            </p>
          </div>
          <Berichten berichten={g.berichten} voorOuders />
        </section>

        {g.open ? (
          <ReactieFormulier code={code} naam={g.ingevuldDoor ?? ""} />
        ) : (
          <section className="grid gap-2 rounded-xl border border-zand-200 bg-white p-5">
            <h2 className="font-display text-xl font-bold uppercase">Reageren kan hier niet meer</h2>
            <p className="text-inkt-700">
              Deze link is ouder dan {CODE_DAGEN} dagen. Wil je nog iets kwijt, mail dan naar {CLUB_ADRES}.
            </p>
          </section>
        )}

        <p className="text-xs text-inkt-600">
          Deze link is persoonlijk: stuur hem niet door. Het gesprek is enkel zichtbaar voor de jeugdcoördinatoren van KWS Linkhout.
        </p>
      </main>
    </div>
  );
}
