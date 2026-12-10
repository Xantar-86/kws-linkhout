import { db } from "@/lib/supabase";
import { CLUB_ADRES, MAILS_PER_DAG } from "@/lib/jeugd/clubmail";

const ontsnap = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Mail aan de club, eventueel met bijlagen; telt mee voor het daglimiet. Faalt met een melding, nooit stil. */
export async function clubMail(o: {
  onderwerp: string;
  regels: [string, string][];
  uitleg: string;
  naar: string[];
  /** Voorvoegsel van de idempotentiesleutel bij Resend. */
  sleutel: string;
  bijlagen?: { naam: string; inhoud: Uint8Array }[];
  antwoordAan?: string | null;
  voetnoot?: string | null;
  nietVerstuurd?: string;
}): Promise<{ ok: boolean; fout?: string }> {
  const sleutel = process.env.RESEND_API_KEY;
  if (!sleutel) return { ok: false, fout: "Er kan nu geen mail vertrekken." };
  const test = process.env.EVALUATIE_MAIL_TEST?.trim() || null;
  const naar = o.naar;
  const ids: string[] = [];
  for (const adres of naar) {
    const { data: id, error } = await db().rpc("profiel_mail_reserveer", { p_email: test ? `test:${adres}` : adres, p_max: MAILS_PER_DAG });
    if (error || !id) {
      if (ids.length) await db().from("profiel_mails").delete().in("id", ids);
      return { ok: false, fout: o.nietVerstuurd ?? `De club kan vandaag geen mails meer versturen. Je gegevens zijn wel bewaard.` };
    }
    ids.push(id as string);
  }
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1f2937;max-width:620px">
<h2 style="color:#b91c1c;margin:0 0 6px 0">${ontsnap(o.onderwerp)}</h2>
<p style="margin:0 0 14px 0;color:#4b5563">${ontsnap(o.uitleg)}</p>
<table cellpadding="6" style="border-collapse:collapse">${o.regels
    .map(([k, v]) => `<tr><td style="vertical-align:top;color:#6b7280;white-space:nowrap">${ontsnap(k)}</td><td style="white-space:pre-wrap">${ontsnap(v)}</td></tr>`)
    .join("")}</table>
${o.voetnoot ? `<p style="margin:16px 0 0 0;font-size:13px;color:#6b7280">${ontsnap(o.voetnoot)}</p>` : ""}</div>`;
  const tekst = `${o.onderwerp}\n\n${o.uitleg}\n\n${o.regels.map(([k, v]) => `${k}: ${v}`).join("\n")}`;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${sleutel}`, "Content-Type": "application/json", "Idempotency-Key": `${o.sleutel}-${ids[0]}` },
      body: JSON.stringify({
        from: process.env.EVALUATIE_MAIL_FROM ?? `KWS Linkhout <${CLUB_ADRES}>`,
        to: test ? [test] : naar,
        reply_to: o.antwoordAan && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.antwoordAan) ? o.antwoordAan : CLUB_ADRES,
        subject: test ? `[TEST voor ${naar.join(", ")}] ${o.onderwerp}` : o.onderwerp,
        html,
        text: tekst,
        attachments: (o.bijlagen ?? []).map((b) => ({ filename: b.naam, content: Buffer.from(b.inhoud).toString("base64") })),
      }),
    });
    const json = (await r.json().catch(() => null)) as { id?: string; message?: string } | null;
    if (!r.ok || !json?.id) throw new Error(json?.message ?? `Resend antwoordde ${r.status}`);
    await db().from("profiel_mails").update({ status: "verstuurd", resend_id: json.id }).in("id", ids);
    return { ok: true };
  } catch (e) {
    await db().from("profiel_mails").update({ status: "fout", fout: e instanceof Error ? e.message : String(e) }).in("id", ids);
    return { ok: false, fout: "De mail naar de club kon niet vertrekken. Je gegevens zijn wel bewaard." };
  }
}
