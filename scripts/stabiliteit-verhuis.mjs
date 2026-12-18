// Historiek van de oude stabiliteitsapp (apps/kracht-app, Neon) overzetten
// naar de stab_-tabellen in Supabase.
//
// Stap 1 (in apps/kracht-app): de oude gegevens als JSON wegschrijven.
// Stap 2 (hier):
//   node --env-file=.env.local scripts/stabiliteit-verhuis.mjs <export.json> <verslag.txt>          proefdraai
//   node --env-file=.env.local scripts/stabiliteit-verhuis.mjs <export.json> <verslag.txt> --echt   schrijft weg
//
// Spelers worden op volledige naam gekoppeld aan het dossier (jeugd_spelers).
// Wie niet of dubbel past, komt in het verslag en wordt overgeslagen. Het
// verslag bevat namen: bewaar het niet in de repo.
import fs from "node:fs";
import { randomBytes, scryptSync } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const [bron, verslagPad] = process.argv.slice(2);
const echt = process.argv.includes("--echt");
if (!bron || !verslagPad) {
  console.error("Gebruik: node --env-file=.env.local scripts/stabiliteit-verhuis.mjs <export.json> <verslag.txt> [--echt]");
  process.exit(1);
}
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const { spelers, dagen, vinkjes } = JSON.parse(fs.readFileSync(bron, "utf8"));
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const pinOpslag = (pin) => {
  const zout = randomBytes(16);
  return `scrypt$${zout.toString("hex")}$${scryptSync(pin, zout, 32).toString("hex")}`;
};
const verjaardagPin = (g) => (g?.match(/^\d{4}-(\d{2})-(\d{2})/) ? `${g.slice(8, 10)}${g.slice(5, 7)}` : null);

const { data: dossier, error: e1 } = await db.from("jeugd_spelers").select("id, voornaam, achternaam, geboortedatum, ploegen, actief").range(0, 4999);
if (e1) throw e1;
const { data: ploegen } = await db.from("jeugd_ploegen").select("id, kort");
const kortVan = new Map(ploegen.map((p) => [p.id, p.kort]));
const { data: blokken } = await db.from("stab_blokken").select("id, titel").is("ploeg_id", null).eq("actief", true);
const { data: oefeningen } = await db.from("stab_oefeningen").select("id, blok_id, naam, volgorde").is("ploeg_id", null).eq("actief", true);
const oefSleutel = new Map();
for (const o of oefeningen) {
  const b = blokken.find((x) => x.id === o.blok_id);
  oefSleutel.set(`${b.titel}|${o.naam}|${o.volgorde}`, o.id);
}

const lijnen = [];
const koppeling = new Map(); // oud id -> { id, ploeg }
for (const s of spelers) {
  const kandidaten = dossier.filter((d) => norm(`${d.voornaam} ${d.achternaam ?? ""}`) === norm(s.naam));
  const actief = kandidaten.filter((d) => d.actief);
  const keuze = (actief.length ? actief : kandidaten);
  const aantalDagen = dagen.filter((d) => d.gebruiker_id === s.id && d.gedaan > 0).length;
  if (keuze.length !== 1) {
    lijnen.push(`NIET GEKOPPELD (${keuze.length ? "dubbel" : "niet gevonden"}): ${s.naam} [oude ploeg ${s.ploeg}, ${aantalDagen} trainingsdagen]`);
    continue;
  }
  const d = keuze[0];
  const ploeg = (d.ploegen ?? []).map((p) => kortVan.get(p)).filter(Boolean).join(", ");
  koppeling.set(s.id, { id: d.id, ploeg: d.ploegen?.[0] ?? null, d });
  lijnen.push(`ok: ${s.naam} -> ${ploeg}${d.actief ? "" : " (niet meer actief)"} [${aantalDagen} trainingsdagen]`);
}

const rijDagen = dagen.filter((d) => koppeling.has(d.gebruiker_id)).map((d) => ({
  speler_id: koppeling.get(d.gebruiker_id).id,
  datum: d.datum,
  ploeg_id: koppeling.get(d.gebruiker_id).ploeg,
  gedaan: d.gedaan,
  totaal: d.totaal,
}));
const zonderOef = new Set();
const rijVinkjes = [];
for (const v of vinkjes) {
  if (!koppeling.has(v.gebruiker_id)) continue;
  const oid = oefSleutel.get(`${v.blok}|${v.oef}|${v.ov}`);
  if (!oid) {
    zonderOef.add(`${v.blok} / ${v.oef}`);
    continue;
  }
  rijVinkjes.push({ speler_id: koppeling.get(v.gebruiker_id).id, datum: v.datum, oefening_id: oid, ronde: v.ronde, tijd: v.tijd });
}
const rijSpelers = [];
for (const s of spelers) {
  const k = koppeling.get(s.id);
  if (!k) continue;
  const eigenPin = s.pincode && s.pincode !== verjaardagPin(k.d.geboortedatum);
  if (!eigenPin && !(s.akkoord_versie >= 1)) continue;
  rijSpelers.push({
    speler_id: k.id,
    ...(eigenPin ? { pincode: pinOpslag(s.pincode) } : {}),
    ...(s.akkoord_versie >= 1 ? { akkoord: s.akkoord, akkoord_versie: 1 } : {}),
  });
}

lijnen.push("");
lijnen.push(`Gekoppeld: ${koppeling.size} van ${spelers.length} spelers`);
lijnen.push(`Over te zetten: ${rijDagen.length} dagen, ${rijVinkjes.length} vinkjes, ${rijSpelers.length} spelers met akkoord of eigen pincode`);
lijnen.push(`Eigen pincode (niet de verjaardag): ${rijSpelers.filter((r) => r.pincode).length}`);
if (zonderOef.size) lijnen.push(`Oefeningen niet gevonden in het clubschema: ${[...zonderOef].join("; ")}`);
fs.writeFileSync(verslagPad, lijnen.join("\n"));

const telling = {
  spelers: spelers.length,
  gekoppeld: koppeling.size,
  niet: spelers.length - koppeling.size,
  dagen: rijDagen.length,
  vinkjes: rijVinkjes.length,
  stabSpelers: rijSpelers.length,
  eigenPin: rijSpelers.filter((r) => r.pincode).length,
  oefeningenOnbekend: zonderOef.size,
};
console.log(JSON.stringify(telling));

if (echt) {
  // Spelers met eigen pincode of akkoord: elk apart, zodat andere kolommen blijven.
  for (const r of rijSpelers) {
    const { error } = await db.from("stab_spelers").upsert(r, { onConflict: "speler_id" });
    if (error) throw error;
  }
  for (let i = 0; i < rijDagen.length; i += 500) {
    const { error } = await db.from("stab_dagen").upsert(rijDagen.slice(i, i + 500), { onConflict: "speler_id,datum", ignoreDuplicates: true });
    if (error) throw error;
  }
  for (let i = 0; i < rijVinkjes.length; i += 500) {
    const { error } = await db.from("stab_vinkjes").upsert(rijVinkjes.slice(i, i + 500), { onConflict: "speler_id,datum,oefening_id,ronde", ignoreDuplicates: true });
    if (error) throw error;
  }
  console.log("Weggeschreven.");
} else {
  console.log("Proefdraai: niets weggeschreven.");
}
