"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { trainerPushAan as pushAanzetten, trainerPushUit as pushUitzetten } from "./meldingen-acties";

type Stand = "laden" | "kan-niet" | "eerst-installeren" | "geweigerd" | "uit" | "aan";

function sleutelBytes(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  const uit = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) uit[i] = s.charCodeAt(i);
  return uit;
}

async function werker() {
  return navigator.serviceWorker.register("/spelers-sw.js", { scope: "/spelers" }).then(() => navigator.serviceWorker.ready);
}

/** Meldingen op de gsm aan- of uitzetten, voor dit toestel. */
export function PushKnop({ sleutel }: { sleutel: string }) {
  const [stand, zet] = useState<Stand>("laden");
  const [bezig, zetBezig] = useState(false);
  const [fout, zetFout] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        // Op een iPhone kan het pas als de app op het beginscherm staat.
        const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
        return zet(ios ? "eerst-installeren" : "kan-niet");
      }
      if (Notification.permission === "denied") return zet("geweigerd");
      const reg = await navigator.serviceWorker.getRegistration("/spelers");
      const sub = await reg?.pushManager.getSubscription();
      zet(sub ? "aan" : "uit");
    })().catch(() => zet("kan-niet"));
  }, []);

  async function aan() {
    zetBezig(true);
    zetFout(null);
    try {
      const toestemming = await Notification.requestPermission();
      if (toestemming !== "granted") {
        zet(toestemming === "denied" ? "geweigerd" : "uit");
        return;
      }
      const reg = await werker();
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: sleutelBytes(sleutel) }));
      const r = await pushAanzetten(sub.toJSON());
      if (!r.ok) throw new Error();
      zet("aan");
    } catch {
      zetFout("Aanzetten lukte niet. Probeer het later opnieuw.");
    } finally {
      zetBezig(false);
    }
  }

  async function uit() {
    zetBezig(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/spelers");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await pushUitzetten(sub.endpoint);
        await sub.unsubscribe();
      }
      zet("uit");
    } finally {
      zetBezig(false);
    }
  }

  if (stand === "laden" || stand === "kan-niet") return null;

  return (
    <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-zand-200 bg-white p-5 shadow-zacht">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700">
        {stand === "aan" ? <Bell className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
      </span>
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="font-semibold text-inkt-900">Meldingen op je gsm</p>
        <p className="text-sm text-inkt-600">
          {stand === "aan"
            ? "Staan aan op dit toestel. Je krijgt een melding bij een bericht van ouders of spelers, en over ingevulde evaluaties zoals je hieronder koos."
            : stand === "eerst-installeren"
              ? "Op een iPhone kan dat pas als het spelersdossier op je beginscherm staat: tik in Safari op Delen en dan op 'Zet op beginscherm'. Open de app en zet het daar aan."
              : stand === "geweigerd"
                ? "Je blokkeerde meldingen voor deze site. Zet ze terug aan in de instellingen van je browser."
                : "Krijg een melding op je gsm bij een bericht van ouders of spelers en over ingevulde evaluaties. Zonder meldingen krijg je berichten per mail."}
        </p>
        {fout && <p className="text-sm font-medium text-primary-800">{fout}</p>}
      </div>
      {stand === "uit" && (
        <button
          type="button"
          disabled={bezig}
          onClick={aan}
          className="rounded-xl bg-primary-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-800 disabled:opacity-60"
        >
          {bezig ? "Even geduld…" : "Aanzetten"}
        </button>
      )}
      {stand === "aan" && (
        <button type="button" disabled={bezig} onClick={uit} className="text-sm font-medium text-inkt-600 hover:underline disabled:opacity-60">
          Uitzetten
        </button>
      )}
    </section>
  );
}
