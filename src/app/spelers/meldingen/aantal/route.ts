import { huidigeGebruiker } from "@/lib/jeugd/toegang";
import { aantalOngelezen } from "@/lib/jeugd/meldingen";

export const dynamic = "force-dynamic";

/** Hoeveel nieuwe meldingen: voor het bolletje op het belletje en op het app-icoon. */
export async function GET() {
  const ik = await huidigeGebruiker();
  const aantal = ik ? await aantalOngelezen(ik.id) : 0;
  return Response.json({ aantal }, { headers: { "Cache-Control": "private, no-store" } });
}
