import { createHash } from "crypto";
import { teams } from "@/lib/teams";
import { rbfaTeamId } from "@/lib/rbfa";
import { SPONSORS } from "@/lib/sponsors";

/**
 * Het tv-scherm voor de kantine, in een lichte versie voor de mediaspeler.
 *
 * De speler aan de tv (een IAdea MBR-1100) heeft een ingebouwde browser van
 * Chrome 68 die niet bij te werken is. Next 16 en Tailwind 4 werken pas vanaf
 * Chrome 111, daarom is dit gewone HTML, CSS en JavaScript zonder
 * nieuwigheden: geen gap bij flexbox, geen min(), geen ?. of ??.
 *
 * Donkere opmaak (sinds 19/11/2026 terug; de lichte versie van 15/11 tot
 * 19/11 staat in de git-geschiedenis, commit e73f24f). Sinds 15/11/2026 een
 * eigen opmaak, groot en met veel contrast zodat ze van
 * ver leesbaar is: enkel de ploegen rond onze plaats in het klassement, de
 * vorm als gekleurde blokken, en het uitgesneden clubschild
 * (public/images/tv/schild-kws-360.png).
 *
 * Vóór de uitslagen van elke ploeg komt eerst de ploegfoto in het
 * teamfoto-sjabloon. Die beelden staan klaar in public/images/tv/ploegfoto en
 * worden gemaakt met scripts/tv-ploegfotos.py; na een nieuwe ploegfoto of een
 * nieuw sjabloon dat script opnieuw draaien.
 *
 * Om de 2 ploegen komt een affiche of de sponsors, om beurten. De affiches
 * (AFFICHES hieronder) komen telkens één per keer, op rij, zodat ze verdeeld
 * over de ronde verschijnen. Na een actie die affiche uit de lijst halen.
 *
 * Alles wordt in de browser opgehaald: de bond laat sinds oktober 2026 enkel
 * echte browsers toe. Datums en uren staan vast op Brussel.
 *
 * In het adres:
 *   ?ploeg=25&sponsor=12   seconden per ploeg en per sponsorscherm
 *   ?affiche=20            seconden voor elke affiche (standaard de tijd in AFFICHES, 0 = geen affiches)
 *   ?weer=15               seconden voor het weerbericht bij het begin van elke ronde (standaard 15, 0 = geen weer)
 *   ?foto=8                seconden voor de ploegfoto vóór elke ploeg (standaard 8, 0 = geen foto's)
 *   ?live=1                herlaadt vanzelf zodra de pagina verandert (handig bij aanpassen)
 *
 * Zonder ?live=1 kijkt de pagina om de 5 minuten of er een nieuwe versie
 * online staat (window.__VERSIE, een vingerafdruk van de pagina zelf) en
 * herlaadt dan bij de volgende dia. Zo pikt de tv in de kantine een wijziging
 * vanzelf op, zonder de speler te herstarten.
 *   ?versiecheck=300       seconden tussen twee keer kijken (standaard 300, om te testen)
 *   ?dia=2&vast=1          begint bij de derde dia en blijft daar staan
 */

/** Affiches die om beurten schermvullend verschijnen; leeg = geen. */
const AFFICHES: { beeld: string; seconden: number }[] = [
  // Hartveilige club: AED's in Linkhout en Zelem, na de opleiding van december 2026.
  { beeld: "/images/tv/hartveilige-club-aed-2026.jpg", seconden: 20 },
  { beeld: "/images/tv/vrijwilligers-2026.jpg", seconden: 10 },
];

/**
 * Sponsors die al op het tv-scherm staan (strook en sponsordia), maar nog niet
 * op de website. Zodra ze in src/lib/sponsors.ts staan, hier weghalen.
 */
const EXTRA_TV = [
  { naam: "R&V Algemene renovatie", beeld: "/images/sponsors/r&v.png" },
  { naam: "AFS Care", beeld: "/images/sponsors/afs-care.png" },
  { naam: "Café de Nachtmis", beeld: "/images/sponsors/cafe-de-nachtmis.png" },
];

/** Sponsors uit src/lib/sponsors.ts die niet meer op het tv-scherm komen. */
const NIET_OP_TV = ["De Backer"];

/** Zelfde naamregel als scripts/tv-ploegfotos.py. */
function ploegfoto(image: string): string | null {
  if (!image.startsWith("/images/teams/")) return null;
  const basis = image.split("/").pop()!.replace(/\.[^.]+$/, "");
  return `/images/tv/ploegfoto/${basis.trim().replace(/\s+/g, "-").toLowerCase()}.jpg`;
}

const PLOEGEN = teams
  .map((t) => ({
    naam: t.name,
    id: rbfaTeamId([t.standingsIframe, t.calendarIframe]),
    foto: ploegfoto(t.image),
  }))
  .filter((p) => p.id);

/**
 * Jeugdploegen met een foto, één per leeftijd: U9 A en U9 B delen dezelfde
 * foto en heten hier gewoon "U9". De pagina toont enkel die zonder
 * klassement; de andere krijgen hun foto al vóór hun uitslag.
 */
const JEUGD: { naam: string; foto: string }[] = [];
for (const t of teams) {
  const foto = ploegfoto(t.image);
  if (!foto || !/^(women )?u\d+/i.test(t.name) || JEUGD.some((j) => j.foto === foto)) continue;
  JEUGD.push({ naam: t.name.replace(/\s+[A-Z]$/, ""), foto });
}

const STIJL = `
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { height: 100%; }
body { background: #0b0708; color: #fff; font-family: "Inter", system-ui, sans-serif; overflow: hidden; cursor: none; -webkit-font-smoothing: antialiased; }
.disp { font-family: "Archivo", "Inter", system-ui, sans-serif; }
.num { font-variant-numeric: tabular-nums; }
.afk { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.label { font-size: 2.8vh; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #f87171; }

#scherm { position: relative; display: flex; flex-direction: column; height: 100vh; width: 100vw; overflow: hidden; }

.kop { display: flex; height: 13vh; flex-shrink: 0; align-items: center; padding: 0 2.5vw; background: #1c1314; }
.kop .embleem { display: flex; height: 11vh; flex-shrink: 0; align-items: center; margin-right: 1.5vw; }
.kop .embleem img { height: 100%; width: auto; }
.kop .tekst { min-width: 0; flex: 1; margin-right: 1.5vw; }
.kop .titel { font-size: 6.5vh; font-weight: 800; line-height: 1.05; }
.kop .onder { font-size: 2.8vh; font-weight: 600; color: rgba(255,255,255,0.85); }
.morgen { display: flex; flex-shrink: 0; align-items: center; margin-right: 2vw; border-right: 0.2vh solid rgba(255,255,255,0.2); padding-right: 2vw; }
.morgen svg { height: 8vh; width: 10vh; margin-right: 0.8vw; }
.morgen .mdag { display: block; font-size: 2.4vh; font-weight: 600; color: rgba(255,255,255,0.85); }
.morgen .mtemp { display: block; font-size: 4.4vh; font-weight: 800; line-height: 1.05; }
.morgen .mtemp .min { color: #93c5fd; }
.morgen .mtemp .max { color: #fca5a5; }
.morgen .mtemp .sep { margin: 0 0.4vw; color: rgba(255,255,255,0.4); }
.klok { text-align: right; }
.klok .uur { display: block; font-size: 7vh; font-weight: 800; line-height: 1; }
.klok .dag { display: block; font-size: 2.4vh; font-weight: 600; color: rgba(255,255,255,0.85); }

.balk { height: 0.8vh; width: 100%; background: #7f1d1d; flex-shrink: 0; }
.balk div { height: 100%; width: 0; background: #dc2626; }
@keyframes tv-balk { from { width: 0 } to { width: 100% } }

#inhoud { min-height: 0; flex: 1; }
.wacht { display: flex; height: 100%; align-items: center; justify-content: center; font-size: 4vh; color: rgba(255,255,255,0.7); }

.ploeg { display: grid; height: 100%; grid-template-columns: 46fr 54fr; grid-column-gap: 2.5vw; padding: 2.5vh 2.5vw; animation: tv-in 600ms ease-out both; }
@keyframes tv-in { from { opacity: 0; transform: translateY(1.5vh) } to { opacity: 1; transform: none } }
.links { display: flex; min-height: 0; flex-direction: column; }
.links > * + * { margin-top: 2.2vh; }

.laatste { border-radius: 2vh; background: rgba(255,255,255,0.08); padding: 2.2vh 1.5vw; }
.laatste .wanneer { font-size: 2.6vh; color: rgba(255,255,255,0.75); text-align: center; }
.duel { margin-top: 1.2vh; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; grid-column-gap: 1.2vw; }
.score { border-radius: 1.5vh; padding: 1vh 1.4vw; font-size: 12vh; font-weight: 800; line-height: 1; white-space: nowrap; }
.pnaam { display: flex; min-width: 0; flex-direction: column; align-items: center; text-align: center; }
.pnaam p { margin-top: 1vh; font-size: 3vh; font-weight: 600; line-height: 1.15; color: rgba(255,255,255,0.85); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.pnaam p.wij { font-weight: 800; color: #fff; }
.w { background: #16a34a; } .v { background: #dc2626; } .g { background: #6b7280; }
.leeg { font-size: 3.2vh; color: rgba(255,255,255,0.6); }

.vorm { display: flex; align-items: center; }
.vorm .blok { display: flex; height: 7vh; width: 7vh; align-items: center; justify-content: center; border-radius: 1.2vh; font-size: 4vh; font-weight: 800; margin-right: 1vw; }
.vorm .uitleg { font-size: 2.2vh; color: rgba(255,255,255,0.55); }

.volgende { margin-top: auto !important; border-radius: 2vh; background: #fff; color: #0b0708; padding: 2vh 1.6vw; }
.volgende .label { color: #dc2626; }
.volgende .tegen { margin-top: 0.6vh; font-size: 4.6vh; font-weight: 800; line-height: 1.1; }
.volgende .waar { font-weight: 600; color: #6b7280; }
.volgende .moment { margin-top: 0.6vh; font-size: 3.2vh; font-weight: 600; color: #374151; }

.rechts { display: flex; min-height: 0; flex-direction: column; }
.rechts .label { margin-bottom: 1vh; }
.rij { display: grid; grid-template-columns: 6vw 1fr 5vw 7vw; grid-column-gap: 0.8vw; align-items: center; padding: 0 1.2vw; }
.rij.hoofd { padding-bottom: 0.8vh; font-size: 2.2vh; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: rgba(255,255,255,0.55); }
.r { text-align: right; } .c { text-align: center; }
.stand { display: grid; min-height: 0; flex: 1; grid-row-gap: 0.8vh; list-style: none; }
.stand li { border-radius: 1.2vh; background: rgba(255,255,255,0.08); min-height: 0; font-size: 4.2vh; font-weight: 600; }
.stand li.wij { background: #dc2626; font-weight: 800; box-shadow: 0 0 0 0.4vh #fff; }
.stand .naam { display: flex; min-width: 0; align-items: center; }
.stand .naam > :first-child { margin-right: 0.8vw; }
.stand .b { font-weight: 800; }
.stand li.stip { background: none; text-align: center; font-size: 3vh; color: rgba(255,255,255,0.4); display: block; line-height: 1; }
.logo { flex-shrink: 0; object-fit: contain; }
.logo-leeg { display: flex; flex-shrink: 0; align-items: center; justify-content: center; border-radius: 9999px; background: rgba(255,255,255,0.15); font-weight: 800; color: rgba(255,255,255,0.8); }

.strook { display: flex; height: 10vh; flex-shrink: 0; align-items: stretch; background: #fff; }
.strook .oproep { display: flex; flex-shrink: 0; flex-direction: column; justify-content: center; padding: 0 2vw; background: #c81e1e; color: #fff; white-space: nowrap; }
.strook .oproep b { font-size: 3vh; font-weight: 800; line-height: 1.1; }
.strook .oproep span { font-size: 2.2vh; font-weight: 600; color: #fde2e2; }
.strook .venster { position: relative; min-width: 0; flex: 1; overflow: hidden; }
.strook .rol { position: absolute; top: 0; left: 0; display: flex; height: 100%; align-items: center; white-space: nowrap; animation: tv-rol linear infinite; }
@keyframes tv-rol { from { transform: translateX(0) } to { transform: translateX(-50%) } }
.strook .vak { display: flex; height: 7vh; flex-shrink: 0; align-items: center; justify-content: center; margin-left: 5vw; }
.strook .vak img { display: block; height: 7vh; width: auto; max-width: 16vw; object-fit: contain; }
.sponsors img { max-height: 100%; max-width: 100%; object-fit: contain; }

.fotodia { display: flex; height: 100%; align-items: center; justify-content: center; background: #1c1314; animation: tv-in2 600ms ease-out both; }
.fotodia .beeld { position: relative; height: calc(100vh - 0.8vh); width: calc((100vh - 0.8vh) * 1.7778); }
.fotodia .beeld img { display: block; height: 100%; width: 100%; }
/* Ploegnaam in het sjabloon (1920 x 1080): links van het schild, boven de witte lijn. */
.fotodia .naam { position: absolute; right: 57%; bottom: 89.2%; width: 36%; text-align: right; white-space: nowrap; font-size: calc((100vh - 0.8vh) * 0.068); font-weight: 800; line-height: 1; color: #fff; text-shadow: 0 0.3vh 1.2vh rgba(0,0,0,0.7), 0 0 0.4vh rgba(0,0,0,0.6); }
.affiche { display: flex; height: 100%; align-items: center; justify-content: center; background: #fff; animation: tv-in2 600ms ease-out both; }
.affiche img { display: block; width: 100vw; height: calc(100vh - 0.8vh); object-fit: contain; }
.weer { display: flex; height: 100%; flex-direction: column; background: #eef2f6; padding: 3vh 2.5vw 1.5vh; color: #1f2937; animation: tv-in2 600ms ease-out both; }
.weer .dagen { display: flex; min-height: 0; flex: 1; margin: 0 -0.8vw; }
.weer .dg { display: flex; min-width: 0; flex: 1; flex-direction: column; align-items: center; margin: 0 0.8vw; border-radius: 2.4vh; background: #dfe7ee; padding: 4.5vh 1.4vw 2vh; text-align: center; }
.weer .dg.vandaag { background: #cdd8e3; box-shadow: 0 0.6vh 2vh rgba(31,41,55,0.12); }
.weer .dnaam { font-size: 6.4vh; font-weight: 800; line-height: 1; text-transform: uppercase; color: #1f2937; }
.weer .ddatum { margin-top: 0.6vh; font-size: 3vh; font-weight: 600; color: #374151; }
.weer .dg svg { height: 24vh; width: 30vh; margin: 1vh 0 0.6vh; }
.weer .temps { font-size: 9vh; font-weight: 800; line-height: 1; }
.weer .temps .min { color: #3b82f6; }
.weer .temps .max { color: #ef4444; }
.weer .temps .sep { display: inline-block; height: 7vh; width: 0.25vh; margin: 0 1.2vw; vertical-align: -0.8vh; background: #b6c2cf; }
.weer .info { display: flex; width: 100%; align-items: center; justify-content: center; margin-top: 2.2vh; border-top: 0.2vh solid #b6c2cf; border-bottom: 0.2vh solid #b6c2cf; padding: 1.5vh 0; font-size: 3.3vh; font-weight: 600; color: #374151; white-space: nowrap; }
.weer .info svg { height: 3.2vh; width: 3.2vh; margin: 0 0.5vw 0 0; }
.weer .info .wind { margin-left: 1.6vw; }
.weer .zin { margin-top: 1.8vh; font-size: 3.6vh; font-weight: 700; line-height: 1.2; color: #1f2937; }
.weer .bron { margin-top: 1.2vh; text-align: right; font-size: 1.8vh; color: #6b7280; }
.sponsors { display: flex; height: 100%; flex-direction: column; background: #faf8f6; padding: 3vh 4vw 4vh; color: #0b0708; animation: tv-in2 600ms ease-out both; }
@keyframes tv-in2 { from { opacity: 0 } to { opacity: 1 } }
.sponsors h2 { text-align: center; font-size: 6vh; font-weight: 800; }
.sponsors h2 span { color: #dc2626; }
.sponsors .rooster { margin: 2vh -1vw 0; display: flex; min-height: 0; flex: 1; flex-direction: column; }
.sponsors .sponsorrij { display: flex; min-height: 0; flex: 1; justify-content: center; }
.sponsors .vak { display: flex; min-height: 0; padding: 1vh 1vw; }
.sponsors .vak > div { position: relative; flex: 1; min-width: 0; border-radius: 2vh; background: #fff; box-shadow: 0 2px 4px rgba(18,12,13,0.05), 0 12px 28px -8px rgba(18,12,13,0.1); }
/* Absoluut binnen het vak: zo kan een groot logo het vak nooit groter maken. */
.sponsors .vak img { position: absolute; top: 3vh; left: 3vh; width: calc(100% - 6vh); height: calc(100% - 6vh); max-width: none; max-height: none; }
.sponsors .voet { margin-top: 2vh; text-align: center; font-size: 2.8vh; font-weight: 600; color: #4b5563; }
`;

const SCRIPT = `
(function () {
  'use strict';
  // De adressen van de bond komen uit /api/rbfa (aanpasbaar zonder uitrol);
  // lukt geen enkel, dan meldt het scherm dat aan de wachter.
  var ADRESSEN = ['https://www.rbfa.be/graphql'];
  var STORING = false;
  var SITE_OK = false;
  var GEMELD = false;
  var LINKHOUT = '1595';
  var TZ = 'Europe/Brussels';
  var PLOEGEN_PER_SPONSOR = 4;
  var PLOEGEN_PER_AFFICHE = 2;
  var AFFICHES = window.__AFFICHES || [];
  var JEUGD = window.__JEUGD || [];
  var RIJEN_ZICHTBAAR = 8;
  var VORM_AANTAL = 5;
  var VERVERS_MS = 30 * 60000;
  var HERLAAD_MS = 3 * 60 * 60000;
  var PLOEGEN = window.__PLOEGEN;
  var SPONSORS = window.__SPONSORS.concat(window.__EXTRA_TV || []);
  // Meer dan 6 sponsors: verdeeld over 2 sponsordia's na elkaar, zodat de
  // logo's groot genoeg blijven.
  var SPONSOR_PAGINAS = SPONSORS.length > 6
    ? [SPONSORS.slice(0, Math.ceil(SPONSORS.length / 2)), SPONSORS.slice(Math.ceil(SPONSORS.length / 2))]
    : [SPONSORS];

  var SEIZOEN_QUERY = 'query GetSeizoen($teamId: ID!, $language: Language!) { teamCalendar(teamId: $teamId, language: $language, sortByDate: asc) { id startTime state homeTeam { name clubId logo } awayTeam { name clubId logo } series { id name } outcome { status homeTeamGoals awayTeamGoals } } }';
  var KLASSEMENT_QUERY = 'query GetKlassement($teamId: ID!, $language: Language!) { teamSeriesAndRankings(teamId: $teamId, language: $language) { rankings { id name visibility { showRanking } rankings { type teams { teamId name position clubId logo points matchesPlayed matchesWon matchesLost matchesDrawn goalsFor goalsAgainst goalDifference } } } } }';

  function param(naam) {
    var m = new RegExp('[?&]' + naam + '=([^&]*)').exec(location.search);
    return m ? decodeURIComponent(m[1]) : null;
  }
  function seconden(naam, standaard) {
    var w = Number(param(naam));
    return isFinite(w) && w >= 3 ? w : standaard;
  }
  var TIJD_PLOEG = seconden('ploeg', 20) * 1000;
  var TIJD_SPONSOR = seconden('sponsor', 12) * 1000;
  var afficheParam = Number(param('affiche'));
  // null = elke affiche zijn eigen tijd uit AFFICHES.
  var TIJD_AFFICHE = param('affiche') !== null && isFinite(afficheParam) && afficheParam >= 0 ? afficheParam * 1000 : null;
  var weerParam = Number(param('weer'));
  var TIJD_WEER = param('weer') !== null && isFinite(weerParam) && weerParam >= 0 ? weerParam * 1000 : 15000;
  var fotoParam = Number(param('foto'));
  var TIJD_FOTO = param('foto') !== null && isFinite(fotoParam) && fotoParam >= 0 ? fotoParam * 1000 : 8000;
  var VAST = param('vast') === '1';
  var STARTDIA = Number(param('dia')) || 0;

  // Nieuwe versie online? Dan herladen bij de volgende dia (zie toon()).
  var VERSIE = window.__VERSIE;
  var nieuweVersie = false;
  if (param('live') !== '1' && !VAST && VERSIE) {
    setInterval(function () {
      fetch(location.pathname + '?versie=' + Date.now(), { cache: 'no-store' }).then(function (r) {
        return r.ok ? r.text() : '';
      }).then(function (t) {
        var m = /window\\.__VERSIE = "([^"]+)"/.exec(t);
        if (m && m[1] !== VERSIE) nieuweVersie = true;
      }).catch(function () {});
    }, seconden('versiecheck', 300) * 1000);
  }

  // Proefhulp: herlaad zodra de pagina op de server verandert.
  if (param('live') === '1') {
    var vorigeTekst = null;
    setInterval(function () {
      fetch(location.href, { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (t) {
        if (vorigeTekst !== null && t !== vorigeTekst) location.reload();
        vorigeTekst = t;
      }).catch(function () {});
    }, 1500);
  }

  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function isBeker(naam) { return /\\b(bvl|bek|beker|cup)\\b/i.test(naam); }

  function brusselsNaarDate(s) {
    var alsUtc = new Date(s + 'Z');
    var utcWand = new Date(alsUtc.toLocaleString('en-US', { timeZone: 'UTC' }));
    var bruWand = new Date(alsUtc.toLocaleString('en-US', { timeZone: TZ }));
    return new Date(alsUtc.getTime() - (bruWand.getTime() - utcWand.getTime()));
  }

  function laadAdressen() {
    return fetch('/api/rbfa', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      SITE_OK = !!j;
      if (j && j.adressen && j.adressen.length) ADRESSEN = j.adressen;
      STORING = !!(j && j.storing);
    }, function () { SITE_OK = false; });
  }

  function meld(soort, adres) {
    if (GEMELD) return;
    GEMELD = true;
    fetch('/api/rbfa', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soort: soort, adres: adres, pagina: location.pathname }) }).catch(function () {});
  }

  function vraagBij(i, query, teamId) {
    if (i >= ADRESSEN.length) return Promise.reject(new Error('geen adres werkt'));
    return fetch(ADRESSEN[i], {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: query, variables: { teamId: teamId, language: 'nl' } })
    }).then(function (r) {
      if (!r.ok) throw new Error('status ' + r.status);
      return r.json();
    }).then(function (json) {
      if (!json || !json.data) throw new Error('geen gegevens');
      return json;
    }).then(function (json) {
      if (i > 0) { var a = ADRESSEN.splice(i, 1)[0]; ADRESSEN.unshift(a); }
      if (STORING) { meld('hersteld', ADRESSEN[0]); STORING = false; }
      return json;
    }, function () { return vraagBij(i + 1, query, teamId); });
  }

  function vraag(query, teamId) {
    return vraagBij(0, query, teamId).catch(function (e) {
      if (SITE_OK && navigator.onLine !== false) meld('fout');
      throw e;
    });
  }

  function seizoenUit(json) {
    var lijst = (json && json.data && json.data.teamCalendar) || [];
    return lijst.filter(function (m) {
      return m.startTime && m.homeTeam && m.homeTeam.name && m.awayTeam && m.awayTeam.name;
    }).map(function (m) {
      var eigenThuis = m.homeTeam.clubId === LINKHOUT;
      var o = m.outcome || {};
      var gespeeld = (m.state === 'finished' || /^forfeit/i.test(m.state)) && o.homeTeamGoals != null && o.awayTeamGoals != null;
      var ts = gespeeld ? o.homeTeamGoals : null, us = gespeeld ? o.awayTeamGoals : null;
      var resultaat = null;
      if (ts != null && us != null) {
        var wij = eigenThuis ? ts : us, zij = eigenThuis ? us : ts;
        resultaat = wij > zij ? 'W' : wij === zij ? 'G' : 'V';
      }
      var reeks = (m.series && m.series.name) || '';
      return {
        id: m.id,
        start: brusselsNaarDate(m.startTime).getTime(),
        thuisNaam: m.homeTeam.name, uitNaam: m.awayTeam.name,
        thuisLogo: m.homeTeam.logo, uitLogo: m.awayTeam.logo,
        eigenThuis: eigenThuis, beker: isBeker(reeks),
        toestand: gespeeld ? 'gespeeld' : m.state === 'planned' ? 'gepland' : 'anders',
        thuisScore: ts, uitScore: us, resultaat: resultaat
      };
    });
  }

  function klassementUit(json, teamId) {
    var r = (json && json.data && json.data.teamSeriesAndRankings && json.data.teamSeriesAndRankings.rankings) || [];
    function toon(x) { return x.visibility && x.visibility.showRanking; }
    var gekozen = r.filter(function (x) { return toon(x) && !isBeker(x.name); })[0] || r.filter(toon)[0];
    if (!gekozen) return null;
    var alg = (gekozen.rankings || []).filter(function (x) { return x.type === 'generalRanking'; })[0];
    var ploegen = (alg && alg.teams) || [];
    if (!ploegen.length) return null;
    var rijen = ploegen.map(function (p) {
      return { teamId: p.teamId, naam: p.name, plaats: p.position, logo: p.logo, punten: p.points,
        gespeeld: p.matchesPlayed, gewonnen: p.matchesWon, gelijk: p.matchesDrawn, verloren: p.matchesLost,
        doelsaldo: p.goalDifference, wij: p.teamId === teamId };
    }).sort(function (a, b) { return a.plaats - b.plaats; });
    if (!rijen.some(function (x) { return x.wij; })) return null;
    return { reeks: gekozen.name.replace(/^Voetbal : Voetbal Vlaanderen - /, ''), rijen: rijen };
  }

  function wachten(ms) { return new Promise(function (k) { setTimeout(k, ms); }); }

  function haalAlles() {
    var gevonden = [];
    GEMELD = false;
    var keten = laadAdressen();
    PLOEGEN.forEach(function (p) {
      keten = keten.then(function () {
        return vraag(KLASSEMENT_QUERY, p.id).then(function (json) {
          var k = klassementUit(json, p.id);
          if (!k) return;
          return vraag(SEIZOEN_QUERY, p.id).then(seizoenUit, function () { return []; }).then(function (s) {
            gevonden.push({ naam: p.naam, foto: p.foto, klassement: k, seizoen: s });
          });
        }).catch(function () {}).then(function () { return wachten(150); });
      });
    });
    return keten.then(function () { return gevonden; });
  }

  function datum(ms, opties) {
    var o = { timeZone: TZ };
    for (var k in opties) o[k] = opties[k];
    return new Date(ms).toLocaleDateString('nl-BE', o);
  }
  function uur(ms) {
    return new Date(ms).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
  }
  function hoofdletter(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  function logo(src, naam, maat) {
    if (!src) {
      return '<span class="logo-leeg" style="width:' + maat + ';height:' + maat + ';font-size:calc(' + maat + ' * 0.4)">' + esc(naam.slice(0, 1)) + '</span>';
    }
    return '<img class="logo" src="' + esc(src) + '" alt="" style="width:' + maat + ';height:' + maat + '">';
  }
  function kleur(res) { return res === 'W' ? 'w' : res === 'V' ? 'v' : 'g'; }
  function pnaam(naam, src, wij) {
    return '<div class="pnaam">' + logo(src, naam, '10vh') + '<p class="' + (wij ? 'wij' : '') + '">' + esc(naam) + '</p></div>';
  }

  // Enkel de ploegen rond onze plaats, zodat de letters groot kunnen blijven.
  function venster(rijen) {
    if (rijen.length <= RIJEN_ZICHTBAAR) return rijen;
    var i = 0;
    for (var j = 0; j < rijen.length; j++) if (rijen[j].wij) i = j;
    var van = i - Math.floor(RIJEN_ZICHTBAAR / 2) + 1;
    if (van < 0) van = 0;
    if (van > rijen.length - RIJEN_ZICHTBAAR) van = rijen.length - RIJEN_ZICHTBAAR;
    return rijen.slice(van, van + RIJEN_ZICHTBAAR);
  }

  function ploegDia(p) {
    var nu = Date.now();
    var gespeeld = p.seizoen.filter(function (w) { return w.toestand === 'gespeeld'; }).sort(function (a, b) { return b.start - a.start; });
    var laatste = gespeeld[0];
    var vorm = gespeeld.slice(0, VORM_AANTAL).reverse();
    var volgende = p.seizoen.filter(function (w) { return w.toestand === 'gepland' && w.start > nu; }).sort(function (a, b) { return a.start - b.start; })[0];
    var alle = p.klassement.rijen;
    var rijen = venster(alle);

    var h = '<div class="ploeg"><div class="links"><p class="label">Laatste uitslag</p>';
    if (laatste) {
      h += '<div class="laatste"><p class="wanneer">' + esc(hoofdletter(datum(laatste.start, { weekday: 'long', day: 'numeric', month: 'long' }))) + (laatste.beker ? ' · beker' : '') + '</p>' +
        '<div class="duel">' + pnaam(laatste.thuisNaam, laatste.thuisLogo, laatste.eigenThuis) +
        '<p class="score disp num ' + kleur(laatste.resultaat) + '">' + laatste.thuisScore + '-' + laatste.uitScore + '</p>' +
        pnaam(laatste.uitNaam, laatste.uitLogo, !laatste.eigenThuis) + '</div></div>';
    } else {
      h += '<p class="leeg">Nog geen wedstrijd gespeeld.</p>';
    }
    if (vorm.length > 1) {
      h += '<p class="label">Vorm</p><div class="vorm">';
      vorm.forEach(function (w) {
        h += '<span class="blok disp ' + kleur(w.resultaat) + '">' + w.resultaat + '</span>';
      });
      h += '<span class="uitleg">nieuwste rechts</span></div>';
    }
    if (volgende) {
      h += '<div class="volgende"><p class="label">Volgende wedstrijd</p>' +
        '<p class="tegen disp afk">' + esc(volgende.eigenThuis ? volgende.uitNaam : volgende.thuisNaam) + '<span class="waar"> ' + (volgende.eigenThuis ? 'thuis' : 'uit') + '</span></p>' +
        '<p class="moment">' + esc(hoofdletter(datum(volgende.start, { weekday: 'long', day: 'numeric', month: 'long' }))) + ' om ' + esc(uur(volgende.start)) + '</p></div>';
    }
    h += '</div>';

    var wij = alle.filter(function (r) { return r.wij; })[0];
    h += '<div class="rechts"><p class="label">Klassement · ' + wij.plaats + 'e van ' + alle.length + '</p>' +
      '<div class="rij hoofd"><span>#</span><span>Ploeg</span><span class="r">M</span><span class="r">Ptn</span></div>' +
      '<ol class="stand" style="grid-template-rows:repeat(' + rijen.length + ', minmax(0, 1fr))">';
    rijen.forEach(function (r) {
      h += '<li class="rij num' + (r.wij ? ' wij' : '') + '">' +
        '<span class="disp b">' + r.plaats + '</span>' +
        '<span class="naam">' + logo(r.logo, r.naam, '1.3em') + '<span class="afk">' + esc(r.naam) + '</span></span>' +
        '<span class="r">' + r.gespeeld + '</span>' +
        '<span class="r disp b">' + r.punten + '</span></li>';
    });
    h += '</ol></div></div>';
    return h;
  }

  function sponsorBeelden(lijst) {
    return (lijst || SPONSORS).map(function (s) {
      return '<div class="vak"><img src="' + esc(s.beeld) + '" alt="' + esc(s.naam) + '"></div>';
    }).join('');
  }
  function sponsorDia(melding, pagina) {
    var lijst = SPONSOR_PAGINAS[pagina] || SPONSORS;
    // Twee rijen; een onvolledige onderste rij staat in het midden.
    var kolommen = Math.max(1, Math.ceil(lijst.length / 2));
    var rijen = '';
    for (var r = 0; r < lijst.length; r += kolommen) {
      rijen += '<div class="sponsorrij">' + lijst.slice(r, r + kolommen).map(function (s) {
        return '<div class="vak" style="width: ' + (100 / kolommen) + '%"><div><img src="' + esc(s.beeld) + '" alt="' + esc(s.naam) + '"></div></div>';
      }).join('') + '</div>';
    }
    return '<div class="sponsors"><h2 class="disp">Met dank aan onze <span>sponsors</span></h2>' +
      '<div class="rooster">' + rijen + '</div>' +
      '<p class="voet">' + (melding ? 'De uitslagen konden niet opgehaald worden; er wordt opnieuw geprobeerd.' : 'Ook sponsor worden? Spreek ons gerust aan of kijk op kwslinkhout.be/sponsoring') + '</p></div>';
  }

  var el = {
    titel: document.getElementById('titel'), onder: document.getElementById('onder'),
    dag: document.getElementById('dag'), uur: document.getElementById('uur'),
    balk: document.getElementById('balk'), inhoud: document.getElementById('inhoud'), strook: document.getElementById('strook'),
    kop: document.querySelector('.kop')
  };
  // Rollende strook: de logo's twee keer na elkaar, de rol schuift een halve
  // breedte op en begint dan naadloos opnieuw. Ongeveer 4 seconden per logo.
  var rol = el.strook.querySelector('.rol');
  rol.innerHTML = sponsorBeelden() + sponsorBeelden();
  rol.style.animationDuration = Math.max(SPONSORS.length, 4) * 4 + 's';

  function klok() {
    var nu = Date.now();
    el.dag.textContent = hoofdletter(datum(nu, { weekday: 'long', day: 'numeric', month: 'long' }));
    el.uur.textContent = uur(nu);
  }
  klok();
  setInterval(klok, 15000);

  var ploegen = null, mislukt = false, nr = 0, dias = [], timer = null;
  // Welke affiche de volgende keer aan de beurt is; loopt door over de rondes.
  var afficheTeller = 0;
  function welkeAffiche(dia, verbruik) {
    if (!dia || !dia.afficheBeurt) return dia;
    var a = AFFICHES[afficheTeller % AFFICHES.length];
    if (verbruik) afficheTeller++;
    return { affiche: a };
  }
  // Jeugdfoto's zonder klassement, ook om beurten en doorlopend.
  var jeugdTeller = 0, jeugdZonder = [];
  function welkeJeugd(dia, verbruik) {
    if (!dia || !dia.jeugdBeurt || !jeugdZonder.length) return dia;
    var j = jeugdZonder[jeugdTeller % jeugdZonder.length];
    if (verbruik) jeugdTeller++;
    return { fotoVan: j };
  }

  function maakDias() {
    dias = [];
    if (TIJD_WEER > 0) dias.push({ weer: true });
    jeugdZonder = JEUGD.filter(function (j) {
      return !(ploegen || []).some(function (p) { return p.foto === j.foto; });
    });
    (ploegen || []).forEach(function (p, i) {
      if (p.foto && TIJD_FOTO > 0) dias.push({ fotoVan: p });
      dias.push(p);
      // Om de 2 ploegen een pauze: eerst een jeugdfoto, dan affiche of sponsors.
      if ((i + 1) % 2 === 0) voegJeugdToe();
      // Sponsors en affiche nooit op dezelfde plaats: daar gaan de sponsors voor.
      if ((i + 1) % PLOEGEN_PER_SPONSOR === 0) voegSponsorsToe();
      else if (AFFICHES.length && TIJD_AFFICHE !== 0 && (i + 1) % PLOEGEN_PER_AFFICHE === 0) dias.push({ afficheBeurt: true });
    });
    // Afsluiten: sponsors als die minstens 2 ploegen geleden kwamen, anders
    // een affiche, zodat er geen twee sponsorblokken kort na elkaar staan.
    var n = (ploegen || []).length;
    if (n % 2 === 1) voegJeugdToe();
    if (!n || n % PLOEGEN_PER_SPONSOR >= 2 || !AFFICHES.length || TIJD_AFFICHE === 0) {
      if (!dias.length || !isSponsorDia(dias[dias.length - 1])) voegSponsorsToe();
    } else if (n % PLOEGEN_PER_SPONSOR !== 0) {
      dias.push({ afficheBeurt: true });
    }
  }
  function voegJeugdToe() {
    if (jeugdZonder.length && TIJD_FOTO > 0) dias.push({ jeugdBeurt: true });
  }
  function voegSponsorsToe() {
    for (var k = 0; k < SPONSOR_PAGINAS.length; k++) dias.push({ sponsorPagina: k });
  }
  function isSponsorDia(dia) {
    return !!dia && typeof dia.sponsorPagina === 'number';
  }

  function fotoDia(p) {
    return '<div class="fotodia"><div class="beeld"><img src="' + esc(p.foto) + '" alt="Ploegfoto ' + esc(p.naam) + '">' +
      '<p class="naam disp"><span>' + esc(p.naam) + '</span></p></div></div>';
  }

  // Lange ploegnamen kleiner maken tot ze links van het schild passen.
  function pasNaamAan() {
    var n = el.inhoud.querySelector('.fotodia .naam');
    if (!n) return;
    var maat = parseFloat(getComputedStyle(n).fontSize);
    var tekst = n.firstChild;
    for (var i = 0; i < 30 && tekst.offsetWidth > n.clientWidth; i++) {
      maat = maat * 0.94;
      n.style.fontSize = maat + 'px';
    }
  }

  // De ploegfoto van de volgende dia alvast laden, zodat hij meteen verschijnt.
  var voorgeladen = {};
  function laadVooraf(dia) {
    dia = welkeJeugd(welkeAffiche(dia, false), false);
    var src = dia && dia.affiche ? dia.affiche.beeld : dia && dia.fotoVan ? dia.fotoVan.foto : null;
    if (src && !voorgeladen[src]) {
      voorgeladen[src] = true;
      new Image().src = src;
    }
  }

  function toon() {
    if (nieuweVersie) { location.reload(); return; }
    var dia = dias[nr % dias.length];
    // Geen weergegevens: de weerdia overslaan.
    if (dia && dia.weer && !weer && dias.length > 1) { nr = (nr + 1) % dias.length; return toon(); }
    dia = welkeJeugd(welkeAffiche(dia, true), true);
    var isWeer = !!(dia && dia.weer);
    var isFoto = !!(dia && dia.fotoVan);
    var isAffiche = !!(dia && dia.affiche);
    var isSponsor = isSponsorDia(dia);
    var isPloeg = !isFoto && !isAffiche && !isSponsor && !isWeer;
    var p = isFoto ? dia.fotoVan : dia;
    var duur = isWeer ? TIJD_WEER : isFoto ? TIJD_FOTO : isAffiche ? (TIJD_AFFICHE !== null ? TIJD_AFFICHE : dia.affiche.seconden * 1000) : isPloeg ? TIJD_PLOEG : TIJD_SPONSOR;
    el.titel.textContent = isWeer ? 'Het weer in Linkhout' : isFoto || isPloeg ? p.naam : 'Onze sponsors';
    el.onder.textContent = isWeer ? weerNu() : isFoto || isPloeg ? (p.klassement ? p.klassement.reeks : '') : 'Zij maken het mogelijk';
    el.balk.innerHTML = VAST ? '' : '<div style="animation: tv-balk ' + duur + 'ms linear forwards"></div>';
    el.inhoud.innerHTML = isWeer ? weerDia() : isAffiche ? '<div class="affiche"><img src="' + esc(dia.affiche.beeld) + '" alt=""></div>' : isFoto ? fotoDia(p) : isPloeg ? ploegDia(dia) : sponsorDia(mislukt && ploegen.length === 0, isSponsor ? dia.sponsorPagina : 0);
    el.strook.style.display = isPloeg ? '' : 'none';
    if (isFoto) pasNaamAan();
    // Bij de ploegfoto geen kopbalk: de naam staat boven de foto, zo kan die groter.
    el.kop.style.display = isFoto || isAffiche ? 'none' : '';
    laadVooraf(dias[(nr + 1) % dias.length]);
    clearTimeout(timer);
    if (!VAST) timer = setTimeout(function () { nr = (nr + 1) % dias.length; toon(); }, duur);
  }

  // Weerbericht voor Linkhout van Open-Meteo (gratis, geen sleutel, enkel
  // niet-commercieel en met bronvermelding). Lukt het niet, dan wordt de
  // weerdia gewoon overgeslagen.
  var WEER_URL = 'https://api.open-meteo.com/v1/forecast?latitude=50.9678&longitude=5.1374' +
    '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant' +
    '&timezone=Europe%2FBrussels&forecast_days=5';
  var weer = null;
  function haalWeer() {
    return fetch(WEER_URL).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (d && d.current && d.daily && d.daily.time) weer = d;
      toonMorgen();
    }).catch(function () {});
  }

  // WMO-weercode naar soort tekening, korte omschrijving en een zin per dag.
  function weerSoort(c) {
    if (c === 0) return ['zon', 'Zonnig', 'Zonnig en droog'];
    if (c === 1) return ['zonwolk', 'Overwegend zonnig', 'Droog met veel zon'];
    if (c === 2) return ['zonwolk', 'Half bewolkt', 'Droog met zon en wolken'];
    if (c === 3) return ['wolk', 'Bewolkt', 'Grijs en meestal droog'];
    if (c === 45 || c === 48) return ['mist', 'Mist', 'Mistig en grijs'];
    if (c >= 51 && c <= 55) return ['motregen', 'Motregen', 'Bewolkt met wat motregen'];
    if (c === 56 || c === 57 || c === 66 || c === 67) return ['regen', 'IJzel', 'Kans op ijzel, opgelet'];
    if (c === 61) return ['regen', 'Lichte regen', 'Af en toe lichte regen'];
    if (c === 63) return ['regen', 'Regen', 'Perioden met regen'];
    if (c === 65) return ['regen', 'Zware regen', 'Veel en zware regen'];
    if (c === 71) return ['sneeuw', 'Lichte sneeuw', 'Wat lichte sneeuw'];
    if (c === 73 || c === 77) return ['sneeuw', 'Sneeuw', 'Sneeuw'];
    if (c === 75) return ['sneeuw', 'Zware sneeuw', 'Veel sneeuw'];
    if (c === 80) return ['bui', 'Lichte buien', 'Zon en wolken met een bui'];
    if (c === 81) return ['bui', 'Buien', 'Afwisselend zon en buien'];
    if (c === 82) return ['regen', 'Zware buien', 'Zware buien'];
    if (c === 85 || c === 86) return ['sneeuw', 'Sneeuwbuien', 'Sneeuwbuien'];
    if (c === 95) return ['onweer', 'Onweer', 'Onweersbuien'];
    if (c === 96 || c === 99) return ['onweer', 'Onweer met hagel', 'Onweer met hagel'];
    return ['wolk', 'Bewolkt', 'Grijs en meestal droog'];
  }
  // Tekening van 100 x 80: zon achter een wolk met een zacht verloop.
  function weerTekening(soort) {
    var defs = '<defs>' +
      '<linearGradient id="wz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fcd34d"/><stop offset="1" stop-color="#f59e0b"/></linearGradient>' +
      '<linearGradient id="ww" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e2e8f0"/></linearGradient>' +
      '<linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a5b4c8"/><stop offset="1" stop-color="#7b8ba3"/></linearGradient>' +
      '<linearGradient id="wd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8191a8"/><stop offset="1" stop-color="#5b6b84"/></linearGradient>' +
      '</defs>';
    function zon(cx, cy, r) {
      var h = '<g stroke="#fbbf24" stroke-width="3.2" stroke-linecap="round">';
      for (var i = 0; i < 8; i++) {
        var a = i * Math.PI / 4 - Math.PI / 2;
        h += '<line x1="' + (cx + Math.cos(a) * (r + 5)).toFixed(1) + '" y1="' + (cy + Math.sin(a) * (r + 5)).toFixed(1) +
          '" x2="' + (cx + Math.cos(a) * (r + 11)).toFixed(1) + '" y2="' + (cy + Math.sin(a) * (r + 11)).toFixed(1) + '"/>';
      }
      return h + '</g><circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="url(#wz)"/>';
    }
    function wolk(dx, dy, schaal, vulling) {
      return '<path transform="translate(' + dx + ' ' + dy + ') scale(' + schaal + ')" fill="' + vulling + '" ' +
        'd="M22 60 H74 A13 13 0 0 0 75 34 A19 19 0 0 0 39 29 A15 15 0 0 0 22 60 Z"/>';
    }
    function druppels(n) {
      var h = '<g fill="#60a5fa">';
      for (var i = 0; i < n; i++) {
        var x = 40 + i * 10 - (n - 2) * 5, y = 66 + (i % 2) * 5;
        h += '<path d="M' + x + ' ' + (y - 6) + ' C' + (x + 3) + ' ' + (y - 1) + ' ' + (x + 4) + ' ' + (y + 1) + ' ' + (x + 4) + ' ' + (y + 3) +
          ' A4 4 0 0 1 ' + (x - 4) + ' ' + (y + 3) + ' C' + (x - 4) + ' ' + (y + 1) + ' ' + (x - 3) + ' ' + (y - 1) + ' ' + x + ' ' + (y - 6) + ' Z"/>';
      }
      return h + '</g>';
    }
    var b = '';
    if (soort === 'zon') b = zon(50, 38, 16);
    else if (soort === 'zonwolk') b = zon(36, 28, 13) + wolk(8, 4, 1, 'url(#ww)');
    else if (soort === 'wolk') b = wolk(-4, -2, 1.05, 'url(#wg)') + wolk(8, 6, 1, 'url(#ww)');
    else if (soort === 'mist') b = wolk(4, -6, 1, 'url(#wg)') + '<g stroke="#94a3b8" stroke-width="4" stroke-linecap="round"><line x1="22" y1="62" x2="78" y2="62"/><line x1="30" y1="72" x2="86" y2="72"/></g>';
    else if (soort === 'motregen') b = wolk(-2, -8, 1, 'url(#wg)') + wolk(8, -2, 1, 'url(#ww)') + druppels(2);
    else if (soort === 'bui') b = zon(34, 22, 12) + wolk(0, -6, 1, 'url(#wg)') + wolk(8, -2, 1, 'url(#wd)') + druppels(2);
    else if (soort === 'regen') b = wolk(-4, -10, 1, 'url(#wg)') + wolk(6, -4, 1, 'url(#wd)') + druppels(3);
    else if (soort === 'sneeuw') b = wolk(-2, -8, 1, 'url(#wg)') + wolk(8, -2, 1, 'url(#ww)') +
      '<g fill="#fff" stroke="#93c5fd" stroke-width="1.5"><circle cx="38" cy="68" r="3.4"/><circle cx="52" cy="74" r="3.4"/><circle cx="66" cy="68" r="3.4"/></g>';
    else if (soort === 'onweer') b = wolk(-4, -10, 1, 'url(#wg)') + wolk(6, -4, 1, 'url(#wd)') + '<polygon points="54,54 42,70 50,70 45,80 62,63 54,63 59,54" fill="#facc15"/>';
    return '<svg viewBox="0 0 100 80" aria-hidden="true">' + defs + b + '</svg>';
  }
  var DRUPPEL = '<svg viewBox="0 0 10 14" aria-hidden="true"><path d="M5 0 C8 5 10 7 10 9 A5 5 0 0 1 0 9 C0 7 2 5 5 0 Z" fill="#6b7280"/></svg>';
  var WINDRICHTING = ['N', 'NO', 'O', 'ZO', 'Z', 'ZW', 'W', 'NW'];
  function beaufort(kmu) {
    var grenzen = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
    for (var i = 0; i < grenzen.length; i++) if (kmu < grenzen[i]) return i;
    return 12;
  }
  function graden(t) { return Math.round(t) + '°'; }
  function weerDia() {
    var d = weer.daily;
    var h = '<div class="weer"><div class="dagen">';
    for (var i = 0; i < d.time.length && i < 5; i++) {
      var ms = Date.parse(d.time[i] + 'T12:00:00Z');
      var naam = i === 0 ? 'Vandaag' : datum(ms, { weekday: 'short' }).replace('.', '');
      var soort = weerSoort(d.weather_code[i]);
      var kans = d.precipitation_probability_max ? d.precipitation_probability_max[i] : null;
      var richting = d.wind_direction_10m_dominant ? WINDRICHTING[Math.round(d.wind_direction_10m_dominant[i] / 45) % 8] : '';
      var bft = d.wind_speed_10m_max ? beaufort(d.wind_speed_10m_max[i]) : null;
      var stoot = d.wind_gusts_10m_max ? Math.round(d.wind_gusts_10m_max[i]) : 0;
      var zin = soort[2] + (stoot >= 50 ? ', rukwinden tot ' + stoot + ' km/u' : '');
      h += '<div class="dg' + (i === 0 ? ' vandaag' : '') + '">' +
        '<p class="dnaam disp">' + esc(naam) + '</p>' +
        '<p class="ddatum">' + esc(datum(ms, { day: 'numeric', month: 'long' })) + '</p>' +
        weerTekening(soort[0]) +
        '<p class="temps disp num"><span class="min">' + graden(d.temperature_2m_min[i]) + '</span><span class="sep"></span><span class="max">' + graden(d.temperature_2m_max[i]) + '</span></p>' +
        '<p class="info">' + (kans === null ? '' : DRUPPEL + kans + '%') +
        (bft === null ? '' : '<span class="wind">' + richting + ' ' + bft + ' Bft</span>') + '</p>' +
        '<p class="zin">' + esc(zin) + '</p></div>';
    }
    return h + '</div><p class="bron">Weergegevens: Open-Meteo.com</p></div>';
  }
  // Klein in de kopbalk, naast de klok: het weer van morgen.
  function toonMorgen() {
    var vak = document.getElementById('morgen');
    var d = weer && weer.daily;
    if (!d || d.time.length < 2) { vak.style.display = 'none'; return; }
    vak.innerHTML = weerTekening(weerSoort(d.weather_code[1])[0]) +
      '<p><span class="mdag">Morgen</span><span class="mtemp disp num"><span class="min">' + graden(d.temperature_2m_min[1]) +
      '</span><span class="sep">|</span><span class="max">' + graden(d.temperature_2m_max[1]) + '</span></span></p>';
    vak.style.display = '';
  }
  function weerNu() {
    var c = weer.current;
    return 'Nu ' + graden(c.temperature_2m) + ', ' + weerSoort(c.weather_code)[1].toLowerCase() +
      ', voelt aan als ' + graden(c.apparent_temperature) + ' · bijgewerkt om ' + String(c.time).slice(11, 16);
  }

  function laad() {
    haalWeer();
    haalAlles().then(function (lijst) {
      var eerste = ploegen === null;
      if (lijst.length) { ploegen = lijst; mislukt = false; }
      else { mislukt = true; ploegen = ploegen || []; }
      maakDias();
      if (eerste) nr = STARTDIA % dias.length;
      if (nr >= dias.length) nr = 0;
      if (eerste) toon();
    });
  }
  laad();
  setInterval(laad, VERVERS_MS);
  setTimeout(function () { location.reload(); }, HERLAAD_MS);
})();
`;

function pagina(): string {
  const html = paginaZonderVersie();
  // Vingerafdruk van de pagina: verandert enkel als het tv-scherm zelf
  // verandert, niet bij elke deploy van de rest van de site.
  const versie = createHash("sha1").update(html).digest("hex").slice(0, 12);
  return html.replace("__VERSIE_HIER__", versie);
}

function paginaZonderVersie(): string {
  const json = (x: unknown) => JSON.stringify(x).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Uitslagen en sponsors</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;700;800&family=Inter:wght@400;600;700;800&display=swap">
<style>${STIJL}</style>
</head>
<body>
<main id="scherm">
  <header class="kop">
    <div class="embleem"><img src="/images/tv/schild-kws-360.png" alt="KWS Linkhout"></div>
    <div class="tekst">
      <p id="titel" class="titel disp afk">Onze sponsors</p>
      <p id="onder" class="onder afk">Zij maken het mogelijk</p>
    </div>
    <div id="morgen" class="morgen" style="display:none"></div>
    <p class="klok"><span id="uur" class="uur disp num"></span><span id="dag" class="dag"></span></p>
  </header>
  <div id="balk" class="balk"></div>
  <div id="inhoud"><div class="wacht">De uitslagen worden opgehaald...</div></div>
  <div id="strook" class="strook" style="display:none"><div class="oproep"><b class="disp">Ook sponsor worden?</b><span>kwslinkhout.be/sponsoring</span></div><div class="venster"><div class="rol"></div></div></div>
</main>
<script>window.__PLOEGEN = ${json(PLOEGEN)}; window.__SPONSORS = ${json(SPONSORS.filter((s) => !NIET_OP_TV.includes(s.naam)))}; window.__AFFICHES = ${json(AFFICHES)}; window.__EXTRA_TV = ${json(EXTRA_TV)}; window.__JEUGD = ${json(JEUGD)}; window.__VERSIE = "__VERSIE_HIER__";</script>
<script>${SCRIPT}</script>
</body>
</html>`;
}

export function GET() {
  return new Response(pagina(), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
      "Cache-Control": "public, max-age=0, s-maxage=3600",
    },
  });
}
