import type { Metadata, Viewport } from "next";
import Image from "next/image";
import Link from "next/link";
import { Bell } from "lucide-react";
import { huidigAccount } from "@/lib/mijn-kws/toegang";
import { aantalOngelezen } from "@/lib/mijn-kws/push";
import { afmelden } from "./acties";
import { AppKoppeling } from "./Installeren";

/**
 * Mijn KWS: de spelersomgeving voor ouders en spelers. Staat niet in de
 * zoekmachines; na aanmelden staan hier gegevens van minderjarigen, dus niets
 * van deze pagina's mag publiek gecached worden.
 *
 * Werkt in de browser en als app op de gsm (een web-app: "Zet op
 * beginscherm"). Het manifest staat enkel hier, net zoals bij de KWS Cup.
 */
export const metadata: Metadata = {
  title: { default: "Mijn KWS", template: "%s | Mijn KWS" },
  robots: { index: false, follow: false },
  manifest: "/app/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Mijn KWS", statusBarStyle: "black-translucent" },
  icons: { apple: "/app/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#120c0d",
  viewportFit: "cover",
};

export const dynamic = "force-dynamic";

export default async function ProfielLayout({ children }: { children: React.ReactNode }) {
  const ik = await huidigAccount();
  const ongelezen = ik?.akkoord ? await aantalOngelezen(ik.id) : 0;
  return (
    <div className="flex min-h-screen flex-col bg-zand-50 text-inkt-900">
      <header className="sticky top-0 z-30 border-b border-white/5 bg-inkt-900/95 pt-[env(safe-area-inset-top)] text-white backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Link href="/mijn-kws" className="flex items-center gap-3">
            <Image src="/images/kwslinkhout-logo.png" alt="" width={40} height={40} className="h-10 w-10 object-contain" priority />
            <span className="grid leading-tight">
              <span className="font-display text-lg font-bold uppercase tracking-wide">Mijn KWS</span>
              <span className="text-xs text-white/55">K.W.S. Linkhout</span>
            </span>
          </Link>
          {ik?.akkoord && (
            <Link
              href="/mijn-kws/meldingen"
              aria-label={ongelezen ? `Meldingen, ${ongelezen} nieuw` : "Meldingen"}
              className="relative ml-auto grid h-9 w-9 place-items-center rounded-full border border-white/20 text-white/85 transition hover:border-white/60 hover:text-white"
            >
              <Bell className="h-4 w-4" />
              {ongelezen > 0 && (
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-primary-600 px-1 text-[11px] font-bold leading-none text-white">
                  {ongelezen > 9 ? "9+" : ongelezen}
                </span>
              )}
            </Link>
          )}
          {ik?.akkoord && (
            <form action={afmelden}>
              <button className="rounded-full border border-white/20 px-4 py-1.5 text-sm text-white/85 transition hover:border-white/60 hover:text-white">
                Afmelden
              </button>
            </form>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl grow px-4 pb-16 pt-5">{children}</main>

      <footer className="border-t border-zand-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-5 text-sm text-inkt-600">
          <span>K.W.S. Linkhout · stamnummer 3531</span>
          <Link href="/mijn-kws/privacy" className="hover:text-primary-700">Privacy</Link>
          <a href="mailto:info@kwslinkhout.be" className="hover:text-primary-700">info@kwslinkhout.be</a>
          <Link href="/" className="ml-auto hover:text-primary-700">kwslinkhout.be</Link>
        </div>
      </footer>
      <AppKoppeling />
    </div>
  );
}
