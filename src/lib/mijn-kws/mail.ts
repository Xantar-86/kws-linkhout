import { headers } from "next/headers";
import { db } from "@/lib/supabase";
import { CLUB_ADRES, MAILS_PER_DAG } from "@/lib/jeugd/clubmail";
import { linksVandaag, nieuweLink, normaal, spelersVanAdres } from "./toegang";

/**
 * De mail met de link om een wachtwoord te kiezen, via Resend vanaf
 * info@kwslinkhout.be.
 *
 * Het daglimiet geldt voor alle mails van de jeugd samen (evaluaties en
 * /mijn-kws): de teller zit in de database (profiel_mail_reserveer). Zit het
 * limiet vol, dan krijgt de bezoeker te horen dat hij morgen opnieuw moet
 * proberen.
 *
 * Wat de bezoeker te zien krijgt, verraadt niet of een adres bij de club
 * bekend is: bij een onbekend adres verschijnt dezelfde melding als bij een
 * bekend.
 *
 * Lokaal testen zonder mails te versturen: PROFIEL_TOON_LINK=1 toont de link
 * meteen op het scherm. PROFIEL_TEST_LIMIET=1 doet alsof het limiet vol zit.
 * Beide werken enkel buiten productie.
 */

const ROOD = "#b91c1c";
const INKT = "#120c0d";
const ZAND = "#f4f1ec";
const GRIJS = "#6b7280";
const TEKST = "#334155";
/** Zoveel links per adres per 24 uur, tegen misbruik van het daglimiet. */
const PER_ADRES = 3;

const productie = process.env.NODE_ENV === "production";

export type LinkUitkomst =
  | { soort: "verstuurd" }
  | { soort: "limiet" }
  | { soort: "fout"; bericht: string }
  | { soort: "toon"; link: string };

/**
 * Het adres van de site voor in de mail. In productie altijd het vaste adres:
 * nooit de host uit het verzoek, anders kan iemand een mail laten vertrekken
 * met een link naar een andere site.
 */
export async function basis(): Promise<string> {
  if (productie) return (process.env.PROFIEL_BASIS ?? "https://www.kwslinkhout.be").replace(/\/$/, "");
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  return `${host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https"}://${host}`;
}

/** Hoeveel jeugdmails (evaluaties en /mijn-kws samen) er vandaag vertrokken. */
export async function mailsVandaag(): Promise<number> {
  const { data, error } = await db().rpc("profiel_mails_vandaag_samen");
  if (error) throw new Error(`Mails vandaag: ${error.message}`);
  return Number(data ?? 0);
}

async function limietVol(): Promise<boolean> {
  if (!productie && process.env.PROFIEL_TEST_LIMIET === "1") return true;
  return (await mailsVandaag()) >= MAILS_PER_DAG;
}

/**
 * Met beheer (de beheerpagina in het spelersdossier) geldt het limiet per adres
 * niet en hoort de beheerder het meteen als een adres niet in Spond staat. Het
 * daglimiet van de club geldt wel.
 */
export async function vraagLink(emailIn: string, { beheer = false }: { beheer?: boolean } = {}): Promise<LinkUitkomst> {
  const email = normaal(emailIn);
  // Eerst het limiet, voor iedereen: zo zegt de melding niets over het adres.
  if (await limietVol()) return { soort: "limiet" };
  const spelers = await spelersVanAdres(email);
  if (!spelers.length) return beheer ? { soort: "fout", bericht: "Dit adres staat niet bij een actieve speler in Spond." } : { soort: "verstuurd" };
  if (!beheer && (await linksVandaag(email)) >= PER_ADRES) return { soort: "verstuurd" };

  const code = await nieuweLink(email);
  const link = `${await basis()}/mijn-kws/wachtwoord?code=${code}`;
  if (!productie && process.env.PROFIEL_TOON_LINK === "1") return { soort: "toon", link };

  const sleutel = process.env.RESEND_API_KEY;
  if (!sleutel) return { soort: "fout", bericht: "Er kan nu geen mail vertrekken. Probeer het later opnieuw." };
  const { data: id, error } = await db().rpc("profiel_mail_reserveer", { p_email: email, p_max: MAILS_PER_DAG });
  if (error) return { soort: "fout", bericht: "Er ging iets mis. Probeer het later opnieuw." };
  if (!id) return { soort: "limiet" };

  const namen = [...new Set(spelers.map((s) => s.speler.voornaam))];
  const m = maakLinkMail({ link, basis: await basis(), namen, zelf: spelers.some((s) => s.rol === "speler") });
  try {
    const antwoord = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${sleutel}`, "Content-Type": "application/json", "Idempotency-Key": `profiel-${id}` },
      body: JSON.stringify({
        from: process.env.EVALUATIE_MAIL_FROM ?? `KWS Linkhout <${CLUB_ADRES}>`,
        to: [email],
        reply_to: CLUB_ADRES,
        subject: m.onderwerp,
        html: m.html,
        text: m.tekst,
      }),
    });
    const json = (await antwoord.json().catch(() => null)) as { id?: string; message?: string } | null;
    if (!antwoord.ok || !json?.id) throw new Error(json?.message ?? `Resend antwoordde ${antwoord.status}`);
    await db().from("profiel_mails").update({ status: "verstuurd", resend_id: json.id }).eq("id", id);
    return { soort: "verstuurd" };
  } catch (e) {
    await db().from("profiel_mails").update({ status: "fout", fout: e instanceof Error ? e.message : String(e) }).eq("id", id);
    return { soort: "fout", bericht: "De mail kon niet vertrekken. Probeer het later opnieuw." };
  }
}

function ontsnap(tekst: string): string {
  return tekst.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function opsomming(namen: string[]): string {
  return namen.length <= 1 ? (namen[0] ?? "") : `${namen.slice(0, -1).join(", ")} en ${namen.at(-1)}`;
}

export function maakLinkMail({ link, basis, namen, zelf }: { link: string; basis: string; namen: string[]; zelf: boolean }) {
  const onderwerp = "Kies je wachtwoord voor je KWS-profiel";
  const wie = zelf && namen.length === 1 ? "je eigen profiel" : `het profiel van ${opsomming(namen)}`;
  const intro = [
    `Je vroeg een link aan om een wachtwoord te kiezen voor de spelersomgeving van KWS Linkhout. Daar vind je ${wie}: de aanwezigheden, de evaluaties die de trainer met je deelt en alles wat de club voor jou klaarzet.`,
    "Kies je wachtwoord met de knop hieronder. De link werkt 48 uur en maar één keer.",
  ];
  const niet = "Heb je dit niet zelf gevraagd? Dan hoef je niets te doen: zonder de link kan niemand een wachtwoord kiezen.";
  const tekst = ["Dag,", "", ...intro.flatMap((p) => [p, ""]), "Kies je wachtwoord:", link, "", niet, "", "Sportieve groeten,", "De jeugdwerking van KWS Linkhout"].join("\n");
  const p = (s: string) => `<p style="margin:0 0 12px 0;font-size:15px;line-height:1.65;color:${TEKST}">${ontsnap(s)}</p>`;
  const html = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${ZAND}" style="width:100%;border-collapse:collapse;background:${ZAND};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td style="padding:20px 10px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse;background:#ffffff;border-radius:14px;overflow:hidden">
  <tr>
    <td bgcolor="${INKT}" style="background:${INKT};padding:18px 24px">
      <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
        <td style="padding-right:12px;vertical-align:middle"><img src="${basis}/images/kwslinkhout-logo.png" width="44" height="44" alt="KWS Linkhout" style="display:block;width:44px;height:44px"></td>
        <td style="vertical-align:middle">
          <div style="color:#ffffff;font-size:15px;font-weight:700;letter-spacing:0.02em">K.W.S. LINKHOUT</div>
          <div style="color:#c9c2c0;font-size:12px">Mijn KWS</div>
        </td>
      </tr></table>
    </td>
  </tr>
  <tr>
    <td style="padding:26px 24px 8px 24px">
      <h1 style="margin:0 0 18px 0;font-size:22px;line-height:1.3;color:${ROOD}">Kies je wachtwoord</h1>
      ${p("Dag,")}
      ${intro.map(p).join("\n      ")}
      <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:4px 0 6px 0"><tr>
        <td bgcolor="${ROOD}" style="background:${ROOD};border-radius:10px">
          <a href="${ontsnap(link)}" style="display:inline-block;padding:13px 22px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none">Wachtwoord kiezen &rarr;</a>
        </td>
      </tr></table>
      <p style="margin:0 0 16px 0;font-size:12px;color:${GRIJS}">Werkt de knop niet? Open dan deze link:<br><a href="${ontsnap(link)}" style="color:${ROOD};word-break:break-all">${ontsnap(link)}</a></p>
      <p style="margin:18px 0 4px 0;font-size:13px;line-height:1.6;color:${GRIJS}">${ontsnap(niet)}</p>
      <p style="margin:16px 0 18px 0;font-size:15px;line-height:1.6;color:${TEKST}">Sportieve groeten,<br><strong style="color:${INKT}">De jeugdwerking van KWS Linkhout</strong></p>
    </td>
  </tr>
  <tr>
    <td bgcolor="${ZAND}" style="background:${ZAND};padding:14px 24px;font-size:12px;line-height:1.6;color:${GRIJS}">
      K.W.S. Linkhout, Kapelstraat 72, Linkhout &middot; stamnummer 3531<br>
      <a href="https://www.kwslinkhout.be" style="color:${ROOD};text-decoration:none">www.kwslinkhout.be</a>
    </td>
  </tr>
</table>
</td></tr>
</table>`;
  return { onderwerp, html, tekst };
}
