import { NextRequest, NextResponse } from "next/server";
import { meldDagSamenvatting } from "@/lib/jeugd/meldingen";

/**
 * Elke avond: trainers die "één samenvatting per dag" kozen, krijgen één
 * melding op de gsm met het aantal evaluaties dat hun spelers en ouders die
 * dag invulden. Aangeroepen door de Vercel-cron, met CRON_SECRET als Bearer-token.
 */

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const geheim = process.env.CRON_SECRET;
  if (!geheim || request.headers.get("authorization") !== `Bearer ${geheim}`) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }
  return NextResponse.json(await meldDagSamenvatting());
}
