import type { Metadata } from "next";
import Image from "next/image";
import { huidigeBeheerder } from "@/lib/jeugd/toegang";
import { afmeldenBeheer } from "./acties";

/**
 * "Alles online": een eigen pagina voor de beheerder, los van het
 * spelersdossier. Niet in het menu, niet in de zoekmachines, niet gecached.
 */
export const metadata: Metadata = {
  title: "Alles online",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AllesOnlineLayout({ children }: { children: React.ReactNode }) {
  const ik = await huidigeBeheerder();
  return (
    <div className="min-h-screen bg-zand-50 text-inkt-900">
      <header className="bg-inkt-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <span className="flex items-center gap-3">
            <Image src="/images/kwslinkhout-logo.png" alt="" width={36} height={36} className="h-9 w-9 object-contain" />
            <span className="grid leading-tight">
              <span className="font-display text-lg font-bold uppercase tracking-wide">Alles online</span>
              <span className="text-xs text-white/60">KWS Linkhout beheer</span>
            </span>
          </span>
          {ik && (
            <nav className="ml-auto flex flex-wrap items-center gap-4 text-sm">
              <span className="text-white/50">{ik.naam}</span>
              <form action={afmeldenBeheer}>
                <button className="rounded-md border border-white/25 px-3 py-1.5 text-white/90 hover:border-white/60">Afmelden</button>
              </form>
            </nav>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-6">{children}</main>
    </div>
  );
}
