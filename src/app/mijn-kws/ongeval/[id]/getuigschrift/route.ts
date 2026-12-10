import { ongevalVoorAccount } from "@/lib/mijn-kws/ongeval-toegang";
import { getuigschriftAntwoord } from "@/lib/mijn-kws/ongeval-download";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await ongevalVoorAccount((await params).id);
  return getuigschriftAntwoord(g?.o ?? null, g?.s ?? null);
}
