import { huidigAccount, mijnSpeler } from "@/lib/mijn-kws/toegang";
import { bestandInhoud, getMutualiteitSecties, isPrive, sectieVan } from "@/lib/mutualiteit";
import { kampenVan } from "@/lib/voetbalkamp/deelname";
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
  const sectie = sectieVan(await getMutualiteitSecties(), bestand);
  if (!sectie) return niets();
  // Een kampattest enkel voor wie ingeschreven was en betaalde.
  if (sectie.kamp && !(await kampenVan([sectie.kamp], m.speler)).has(sectie.kamp)) return niets();
  const basis = await basisUrl();
  let pdf: Uint8Array | null;
  if (kanInvullen(bestand)) pdf = await vulIn(bestand, m.speler, basis);
  else if (isPrive(bestand)) {
    const b = bestandInhoud(bestand);
    pdf = b ? new Uint8Array(b) : null;
  } else if (sectie.kamp) {
    // Een afgeschermd formulier dat toch nog in public/ staat: niet doorverwijzen.
    const r = await fetch(`${basis}${encodeURI(bestand)}`);
    pdf = r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  } else return Response.redirect(`${basis}${encodeURI(bestand)}`, 302);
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
