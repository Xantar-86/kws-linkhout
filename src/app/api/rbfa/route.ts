import { NextResponse } from "next/server";
import { meldRbfaFout, meldRbfaHersteld, rbfaAdressen, rbfaStoring } from "@/lib/rbfa-wachter";

/**
 * De adressen van de API van de voetbalbond, voor de browsers die er zelf om
 * vragen, en het meldpunt van de wachter (zie lib/rbfa-wachter.ts).
 */

export const dynamic = "force-dynamic";

export async function GET() {
  const [adressen, storing] = await Promise.all([rbfaAdressen(), rbfaStoring()]);
  return NextResponse.json({ adressen, storing }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=300" } });
}

export async function POST(req: Request) {
  let body: { soort?: unknown; pagina?: unknown; adres?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const pagina = typeof body.pagina === "string" ? body.pagina.replace(/[^\w\-/?=&.]/g, "").slice(0, 80) : "?";
  try {
    if (body.soort === "fout") await meldRbfaFout(pagina || "?");
    else if (body.soort === "hersteld" && typeof body.adres === "string") await meldRbfaHersteld(body.adres);
    else return NextResponse.json({ ok: false }, { status: 400 });
  } catch (e) {
    console.error("[rbfa-wachter]", e);
  }
  return NextResponse.json({ ok: true });
}
