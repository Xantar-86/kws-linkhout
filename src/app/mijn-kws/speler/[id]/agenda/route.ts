import { huidigAccount, mijnSpeler } from "@/lib/mijn-kws/toegang";
import { agendaOuders, laatsteAfspraak } from "@/lib/jeugd/afspraak";
import { icsAntwoord } from "@/lib/jeugd/afspraak-route";

/** Het afgesproken gesprek als agenda-uitnodiging, in Mijn KWS. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const account = await huidigAccount();
  if (!account) return new Response("Meld je aan in Mijn KWS.", { status: 401 });
  const m = await mijnSpeler(account, id);
  if (!m) return new Response("Niet gevonden", { status: 404 });
  const a = await laatsteAfspraak(id);
  const ploeg = m.ploegen.find((p) => p.id === a?.ploeg_id)?.kort ?? m.ploegen[0]?.kort ?? "jeugd";
  return icsAntwoord(a ? agendaOuders(a, m.speler.voornaam, ploeg) : null);
}
