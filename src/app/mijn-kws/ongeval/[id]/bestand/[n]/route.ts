import { ongevalVoorAccount } from "@/lib/mijn-kws/ongeval-toegang";
import { bestandAntwoord } from "@/lib/mijn-kws/ongeval-download";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
  const { id, n } = await params;
  const g = await ongevalVoorAccount(id);
  return bestandAntwoord(g?.o ?? null, g?.s ?? null, n);
}
