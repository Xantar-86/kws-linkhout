/*
 * Service worker van Mijn KWS (scope /mijn-kws). Bewaart bewust niets: achter
 * de aanmelding staan gegevens van minderjarigen, die horen niet in een cache
 * op de gsm. Enkel als er geen verbinding is, toont hij een korte melding in
 * plaats van de foutpagina van de browser.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

const OFFLINE = `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mijn KWS</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#120c0d;color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:24px}
h1{font-size:22px;text-transform:uppercase;letter-spacing:.04em;margin:16px 0 8px}p{color:#c9c2c0;margin:0 0 20px}button{background:#b91c1c;color:#fff;border:0;border-radius:12px;padding:12px 20px;font-size:16px;font-weight:700}</style></head>
<body><div><img src="/app/icoon-192.png" width="72" height="72" alt=""><h1>Geen verbinding</h1><p>Mijn KWS heeft internet nodig. Probeer het opnieuw zodra je weer verbinding hebt.</p><button onclick="location.reload()">Opnieuw proberen</button></div></body></html>`;

self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { "Content-Type": "text/html; charset=utf-8" } })));
});
