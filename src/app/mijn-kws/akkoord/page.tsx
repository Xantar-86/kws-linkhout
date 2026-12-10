import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { huidigAccount } from "@/lib/mijn-kws/toegang";
import { AkkoordFormulier } from "../Formulieren";
import { Band } from "../Onderdelen";

export const metadata: Metadata = { title: "Privacy" };

/** Wie aangemeld is maar nog niet akkoord ging met de huidige versie van de privacyverklaring. */
export default async function AkkoordPagina() {
  const ik = await huidigAccount();
  if (!ik) redirect("/mijn-kws");
  if (ik.akkoord) redirect("/mijn-kws");
  return (
    <div className="mx-auto grid max-w-lg gap-6">
      <Band klein>
        <div className="grid gap-1">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-primary-300">Mijn KWS</p>
          <h1 className="font-display text-3xl font-bold uppercase leading-none">Nog één stap</h1>
        </div>
      </Band>
      <section className="grid gap-4 rounded-3xl border border-zand-200 bg-white p-6 shadow-blad">
        <p className="text-sm text-inkt-700">
          De privacyverklaring van Mijn KWS is nieuw of gewijzigd. Lees ze even na en bevestig dat je akkoord gaat.
        </p>
        <AkkoordFormulier />
      </section>
    </div>
  );
}
