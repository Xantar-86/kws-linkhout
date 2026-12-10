import { db } from "@/lib/supabase";
import { teams, type Team } from "@/lib/teams";
import { rbfaTeamId } from "@/lib/rbfa";
import type { MijnSpeler } from "./toegang";
import type { Kandidaat, SpondWedstrijd, WedstrijdBron } from "./wedstrijd-keuze";

/**
 * Wat de pagina nodig heeft om de wedstrijden van een speler te tonen.
 *
 * De bond laat enkel echte browsers toe, dus kalender en klassement haalt de
 * pagina zelf op (zie WedstrijdenBlok). De server zegt enkel welke ploegen van
 * de bond in aanmerking komen, en bij twijfel tussen A en B welke wedstrijden
 * de speler in Spond speelde, zodat de pagina de juiste ploeg kan kiezen.
 */

/** De U uit een korte Spond-naam: "U08" is 8, "U16-U17" is 17. */
function uUitSpond(kort: string): number | null {
  const getallen = [...kort.matchAll(/U0?(\d+)/gi)].map((m) => Number(m[1]));
  return getallen.length ? Math.max(...getallen) : null;
}

function uUitTeam(t: Team): number | null {
  const m = t.name.match(/^U(\d+)\b/i);
  return m ? Number(m[1]) : null;
}

/** U16-U17 in Spond is de U17 B bij de bond, U17 de U17 A. */
function kandidaten(kort: string): Kandidaat[] {
  const u = uUitSpond(kort);
  if (u === null) return [];
  let lijst = teams.filter((t) => t.category === "jeugd" && uUitTeam(t) === u && rbfaTeamId([t.calendarIframe, t.standingsIframe]));
  if (u === 17 && lijst.length > 1) {
    const b = /-/.test(kort);
    lijst = lijst.filter((t) => (b ? / B$/i : / A$/i).test(t.name.trim()));
  }
  return lijst.map((t) => ({ naam: t.name, slug: t.slug, teamId: rbfaTeamId([t.calendarIframe, t.standingsIframe])! }));
}

async function spondWedstrijden(spelerId: string): Promise<SpondWedstrijd[]> {
  const { data } = await db()
    .from("jeugd_activiteiten")
    .select("start, tegenstander, jeugd_aanwezigheden!inner(speler_id)")
    .eq("jeugd_aanwezigheden.speler_id", spelerId)
    .eq("soort", "wedstrijd")
    .eq("geannuleerd", false)
    .gte("start", new Date(Date.now() - 120 * 864e5).toISOString())
    .lt("start", new Date().toISOString())
    .limit(40);
  return ((data ?? []) as { start: string; tegenstander: string | null }[]).map((r) => ({ start: r.start, tegenstander: r.tegenstander }));
}

export async function wedstrijdBron(m: MijnSpeler): Promise<WedstrijdBron> {
  const ploegen = m.ploegen.map((p) => kandidaten(p.kort)).filter((l) => l.length > 0);
  const twijfel = ploegen.some((l) => l.length > 1);
  return { ploegen, spond: twijfel ? await spondWedstrijden(m.speler.id) : [] };
}
