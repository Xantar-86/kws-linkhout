import { huidigAccount, mijnSpeler } from "@/lib/mijn-kws/toegang";
import { meldAan } from "@/lib/stabiliteit/sessie";

/**
 * Opent de stabiliteitstraining met deze speler al aangemeld. Enkel voor een
 * speler die bij het account in Mijn KWS hoort.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const naar = (adres: string) =>
    new Response(null, { status: 303, headers: { Location: adres, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  const a = await huidigAccount();
  if (!a) return naar("/mijn-kws");
  if (!a.akkoord) return naar("/mijn-kws/akkoord");
  const m = await mijnSpeler(a, (await params).id);
  if (!m) return naar("/mijn-kws");
  await meldAan(m.speler.id);
  return naar("/stabiliteitstraining");
}
