import { huidigAccount } from "@/lib/mijn-kws/toegang";
import { aantalOngelezen } from "@/lib/mijn-kws/push";

export const dynamic = "force-dynamic";

/** Hoeveel nieuwe meldingen: voor het bolletje op het belletje en op het app-icoon. */
export async function GET() {
  const ik = await huidigAccount();
  const aantal = ik?.akkoord ? await aantalOngelezen(ik.id) : 0;
  return Response.json({ aantal }, { headers: { "Cache-Control": "private, no-store" } });
}
