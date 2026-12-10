import { alsDownload, bestandInhoud, bestandsnaam, getuigschrift, type Ongeval } from "./ongeval";
import { basisUrl } from "@/lib/jeugd/url";

type Naam = { voornaam: string; achternaam: string };
const niets = () => new Response("Niet gevonden", { status: 404, headers: { "Cache-Control": "private, no-store" } });

/** Het half ingevulde getuigschrift, telkens opnieuw gemaakt uit de melding. */
export async function getuigschriftAntwoord(o: Ongeval | null, s: Naam | null): Promise<Response> {
  if (!o || !s) return niets();
  try {
    const pdf = await getuigschrift(o, s, await basisUrl());
    return alsDownload(pdf, "application/pdf", bestandsnaam(s, o, "Getuigschrift", "pdf"));
  } catch {
    return new Response("Het formulier kon niet gemaakt worden.", { status: 500 });
  }
}

/** Een opgeladen document (n = volgnummer in de lijst). */
export async function bestandAntwoord(o: Ongeval | null, s: Naam | null, n: string): Promise<Response> {
  if (!o || !s || !/^\d{1,2}$/.test(n)) return niets();
  const b = o.bestanden[Number(n)];
  if (!b) return niets();
  const inhoud = await bestandInhoud(b.pad);
  if (!inhoud) return niets();
  const ext = b.pad.split(".").pop() ?? "pdf";
  return alsDownload(inhoud, b.type, bestandsnaam(s, o, `Getuigschrift-ingevuld-${Number(n) + 1}`, ext));
}
