import { KAMPEN_OOK_PUBLIEK, bestandInhoud, getMutualiteitSecties, isPrive, sectieVan } from "@/lib/mutualiteit";

export const dynamic = "force-dynamic";

/**
 * Een formulier van de publieke mutualiteitspagina dat via het CMS werd
 * opgeladen (prive/mutualiteit). Enkel wat op de pagina staat; een kampattest
 * enkel zolang KAMPEN_OOK_PUBLIEK aan staat, anders gaat dat via Mijn KWS.
 */
export async function GET(req: Request) {
  const bestand = new URL(req.url).searchParams.get("bestand") ?? "";
  const niets = () => new Response("Niet gevonden", { status: 404 });
  if (!isPrive(bestand)) return niets();
  const sectie = sectieVan(await getMutualiteitSecties(), bestand);
  if (!sectie || (sectie.kamp && !KAMPEN_OOK_PUBLIEK)) return niets();
  const inhoud = bestandInhoud(bestand);
  if (!inhoud) return niets();
  const naam = bestand.split("/").pop()!.replace(/[^\w .&-]+/g, "");
  return new Response(new Blob([new Uint8Array(inhoud) as BlobPart], { type: "application/pdf" }), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${naam}"`,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
