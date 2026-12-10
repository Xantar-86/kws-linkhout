import { huidigAccount, mijnSpeler } from "@/lib/mijn-kws/toegang";
import { getMutualiteitSecties } from "@/lib/mutualiteit";
import { kanInvullen, vulIn } from "@/lib/mijn-kws/mutualiteit";
import { basisUrl } from "@/lib/jeugd/url";

export const dynamic = "force-dynamic";

/** Een mutualiteitsformulier met de naam van deze speler ingevuld. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bestand = new URL(req.url).searchParams.get("bestand") ?? "";
  const niets = () => new Response("Niet gevonden", { status: 404, headers: { "Cache-Control": "private, no-store" } });

  const ik = await huidigAccount();
  if (!ik?.akkoord) return niets();
  const m = await mijnSpeler(ik, id);
  if (!m) return niets();
  // Enkel formulieren die echt op de site staan.
  const secties = await getMutualiteitSecties();
  if (!secties.some((s) => s.documenten.some((d) => d.bestand === bestand))) return niets();
  const basis = await basisUrl();
  if (!kanInvullen(bestand)) return Response.redirect(`${basis}${encodeURI(bestand)}`, 302);

  const pdf = await vulIn(bestand, m.speler, basis);
  if (!pdf) return niets();
  const naam = `${bestand.split("/").pop()!.replace(/\.pdf$/i, "")} ${m.speler.voornaam} ${m.speler.achternaam}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9-]+/g, "-");
  return new Response(new Blob([pdf as BlobPart], { type: "application/pdf" }), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${naam}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
