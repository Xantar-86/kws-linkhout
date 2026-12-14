"use client";

import { useActionState } from "react";
import { Melding } from "../../Formulieren";
import { profielDeblokkeren, profielLinkMaken, profielLinkMailen, profielOveralAfmelden } from "../../mijn-kws-acties";
import type { Staat } from "../../acties";

const knopLicht =
  "inline-flex items-center justify-center rounded-lg border border-zand-300 bg-white px-3 py-2 text-sm font-medium text-inkt-800 hover:border-inkt-600 disabled:opacity-60";

type Actie = (vorige: Staat, form: FormData) => Promise<Staat>;

function Knop({ actie, veld, waarde, tekst }: { actie: Actie; veld: "email" | "id"; waarde: string; tekst: string }) {
  const [staat, doe, bezig] = useActionState(actie, null);
  return (
    <form action={doe} className="grid gap-2">
      <input type="hidden" name={veld} value={waarde} />
      <div>
        <button className={knopLicht} disabled={bezig}>{bezig ? "Even geduld..." : tekst}</button>
      </div>
      <Melding staat={staat} />
    </form>
  );
}

/** De acties voor één adres. Een wachtwoord kiest de ouder of speler altijd zelf, via de link. */
export function AdresKnoppen({ email, account, geblokkeerd, inSpond }: { email: string; account: string | null; geblokkeerd: boolean; inSpond: boolean }) {
  return (
    <div className="grid gap-3">
      {inSpond ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Knop actie={profielLinkMaken} veld="email" waarde={email} tekst={account ? "Link nieuw wachtwoord maken" : "Link eerste wachtwoord maken"} />
          <Knop actie={profielLinkMailen} veld="email" waarde={email} tekst="Link mailen naar dit adres" />
        </div>
      ) : (
        <p className="text-sm text-inkt-700">Dit adres staat niet (meer) bij een speler in Spond. Aanmelden lukt pas weer als het terug in Spond staat.</p>
      )}
      {account && (
        <div className="flex flex-wrap items-start gap-3 border-t border-zand-200 pt-3">
          {geblokkeerd && <Knop actie={profielDeblokkeren} veld="id" waarde={account} tekst="Blokkering opheffen" />}
          <Knop actie={profielOveralAfmelden} veld="id" waarde={account} tekst="Overal afmelden" />
        </div>
      )}
    </div>
  );
}
