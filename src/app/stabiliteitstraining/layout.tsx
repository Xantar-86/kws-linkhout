import type { Metadata, Viewport } from "next";

/**
 * De stabiliteitstraining voor de jeugdspelers. Staat niet in het menu en niet
 * in de zoekmachines; werkt vooral op de gsm, ook als app op het beginscherm.
 */
export const metadata: Metadata = {
  title: "Stabiliteitstraining",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "KWS Training", statusBarStyle: "black-translucent" },
  icons: { apple: "/app/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#0a0607", viewportFit: "cover" };

export const dynamic = "force-dynamic";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-inkt-950 text-white antialiased [color-scheme:dark]">{children}</div>;
}
