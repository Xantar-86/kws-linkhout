import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { huidigeGebruiker } from "@/lib/jeugd/toegang";
import { BUCKET, magToestemming, toestemming } from "@/lib/jeugd/toestemming";

/**
 * Een ingevuld formulier of scan openen. Enkel na aanmelden en voor wie de
 * speler mag zien; het bestand gaat nooit langs een publiek adres.
 */
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string; nr: string }> }) {
  const { id, nr } = await params;
  const ik = await huidigeGebruiker();
  if (!ik) return NextResponse.redirect(new URL("/spelers", _req.url));
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Niet gevonden", { status: 404 });
  const t = await toestemming(id);
  if (!t || !(await magToestemming(ik, t))) return new NextResponse("Niet gevonden", { status: 404 });
  const b = t.bestanden[Number(nr)];
  if (!b) return new NextResponse("Niet gevonden", { status: 404 });
  const { data, error } = await db().storage.from(BUCKET).download(b.pad);
  if (error || !data) return new NextResponse("Bestand niet gevonden", { status: 404 });
  const naam = b.naam.replace(/[^\w .()-]/g, "_");
  return new NextResponse(data.stream(), {
    headers: {
      "content-type": b.type || "application/octet-stream",
      "content-disposition": `inline; filename="${naam}"; filename*=UTF-8''${encodeURIComponent(b.naam)}`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
    },
  });
}
