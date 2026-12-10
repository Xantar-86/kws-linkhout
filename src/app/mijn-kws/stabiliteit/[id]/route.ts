import { huidigAccount, mijnSpeler } from "@/lib/mijn-kws/toegang";
import { krachtKoppelAdres } from "@/lib/mijn-kws/kracht";

/**
 * Opent de stabiliteitstraining met deze speler al aangemeld. Het bewijs wordt
 * pas hier gemaakt, op het moment van de klik, zodat het nooit in een pagina
 * blijft staan.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const naar = (adres: string) =>
    new Response(null, { status: 303, headers: { Location: adres, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  const a = await huidigAccount();
  if (!a) return naar("/mijn-kws");
  if (!a.akkoord) return naar("/mijn-kws/akkoord");
  const m = await mijnSpeler(a, (await params).id);
  if (!m) return naar("/mijn-kws");
  return naar(krachtKoppelAdres(m) ?? "/stabiliteitstraining");
}
