/** Een agenda-uitnodiging als download, of 404 als er (nog) niets afgesproken is. */
export function icsAntwoord(ics: string | null): Response {
  if (!ics) return new Response("Er is (nog) geen moment afgesproken.", { status: 404 });
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="gesprek.ics"',
      "Cache-Control": "private, no-store",
    },
  });
}
