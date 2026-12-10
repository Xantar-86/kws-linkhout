"use client";

import { Trash2 } from "lucide-react";
import { meldingenWissen } from "../acties";

/** Alle meldingen wissen, na een bevestiging. */
export function WisAlles() {
  return (
    <form
      action={meldingenWissen}
      onSubmit={(e) => {
        if (!confirm("Alle meldingen wissen?")) e.preventDefault();
      }}
    >
      <button className="flex items-center gap-1.5 rounded-full border border-zand-300 px-3 py-1.5 text-sm font-medium text-inkt-700 transition hover:border-primary-600 hover:text-primary-700">
        <Trash2 className="h-3.5 w-3.5" /> Alles wissen
      </button>
    </form>
  );
}
