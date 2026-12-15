import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CODE_DAGEN, gesprekVanCode } from "@/lib/jeugd/trainerbericht";
import { CLUB_ADRES } from "@/lib/jeugd/clubmail";
import { TrainerGesprek } from "@/components/jeugd/TrainerGesprek";
import { AntwoordFormulier } from "./AntwoordFormulier";

/**
 * Het gesprek met de trainer, voor wie de knop "Antwoorden" in de mail
 * gebruikt. Geen aanmelden nodig: de code is persoonlijk en geeft enkel dit
 * ene gesprek. Een speler ziet enkel wat naar hem ging en wat hij zelf schreef.
 */
export const metadata: Metadata = {
  title: "Bericht van de trainer",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

export default async function Bericht({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const g = await gesprekVanCode(code);
  if (!g) notFound();
  const laatsteTrainer = [...g.berichten].reverse().find((b) => b.van === "trainer");
  const trainer = laatsteTrainer?.door?.trim().split(/\s+/)[0] || "de trainer";
  const speler = g.rol === "speler";

  return (
    <div className="min-h-screen bg-zand-50 text-inkt-900">
      <header className="bg-inkt-900 text-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4">
          <Image src="/images/kwslinkhout-logo.png" alt="KWS Linkhout" width={44} height={44} className="h-11 w-11 object-contain" />
          <div className="grid leading-tight">
            <span className="font-display text-xl font-bold uppercase tracking-wide">Bericht van de trainer</span>
            <span className="text-sm text-white/70">KWS Linkhout jeugd{g.ploeg ? ` · ${g.ploeg}` : ""}</span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-3xl gap-6 px-4 pb-24 pt-6">
        <section className="grid gap-2">
          <h1 className="font-display text-3xl font-bold uppercase leading-tight">{speler ? "Gesprek met je trainer" : `Gesprek over ${g.voornaam}`}</h1>
          <p className="text-inkt-700">
            {speler
              ? "De berichten tussen jou en de trainers. Je ouders kunnen dit gesprek ook lezen."
              : `De berichten tussen de trainers en jullie over ${g.voornaam}. De jeugdcoördinator leest mee.`}
          </p>
        </section>

        <section className="grid gap-3 rounded-xl border border-zand-200 bg-white p-5">
          <TrainerGesprek berichten={g.berichten} kant={speler ? "speler" : "ouders"} voornaam={g.voornaam} />
        </section>

        {g.open ? (
          <AntwoordFormulier code={code} naam={g.naam ?? ""} trainer={trainer} />
        ) : (
          <section className="grid gap-2 rounded-xl border border-zand-200 bg-white p-5">
            <h2 className="font-display text-xl font-bold uppercase">Antwoorden kan hier niet meer</h2>
            <p className="text-inkt-700">
              Deze link is ouder dan {CODE_DAGEN} dagen. Antwoord via{" "}
              <Link href="/mijn-kws" className="font-medium text-primary-700 underline">
                Mijn KWS
              </Link>{" "}
              of mail naar {CLUB_ADRES}.
            </p>
          </section>
        )}

        <p className="text-xs text-inkt-600">
          Heb je Mijn KWS? Daar vind je dit gesprek ook, en krijg je een melding bij een nieuw bericht.{" "}
          <Link href="/mijn-kws" className="font-medium text-primary-700 underline">
            Naar Mijn KWS
          </Link>
          . Deze link is persoonlijk: stuur hem niet door.
        </p>
      </main>
    </div>
  );
}
