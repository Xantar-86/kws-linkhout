import { db } from "@/lib/supabase";
import { evaluatieVanToken } from "@/lib/jeugd/evaluatie";
import { afspraakVan, agendaOuders } from "@/lib/jeugd/afspraak";
import { icsAntwoord } from "@/lib/jeugd/afspraak-route";

/** Het afgesproken gesprek als agenda-uitnodiging, via de link van de ouders. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const e = await evaluatieVanToken(token);
  if (!e || e.rol !== "ouders") return new Response("Niet gevonden", { status: 404 });
  const [a, { data: s }, { data: p }] = await Promise.all([
    afspraakVan(e.ronde_id, e.speler_id),
    db().from("jeugd_spelers").select("voornaam").eq("id", e.speler_id).maybeSingle(),
    e.ploeg_id ? db().from("jeugd_ploegen").select("kort").eq("id", e.ploeg_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const ics = a && s ? agendaOuders(a, s.voornaam as string, (p?.kort as string | undefined) ?? "jeugd") : null;
  return icsAntwoord(ics);
}
