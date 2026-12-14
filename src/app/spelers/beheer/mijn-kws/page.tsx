import Link from "next/link";
import { db } from "@/lib/supabase";
import { vereisBeheerder } from "@/lib/jeugd/toegang";
import { MAILS_PER_DAG } from "@/lib/jeugd/clubmail";
import { PRIVACY_VERSIE, alleAdressen, type MijnSpeler } from "@/lib/mijn-kws/toegang";
import { mailsVandaag } from "@/lib/mijn-kws/mail";
import { Kaart, tijdstip } from "../../Onderdelen";
import { AdresKnoppen } from "./Knoppen";

/**
 * Beheer van Mijn KWS: wie al een account heeft, wie nog niet, per ploeg
 * hoeveel spelers bereikt zijn, en de mails van de laatste dagen. Een
 * wachtwoord zetten kan hier niet: de beheerder maakt een link en de ouder of
 * speler kiest het wachtwoord zelf.
 */

type AccountRij = { id: string; email: string; aangemaakt: string; laatst_aangemeld: string | null; geblokkeerd_tot: string | null };
type LinkRij = { email: string; aangemaakt: string; gebruikt: string | null; geldig_tot: string };
type MailRij = { email: string; aangemaakt: string; status: string; fout: string | null };

type Filter = "met" | "zonder" | "alle";

type Rij = {
  email: string;
  spelers: MijnSpeler[];
  account: AccountRij | null;
  link: LinkRij | null;
  akkoord: boolean;
  push: number;
};

const STIP = {
  actief: "bg-emerald-600",
  wacht: "bg-amber-500",
  geen: "bg-zand-300",
  fout: "bg-primary-600",
};

function status(r: Rij, nu: number): { stip: string; tekst: string } {
  if (r.account) {
    if (!r.spelers.length) return { stip: STIP.fout, tekst: "account, maar niet meer in Spond" };
    if (r.account.geblokkeerd_tot && new Date(r.account.geblokkeerd_tot).getTime() > nu) return { stip: STIP.fout, tekst: "geblokkeerd na te veel foute pogingen" };
    if (!r.akkoord) return { stip: STIP.wacht, tekst: "account, privacyverklaring nog niet aanvaard" };
    return { stip: STIP.actief, tekst: r.account.laatst_aangemeld ? `laatst aangemeld ${tijdstip(r.account.laatst_aangemeld)}` : "account gemaakt" };
  }
  if (r.link && !r.link.gebruikt) {
    return new Date(r.link.geldig_tot).getTime() > nu
      ? { stip: STIP.wacht, tekst: `link gevraagd ${tijdstip(r.link.aangemaakt)}, nog geen wachtwoord gekozen` }
      : { stip: STIP.wacht, tekst: `link van ${tijdstip(r.link.aangemaakt)} verlopen zonder wachtwoord` };
  }
  return { stip: STIP.geen, tekst: "nog geen account" };
}

function Tegel({ getal, label, stip }: { getal: number | string; label: string; stip?: string }) {
  return (
    <div className="grid gap-0.5 rounded-xl border border-zand-200 bg-white p-4 shadow-zacht">
      <span className="flex items-center gap-2">
        {stip && <span className={`h-2.5 w-2.5 rounded-full ${stip}`} aria-hidden />}
        <span className="font-display text-3xl font-bold tabular-nums">{getal}</span>
      </span>
      <span className="text-sm text-inkt-700">{label}</span>
    </div>
  );
}

/** Alles in één keer ophalen, met het tijdstip van nu erbij. */
async function laad() {
  const nu = Date.now();
  const [{ adressen, spelers }, accounts, akkoorden, push, links, mails, vandaag] = await Promise.all([
    alleAdressen(),
    db().from("profiel_accounts").select("id, email, aangemaakt, laatst_aangemeld, geblokkeerd_tot").order("laatst_aangemeld", { ascending: false, nullsFirst: false }),
    db().from("profiel_akkoorden").select("account_id").eq("versie", PRIVACY_VERSIE),
    db().from("profiel_push").select("account_id"),
    db().from("profiel_links").select("email, aangemaakt, gebruikt, geldig_tot").gte("aangemaakt", new Date(nu - 30 * 864e5).toISOString()).order("aangemaakt", { ascending: false }),
    db().from("profiel_mails").select("email, aangemaakt, status, fout").order("aangemaakt", { ascending: false }).limit(15),
    mailsVandaag().catch(() => null),
  ]);
  return { adressen, spelers, accounts, akkoorden, push, links, mails, vandaag, nu };
}

export default async function MijnKwsBeheer({ searchParams }: { searchParams: Promise<{ zoek?: string; filter?: string; ploeg?: string }> }) {
  await vereisBeheerder();
  const zoekParams = await searchParams;
  const zoek = (zoekParams.zoek ?? "").trim().toLowerCase();
  const filter: Filter = zoekParams.filter === "zonder" || zoekParams.filter === "alle" ? zoekParams.filter : "met";
  const ploegId = zoekParams.ploeg ?? "";

  const { adressen, spelers, accounts, akkoorden, push, links, mails, vandaag, nu } = await laad();
  const accountLijst = (accounts.data ?? []) as AccountRij[];
  const metAkkoord = new Set((akkoorden.data ?? []).map((a) => a.account_id as string));
  const pushPer = new Map<string, number>();
  for (const p of push.data ?? []) pushPer.set(p.account_id as string, (pushPer.get(p.account_id as string) ?? 0) + 1);
  // De recentste link per adres (de lijst staat al van nieuw naar oud).
  const linkPer = new Map<string, LinkRij>();
  for (const l of (links.data ?? []) as LinkRij[]) if (!linkPer.has(l.email)) linkPer.set(l.email, l);
  const accountPer = new Map(accountLijst.map((a) => [a.email, a]));

  // Elk adres uit Spond, plus de accounts die er niet meer in staan.
  const rijen: Rij[] = [...new Set([...adressen.keys(), ...accountPer.keys()])].map((email) => {
    const account = accountPer.get(email) ?? null;
    return {
      email,
      spelers: adressen.get(email) ?? [],
      account,
      link: linkPer.get(email) ?? null,
      akkoord: account ? metAkkoord.has(account.id) : false,
      push: account ? (pushPer.get(account.id) ?? 0) : 0,
    };
  });

  // Per ploeg: hoeveel spelers minstens één adres met een account hebben.
  const metAccount = new Set(accountLijst.map((a) => a.email));
  const bereikt = new Set<string>();
  for (const [email, lijst] of adressen) if (metAccount.has(email)) for (const m of lijst) bereikt.add(m.speler.id);
  const metAdres = new Set<string>();
  for (const lijst of adressen.values()) for (const m of lijst) metAdres.add(m.speler.id);
  const perPloeg = new Map<string, { kort: string; volgorde: number; totaal: number; bereikt: number; zonderAdres: number }>();
  for (const { speler, ploegen } of spelers) {
    for (const p of ploegen) {
      const t = perPloeg.get(p.id) ?? { kort: p.kort, volgorde: p.volgorde, totaal: 0, bereikt: 0, zonderAdres: 0 };
      t.totaal++;
      if (bereikt.has(speler.id)) t.bereikt++;
      if (!metAdres.has(speler.id)) t.zonderAdres++;
      perPloeg.set(p.id, t);
    }
  }
  const ploegLijst = [...perPloeg.entries()].map(([id, t]) => ({ id, ...t })).sort((a, b) => a.volgorde - b.volgorde || a.kort.localeCompare(b.kort));

  const actief30 = accountLijst.filter((a) => a.laatst_aangemeld && nu - new Date(a.laatst_aangemeld).getTime() < 30 * 864e5).length;
  const zonderAccount = rijen.filter((r) => !r.account && r.spelers.length).length;

  const getoond = rijen
    .filter((r) => (filter === "met" ? r.account : filter === "zonder" ? !r.account : true))
    .filter((r) => !ploegId || r.spelers.some((m) => m.ploegen.some((p) => p.id === ploegId)))
    .filter(
      (r) =>
        !zoek ||
        r.email.includes(zoek) ||
        r.spelers.some((m) => `${m.speler.voornaam} ${m.speler.achternaam}`.toLowerCase().includes(zoek)),
    )
    .sort((a, b) => {
      const ta = a.account?.laatst_aangemeld ?? "";
      const tb = b.account?.laatst_aangemeld ?? "";
      if (ta !== tb) return tb.localeCompare(ta);
      const na = a.spelers[0] ? `${a.spelers[0].speler.achternaam} ${a.spelers[0].speler.voornaam}` : a.email;
      const nb = b.spelers[0] ? `${b.spelers[0].speler.achternaam} ${b.spelers[0].speler.voornaam}` : b.email;
      return na.localeCompare(nb);
    });

  const telling = { met: rijen.filter((r) => r.account).length, zonder: rijen.filter((r) => !r.account).length, alle: rijen.length };
  const url = (wijzig: Partial<{ filter: Filter; ploeg: string }>) => {
    const q = new URLSearchParams();
    const f = wijzig.filter ?? filter;
    const p = wijzig.ploeg ?? ploegId;
    if (f !== "met") q.set("filter", f);
    if (p) q.set("ploeg", p);
    if (zoek) q.set("zoek", zoek);
    const s = q.toString();
    return `/spelers/beheer/mijn-kws${s ? `?${s}` : ""}`;
  };
  const ploegNaam = ploegLijst.find((p) => p.id === ploegId)?.kort;

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <Link href="/spelers/beheer" className="text-sm text-primary-700 hover:underline">
            ← Beheer
          </Link>
          <h1 className="font-display text-3xl font-bold uppercase">Mijn KWS</h1>
          <p className="max-w-2xl text-sm text-inkt-700">
            De accounts van ouders en spelers (vanaf U15). Aanmelden gebeurt met het e-mailadres uit Spond en een eigen wachtwoord. Een
            wachtwoord zet je hier nooit zelf: je maakt een link en de ouder of speler kiest het wachtwoord.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tegel getal={accountLijst.length} label="accounts" stip={STIP.actief} />
        <Tegel getal={actief30} label="aangemeld in de laatste 30 dagen" />
        <Tegel getal={zonderAccount} label="adressen in Spond zonder account" stip={STIP.geen} />
        <Tegel getal={vandaag === null ? "?" : `${vandaag}/${MAILS_PER_DAG}`} label="jeugdmails vandaag (limiet)" stip={vandaag !== null && vandaag >= MAILS_PER_DAG ? STIP.fout : undefined} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Kaart titel={ploegNaam ? `Adressen ${ploegNaam}` : "Adressen"} rechts={<span className="text-sm text-inkt-600">{getoond.length}</span>}>
          <form className="flex flex-wrap gap-2" action="/spelers/beheer/mijn-kws">
            {filter !== "met" && <input type="hidden" name="filter" value={filter} />}
            {ploegId && <input type="hidden" name="ploeg" value={ploegId} />}
            <input
              name="zoek"
              defaultValue={zoek}
              placeholder="Zoek op e-mailadres of naam van een speler"
              className="min-w-0 flex-1 rounded-lg border border-zand-300 bg-white px-3 py-2 text-sm outline-none focus:border-primary-700"
            />
            <button className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-800">Zoeken</button>
            {(zoek || ploegId) && (
              <Link href={filter === "met" ? "/spelers/beheer/mijn-kws" : `/spelers/beheer/mijn-kws?filter=${filter}`} className="rounded-lg border border-zand-300 px-3 py-2 text-sm">
                Wissen
              </Link>
            )}
          </form>
          <div className="flex flex-wrap gap-2 text-sm">
            {(
              [
                ["met", "Met account"],
                ["zonder", "Zonder account"],
                ["alle", "Alle"],
              ] as const
            ).map(([f, label]) => (
              <Link
                key={f}
                href={url({ filter: f })}
                className={`rounded-full border px-3 py-1 ${filter === f ? "border-inkt-900 bg-inkt-900 text-white" : "border-zand-300 bg-white text-inkt-800 hover:border-inkt-600"}`}
              >
                {label} ({telling[f]})
              </Link>
            ))}
          </div>

          {getoond.length === 0 ? (
            <p className="text-sm text-inkt-600">Niets gevonden.</p>
          ) : (
            <ul className="grid divide-y divide-zand-100">
              {getoond.map((r) => {
                const s = status(r, nu);
                const geblokkeerd = Boolean(r.account?.geblokkeerd_tot && new Date(r.account.geblokkeerd_tot).getTime() > nu);
                return (
                  <li key={r.email} className="py-3">
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
                        <span className={`h-3 w-3 shrink-0 rounded-full ${s.stip}`} title={s.tekst} aria-hidden />
                        <span className="grid min-w-0 flex-1 gap-0.5">
                          <span className="truncate font-medium">{r.email}</span>
                          <span className="text-xs text-inkt-600">
                            {s.tekst}
                            {r.push > 0 && <> · meldingen aan op {r.push} {r.push === 1 ? "toestel" : "toestellen"}</>}
                          </span>
                          <span className="flex flex-wrap gap-1 pt-0.5">
                            {r.spelers.map((m) => (
                              <span key={m.speler.id} className="rounded bg-zand-100 px-1.5 py-0.5 text-[11px] text-inkt-700">
                                {m.speler.voornaam} {m.speler.achternaam} · {m.ploegen.map((p) => p.kort).join(", ")}
                                {m.rol === "speler" ? " · zelf" : ""}
                              </span>
                            ))}
                          </span>
                        </span>
                        <span className="shrink-0 rounded-md border border-zand-300 px-2.5 py-1 text-xs font-medium text-inkt-800 group-open:bg-inkt-900 group-open:text-white">
                          <span className="group-open:hidden">Beheren</span>
                          <span className="hidden group-open:inline">Sluiten</span>
                        </span>
                      </summary>
                      <div className="mt-3 grid gap-2 rounded-lg bg-zand-50 p-4">
                        {r.account && (
                          <p className="text-xs text-inkt-600">
                            Account sinds {tijdstip(r.account.aangemaakt)}
                            {r.akkoord ? " · privacyverklaring aanvaard" : " · privacyverklaring nog niet aanvaard"}
                          </p>
                        )}
                        <AdresKnoppen email={r.email} account={r.account?.id ?? null} geblokkeerd={geblokkeerd} inSpond={r.spelers.length > 0} />
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </Kaart>

        <aside className="grid content-start gap-6">
          <Kaart titel="Per ploeg">
            <p className="-mt-2 text-sm text-inkt-600">Spelers van wie minstens één ouder (of de speler zelf) een account heeft. Klik om de adressen te zien.</p>
            <ul className="grid gap-2">
              {ploegLijst.map((p) => {
                const pct = p.totaal ? Math.round((p.bereikt / p.totaal) * 100) : 0;
                return (
                  <li key={p.id}>
                    <Link href={url({ ploeg: p.id === ploegId ? "" : p.id, filter: "alle" })} className={`grid gap-1 rounded-lg border px-3 py-2 text-sm hover:border-inkt-600 ${p.id === ploegId ? "border-primary-700 bg-primary-50" : "border-zand-200 bg-white"}`}>
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="font-medium">{p.kort}</span>
                        <span className="tabular-nums text-inkt-700">
                          {p.bereikt} van {p.totaal}
                        </span>
                      </span>
                      <span className="h-1.5 overflow-hidden rounded-full bg-zand-100">
                        <span className="block h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                      </span>
                      {p.zonderAdres > 0 && (
                        <span className="text-xs text-primary-800">
                          {p.zonderAdres} {p.zonderAdres === 1 ? "speler" : "spelers"} zonder e-mailadres in Spond
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Kaart>

          <Kaart titel="Laatste mails">
            <p className="-mt-2 text-sm text-inkt-600">De mails met een link om een wachtwoord te kiezen.</p>
            {(mails.data ?? []).length === 0 ? (
              <p className="text-sm text-inkt-600">Nog geen mails.</p>
            ) : (
              <ul className="grid gap-2 text-sm">
                {((mails.data ?? []) as MailRij[]).map((m, i) => (
                  <li key={i} className="grid gap-0.5">
                    <span className="flex items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${m.status === "verstuurd" ? STIP.actief : m.status === "fout" ? STIP.fout : STIP.wacht}`} aria-hidden />
                      <span className="truncate">{m.email}</span>
                    </span>
                    <span className="pl-4 text-xs text-inkt-600">
                      {tijdstip(m.aangemaakt)} · {m.status}
                      {m.fout ? ` · ${m.fout}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Kaart>
        </aside>
      </div>
    </div>
  );
}
