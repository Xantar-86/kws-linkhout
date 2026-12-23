import { createHash, randomUUID } from "node:crypto";
import { db } from "@/lib/supabase";
import { CLUB_ADRES, MAILS_PER_DAG, maakVerslagMail } from "./clubmail";
import { evaluatieVanSpeler, ronde as leesRonde } from "./evaluatie";
import { speler as leesSpeler } from "./gegevens";
import { isDemo } from "./demo";
import { isApart, ouderAdressen } from "./apart";
import { MELDINGEN, meldOverSpeler } from "@/lib/mijn-kws/push";

/**
 * De mail "het verslag staat klaar", vanaf info@kwslinkhout.be.
 *
 * Ze vertrekt één keer per speler en per ronde, zodra:
 * - de trainer zijn evaluatie ingediend en het verslag vrijgegeven heeft;
 * - de speler zijn evaluatie doorgestuurd heeft.
 * Of de ouders hun vragen al invulden, speelt geen rol. Wat als laatste
 * gebeurt, maakt niet uit: elke stap roept deze functie op.
 *
 * De mail gaat naar de ouders: wie van hen de link van de speler kreeg (ook
 * via een herinnering), anders de ouders die een mail over deze speler kregen,
 * anders de eerste ouder met een adres. Vullen de ouders apart in (gescheiden
 * ouders), dan krijgen ze elk een mail. Enkel zonder ouderadres gaat hij naar
 * de speler zelf. Sinds december 2026: veel spelers lazen hun mail niet.
 *
 * Dubbel versturen kan niet: de rij in jeugd_mails krijgt een vaste id per
 * trainersevaluatie, dus een tweede poging botst op de sleutel. Mislukt de
 * mail, dan verdwijnt de rij weer, zodat een volgende stap het opnieuw kan.
 *
 * Testen: met EVALUATIE_MAIL_TEST=<adres> gaat de mail naar dat adres, met de
 * echte ontvanger in het onderwerp. Een testmail telt niet als verstuurd.
 */

/**
 * Na elke stap die het verslag dichterbij brengt (vrijgeven, of een speler of
 * ouder die indient): de melding in Mijn KWS zodra het verslag zichtbaar is
 * (trainer vrijgegeven en speler ingevuld), en tegelijk de mail. Beide gaan
 * maar één keer.
 */
export async function naVerslagStap(rondeId: string, spelerId: string, basis: string): Promise<void> {
  try {
    const [trainer, eigen] = await Promise.all([
      evaluatieVanSpeler(rondeId, spelerId, "trainer"),
      evaluatieVanSpeler(rondeId, spelerId, "speler"),
    ]);
    if (!trainer?.ingediend || !trainer.vrijgegeven || !eigen?.ingediend) return;
    // De sleutel per trainersevaluatie zorgt dat de melding maar één keer komt.
    await meldOverSpeler(spelerId, `verslag:${trainer.id}`, MELDINGEN.verslag(spelerId));
    await verslagMailAlsKlaar(rondeId, spelerId, basis);
  } catch (e) {
    console.error("Na verslagstap:", e instanceof Error ? e.message : e);
  }
}

const GELDIG = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOS = /^(ouder|mama|papa|moeder|vader|mams|paps)$/i;

function adres(e: string | null | undefined): string | null {
  const a = e?.trim().toLowerCase();
  return a && GELDIG.test(a) ? a : null;
}

/** Vaste uuid per trainersevaluatie, zodat de database een tweede mail weigert. */
function vasteId(evaluatieId: string): string {
  const h = createHash("sha256").update(`verslag:${evaluatieId}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export type VerslagMailUitkomst =
  | { verstuurd: true; naar: string[]; test: string | null }
  | { verstuurd: false; reden: string };

/**
 * basis: de site-URL voor de link (localhost of www), vooraf bepaald in de actie.
 * proef: enkel voor een lokale test in testmodus, om een niet vrijgegeven
 * verslag als vrijgegeven te behandelen (er verandert niets in de database).
 */
export async function verslagMailAlsKlaar(
  rondeId: string,
  spelerId: string,
  basis: string,
  proef?: { alsVrijgegeven: boolean },
): Promise<VerslagMailUitkomst> {
  try {
    const test = Boolean(process.env.EVALUATIE_MAIL_TEST?.trim());
    return await probeer(rondeId, spelerId, basis.replace(/\/$/, ""), test && Boolean(proef?.alsVrijgegeven));
  } catch (e) {
    const reden = e instanceof Error ? e.message : String(e);
    console.error("Verslagmail mislukt:", reden);
    return { verstuurd: false, reden };
  }
}

async function probeer(rondeId: string, spelerId: string, basis: string, alsVrijgegeven: boolean): Promise<VerslagMailUitkomst> {
  if (isDemo(spelerId)) return { verstuurd: false, reden: "demospeler" };
  const sleutel = process.env.RESEND_API_KEY;
  if (!sleutel) return { verstuurd: false, reden: "geen RESEND_API_KEY" };

  const [trainer, eigen] = await Promise.all([evaluatieVanSpeler(rondeId, spelerId, "trainer"), evaluatieVanSpeler(rondeId, spelerId, "speler")]);
  if (!trainer?.ingediend || (!trainer.vrijgegeven && !alsVrijgegeven)) return { verstuurd: false, reden: "verslag nog niet vrijgegeven" };
  if (!eigen?.ingediend || !eigen.token) return { verstuurd: false, reden: "speler heeft nog niet ingevuld" };

  const [r, s, { data: ploeg }, { data: mails }] = await Promise.all([
    leesRonde(rondeId),
    leesSpeler(spelerId),
    trainer.ploeg_id ? db().from("jeugd_ploegen").select("kort").eq("id", trainer.ploeg_id).maybeSingle() : Promise.resolve({ data: null }),
    db()
      .from("jeugd_mails")
      .select("id, adres, links, status, aangemaakt")
      .eq("ronde_id", rondeId)
      .eq("speler_id", spelerId)
      .order("aangemaakt")
      .range(0, 99),
  ]);
  if (!r || !s) return { verstuurd: false, reden: "ronde of speler niet gevonden" };
  const rijen = (mails ?? []) as { id: string; adres: string; links: string[] | null; status: string }[];

  // Naar wie: de ouders (zie hierboven). Enkel zonder ouderadres de speler zelf.
  const echt = rijen.filter((m) => m.status === "verstuurd" && !m.adres.startsWith("test:") && !m.links?.includes("verslag"));
  const adressen = (f: (m: (typeof rijen)[number]) => boolean) => [
    ...new Set(echt.filter(f).map((m) => adres(m.adres)).filter((a): a is string => Boolean(a))),
  ];
  const ouders = ouderAdressen(s).map((o) => o.adres);
  const kregenLink = adressen((m) => Boolean(m.links?.includes("speler"))).filter((a) => ouders.includes(a));
  const kregenMail = adressen(() => true).filter((a) => ouders.includes(a));
  const eigenAdres = adres(s.email);
  const lijst = kregenLink.length
    ? kregenLink
    : isApart(s)
      ? ouders
      : kregenMail.length
        ? kregenMail.slice(0, 1)
        : ouders.length
          ? ouders.slice(0, 1)
          : eigenAdres
            ? [eigenAdres]
            : [];
  if (!lijst.length) return { verstuurd: false, reden: "geen mailadres" };

  const ploegKort = (ploeg?.kort as string | undefined) ?? "jeugd";
  const test = process.env.EVALUATIE_MAIL_TEST?.trim() || null;
  const verstuurd: string[] = [];
  for (const [i, naar] of lijst.entries()) {
    // De eerste ontvanger houdt de oude vaste id (zo telt een mail van voor deze regel nog mee).
    const id = vasteId(i === 0 ? trainer.id : `${trainer.id}:${naar}`);
    if (rijen.some((m) => m.id === id)) continue;
    const naarSpeler = naar === eigenAdres;
    const ouder = s.ouders.find((o) => adres(o.email) === naar);
    const voornaamOuder = (ouder?.naam ?? "").trim().split(/\s+/)[0] ?? "";
    const m = maakVerslagMail({
      voornaam: s.voornaam,
      aan: naarSpeler ? s.voornaam : LOS.test(voornaamOuder) ? "" : voornaamOuder,
      naarSpeler,
      link: `${basis}/evaluatie/${eigen.token}`,
      ploeg: ploegKort,
      ronde: r.naam,
      basis,
    });
    const rij = {
      // Een testmail krijgt een losse id: die mag de echte mail later niet tegenhouden.
      id: test ? randomUUID() : id,
      ronde_id: rondeId,
      speler_id: spelerId,
      ploeg_id: trainer.ploeg_id,
      adres: test ? `test:${naar}` : naar,
      links: ["verslag", `evaluatie:${trainer.id}`],
      door: "automatisch",
    };
    const { data: res, error } = await db().rpc("jeugd_mail_reserveer", { p_rijen: [rij], p_max: MAILS_PER_DAG });
    if (error) {
      // 23505: de vaste id bestaat al, er vertrok intussen al een mail.
      if (error.code === "23505") continue;
      throw new Error(`Reserveren: ${error.message}`);
    }
    const r0 = (Array.isArray(res) ? res[0] : res) as { ok: boolean } | null;
    if (!r0?.ok) throw new Error(`daglimiet van ${MAILS_PER_DAG} mails bereikt`);

    try {
      const antwoord = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${sleutel}`, "Content-Type": "application/json", "Idempotency-Key": `verslag-${rij.id}` },
        body: JSON.stringify({
          from: process.env.EVALUATIE_MAIL_FROM ?? `KWS Linkhout <${CLUB_ADRES}>`,
          to: [test ?? naar],
          reply_to: CLUB_ADRES,
          subject: test ? `[TEST voor ${naar}] ${m.onderwerp}` : m.onderwerp,
          html: m.html,
          text: m.tekst,
        }),
      });
      const json = (await antwoord.json().catch(() => null)) as { id?: string; message?: string } | null;
      if (!antwoord.ok || !json?.id) throw new Error(json?.message ?? `Resend antwoordde ${antwoord.status}`);
      await db().from("jeugd_mails").update({ status: "verstuurd", resend_id: json.id }).eq("id", rij.id);
      verstuurd.push(naar);
    } catch (e) {
      // Weg met de rij, zodat een volgende stap het opnieuw kan proberen.
      await db().from("jeugd_mails").delete().eq("id", rij.id);
      throw e;
    }
  }
  return verstuurd.length ? { verstuurd: true, naar: verstuurd, test } : { verstuurd: false, reden: "al verstuurd" };
}
