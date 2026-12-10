import type { Metadata } from "next";
import Link from "next/link";
import { adresVanLink } from "@/lib/mijn-kws/toegang";
import { WachtwoordKiezen } from "../Formulieren";
import { Band } from "../Onderdelen";

export const metadata: Metadata = { title: "Wachtwoord kiezen", referrer: "no-referrer" };

export default async function WachtwoordPagina({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code = "" } = await searchParams;
  const email = await adresVanLink(code);

  return (
    <div className="mx-auto grid max-w-lg gap-6">
      <Band klein>
        <div className="grid gap-1">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-primary-300">Mijn KWS</p>
          <h1 className="font-display text-3xl font-bold uppercase leading-none">Kies je wachtwoord</h1>
        </div>
      </Band>
      <section className="grid gap-4 rounded-3xl border border-zand-200 bg-white p-6 shadow-blad">
        {email ? (
          <>
            <p className="text-sm text-inkt-700">
              Je wachtwoord hoort bij <strong className="break-all">{email}</strong>. Daarmee meld je voortaan aan, op de computer en in de
              app.
            </p>
            <WachtwoordKiezen code={code} />
          </>
        ) : (
          <>
            <h2 className="font-display text-xl font-bold uppercase">Deze link werkt niet meer</h2>
            <p className="text-sm text-inkt-700">
              Een link werkt 48 uur en maar één keer. Vraag een nieuwe aan via <strong>Eerste keer?</strong> op de aanmeldpagina.
            </p>
            <Link href="/mijn-kws" className="w-fit rounded-xl bg-primary-700 px-5 py-3 text-sm font-bold text-white">
              Naar de aanmeldpagina
            </Link>
          </>
        )}
      </section>
    </div>
  );
}
