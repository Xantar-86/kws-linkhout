import { db } from "@/lib/supabase";
import { huidigeGebruiker, magPloeg } from "@/lib/jeugd/toegang";
import { afspraakMetId, agendaTrainer } from "@/lib/jeugd/afspraak";
import { icsAntwoord } from "@/lib/jeugd/afspraak-route";

/** Het afgesproken gesprek als agenda-uitnodiging, voor de trainer en de coördinator. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ik = await huidigeGebruiker();
  if (!ik) return new Response("Meld je aan.", { status: 401 });
  const a = await afspraakMetId(id);
  if (!a?.ploeg_id || !magPloeg(ik, a.ploeg_id)) return new Response("Niet gevonden", { status: 404 });
  const [{ data: s }, { data: p }] = await Promise.all([
    db().from("jeugd_spelers").select("voornaam, achternaam").eq("id", a.speler_id).maybeSingle(),
    db().from("jeugd_ploegen").select("kort").eq("id", a.ploeg_id).maybeSingle(),
  ]);
  const ics = s ? agendaTrainer(a, `${s.voornaam} ${s.achternaam}`, (p?.kort as string | undefined) ?? "jeugd") : null;
  return icsAntwoord(ics);
}
