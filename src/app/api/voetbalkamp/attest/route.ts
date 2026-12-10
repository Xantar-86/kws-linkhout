import { NextRequest, NextResponse } from "next/server";
import { KAMP } from "@/lib/voetbalkamp/kamp";
import { haalInschrijving } from "@/lib/voetbalkamp/opslag";
import { magBinnen } from "@/lib/voetbalkamp/toegang";
import { bestandInhoud, getMutualiteitSecties, isPrive } from "@/lib/mutualiteit";
import { kanInvullen, vulIn } from "@/lib/mijn-kws/mutualiteit";
import { basisUrl } from "@/lib/jeugd/url";

/**
 * Het mutualiteitsattest van het huidige kamp voor één inschrijving, voor wie
 * het kampoverzicht beheert. Zo krijgt ook wie geen Mijn KWS heeft (geen lid,
 * of niet in het spelersbestand) zijn attest: de club haalt het hier af en
 * mailt het door.
 *
 * GET geeft de formulieren van dit kamp, POST { kenmerk, bestand } het pdf.
 */

export const dynamic = "force-dynamic";

async function formulieren() {
  const secties = await getMutualiteitSecties();
  return secties.filter((s) => s.kamp === KAMP.id).flatMap((s) => s.documenten.map((d) => ({ naam: d.naam, bestand: d.bestand })));
}

export async function GET(request: NextRequest) {
  if (!magBinnen(request)) return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  return NextResponse.json({ formulieren: await formulieren() });
}

export async function POST(request: NextRequest) {
  if (!magBinnen(request)) return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  let body: { kenmerk?: string; bestand?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Onleesbare aanvraag" }, { status: 400 });
  }
  const bestand = body.bestand ?? "";
  if (!(await formulieren()).some((f) => f.bestand === bestand)) {
    return NextResponse.json({ error: "Dat formulier hoort niet bij dit kamp." }, { status: 404 });
  }
  const i = body.kenmerk ? await haalInschrijving(body.kenmerk) : null;
  if (!i) return NextResponse.json({ error: "Inschrijving niet gevonden." }, { status: 404 });

  const basis = await basisUrl();
  let pdf: Uint8Array | null = null;
  if (kanInvullen(bestand)) pdf = await vulIn(bestand, { voornaam: i.voornaam, achternaam: i.naam }, basis);
  else if (isPrive(bestand)) {
    const b = bestandInhoud(bestand);
    pdf = b ? new Uint8Array(b) : null;
  } else {
    const r = await fetch(`${basis}${encodeURI(bestand)}`);
    pdf = r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  }
  if (!pdf) return NextResponse.json({ error: "Het formulier is niet te vinden." }, { status: 404 });
  return new Response(new Blob([pdf as BlobPart], { type: "application/pdf" }), {
    headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store" },
  });
}
