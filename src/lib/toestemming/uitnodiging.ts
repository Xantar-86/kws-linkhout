/**
 * De opgemaakte mail met de persoonlijke link naar het toestemmingsformulier,
 * in dezelfde clubopmaak als de evaluatiemails. Wordt verstuurd uit de eigen
 * mailbox (bv. info@ in Outlook): de knop zet de mail op het klembord en opent
 * een lege mail met ontvanger en onderwerp. Werkt in de browser en op de server.
 */

const ROOD = "#b91c1c";
const INKT = "#120c0d";
const ZAND = "#f4f1ec";
const GRIJS = "#6b7280";
const TEKST = "#334155";

function ontsnap(tekst: string): string {
  return tekst.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** "Kelly Verbeeck" wordt "Kelly"; "ouder" of "mama" geeft een groet zonder naam. */
export function aanspreeknaam(naam: string): string {
  const v = naam.trim().split(/\s+/)[0] ?? "";
  return /^(ouder|ouders|mama|papa|moeder|vader|mams|paps)$/i.test(v) ? "" : v;
}

export function maakToestemmingMail({
  voornaam,
  aan,
  link,
  basis,
}: {
  /** Voornaam van de speler. */
  voornaam: string;
  /** Voornaam van de ouder, of leeg. */
  aan: string;
  link: string;
  basis: string;
}): { onderwerp: string; html: string; tekst: string } {
  const onderwerp = `Toestemming foto's en filmpjes voor ${voornaam}`;
  const groet = aan ? `Dag ${aan},` : "Dag,";
  const papier = `${basis}/Docs/gdpr/Toestemming_Beeldmateriaal_Jeugd_KWS_Linkhout.pdf`;
  const intro = [
    "K.W.S. Linkhout maakt tijdens trainingen, wedstrijden, tornooien en clubactiviteiten regelmatig foto's en filmpjes. Omdat het om beelden van minderjarigen gaat, vragen we daarvoor uitdrukkelijk je toestemming.",
    `Je beslist zelf, per kanaal, waarvoor je toestemming geeft: bijvoorbeeld de website, Facebook en Instagram of een ploegfoto in de kantine. Je keuze heeft geen enkele invloed op het lidmaatschap, de selectie of de speelkansen van ${voornaam}.`,
  ];
  const stappen = [
    "Open het formulier met de knop hierboven.",
    "Kies per kanaal Ja of Nee.",
    "Onderteken onderaan en verstuur. Het duurt maar een paar minuten.",
  ];
  const intrekken = "Later iets wijzigen of je toestemming intrekken? Dat kan altijd via info@kwslinkhout.be.";

  const tekst = [
    groet,
    "",
    ...intro.flatMap((p) => [p, ""]),
    `Het formulier voor ${voornaam}:`,
    link,
    "",
    "Zo werkt het:",
    ...stappen.map((s, i) => `${i + 1}. ${s}`),
    "",
    `Liever op papier? Download het blad, vul het in en bezorg het aan de trainer of de afgevaardigde: ${papier}`,
    "",
    intrekken,
    "",
    "Sportieve groeten,",
    "De jeugdwerking van KWS Linkhout",
  ].join("\n");

  const p = (s: string) => `<p style="margin:0 0 12px 0;font-size:15px;line-height:1.65;color:${TEKST}">${ontsnap(s)}</p>`;

  const html = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${ZAND}" style="width:100%;border-collapse:collapse;background:${ZAND};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td style="padding:20px 10px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse;background:#ffffff;border-radius:14px;overflow:hidden">
  <tr>
    <td bgcolor="${INKT}" style="background:${INKT};padding:18px 24px">
      <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
        <td style="padding-right:12px;vertical-align:middle">
          <img src="${basis}/images/kwslinkhout-logo.png" width="44" height="44" alt="KWS Linkhout" style="display:block;width:44px;height:44px">
        </td>
        <td style="vertical-align:middle">
          <div style="color:#ffffff;font-size:15px;font-weight:700;letter-spacing:0.02em">K.W.S. LINKHOUT</div>
          <div style="color:#c9c2c0;font-size:12px">Toestemming beeldmateriaal</div>
        </td>
      </tr></table>
    </td>
  </tr>
  <tr>
    <td style="padding:26px 24px 8px 24px">
      <h1 style="margin:0 0 18px 0;font-size:22px;line-height:1.3;color:${ROOD}">Foto's en filmpjes van ${ontsnap(voornaam)}</h1>
      ${p(groet)}
      ${intro.map(p).join("\n      ")}
      <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:4px 0 6px 0"><tr>
        <td bgcolor="${ROOD}" style="background:${ROOD};border-radius:10px">
          <a href="${ontsnap(link)}" style="display:inline-block;padding:13px 22px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none">Formulier invullen &rarr;</a>
        </td>
      </tr></table>
      <p style="margin:0 0 16px 0;font-size:12px;color:${GRIJS}">Werkt de knop niet? Open dan deze link:<br><a href="${ontsnap(link)}" style="color:${ROOD};word-break:break-all">${ontsnap(link)}</a></p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${ZAND}" style="width:100%;border-collapse:collapse;background:${ZAND};border-radius:12px;margin-top:4px">
        <tr><td style="padding:14px 16px">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:${GRIJS};margin-bottom:8px">Zo werkt het</div>
          <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
            ${stappen
              .map(
                (s, i) => `<tr>
              <td style="vertical-align:top;padding:3px 10px 3px 0"><div style="width:22px;height:22px;line-height:22px;text-align:center;border-radius:11px;background:${ROOD};color:#ffffff;font-size:12px;font-weight:700">${i + 1}</div></td>
              <td style="vertical-align:top;padding:4px 0;font-size:14px;line-height:1.55;color:${TEKST}">${ontsnap(s)}</td>
            </tr>`,
              )
              .join("")}
          </table>
        </td></tr>
      </table>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border-left:4px solid ${ROOD};margin:18px 0 0 0">
        <tr><td style="padding:2px 0 2px 14px">
          <div style="font-size:14px;font-weight:700;color:${INKT};margin-bottom:4px">Liever op papier?</div>
          <div style="font-size:14px;line-height:1.6;color:${TEKST}"><a href="${ontsnap(papier)}" style="color:${ROOD}">Download het blad</a>, vul het in en bezorg het aan de trainer of de afgevaardigde.</div>
        </td></tr>
      </table>

      <p style="margin:18px 0 4px 0;font-size:13px;line-height:1.6;color:${GRIJS}">Later iets wijzigen of je toestemming intrekken? Dat kan altijd via <a href="mailto:info@kwslinkhout.be" style="color:${ROOD}">info@kwslinkhout.be</a>.</p>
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
