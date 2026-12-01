"use client";

import { useActionState } from "react";
import { Melding, knop, veld } from "@/components/jeugd/Formulieren";
import { aanmeldenBeheer } from "./acties";

export function Aanmelden() {
  const [staat, actie, bezig] = useActionState(aanmeldenBeheer, null);
  return (
    <form action={actie} className="grid gap-3">
      <label className="grid gap-1 text-sm font-medium text-inkt-800">
        E-mailadres
        <input name="email" type="email" autoComplete="username" required className={veld} />
      </label>
      <label className="grid gap-1 text-sm font-medium text-inkt-800">
        Wachtwoord
        <input name="wachtwoord" type="password" autoComplete="current-password" required className={veld} />
      </label>
      <Melding staat={staat} />
      <button className={knop} disabled={bezig}>{bezig ? "Even geduld..." : "Aanmelden"}</button>
    </form>
  );
}
