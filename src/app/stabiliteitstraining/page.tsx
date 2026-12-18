import { huidigeSpeler } from "@/lib/stabiliteit/sessie";
import { ploegVan } from "@/lib/stabiliteit/ploeg";
import { klassementPloeg, trainingVan } from "@/lib/stabiliteit/voortgang";
import { Aanmelden, Akkoord, GeenPloeg } from "./Schermen";
import { Training } from "./Training";
import { afmelden, kiesPloeg, timerStart, vinkActie, zetKlassement } from "./acties";

export default async function Stabiliteitstraining() {
  const s = await huidigeSpeler();
  if (!s) return <Aanmelden />;
  if (!s.akkoord) return <Akkoord voornaam={s.voornaam} opnieuw={s.akkoordVersie > 0} />;
  const { huidig, keuzes } = await ploegVan(s);
  if (!huidig) return <GeenPloeg voornaam={s.voornaam} afmelden={afmelden} />;
  const [t, klassement] = await Promise.all([trainingVan(s.id, huidig.id), klassementPloeg(huidig.id, { ik: s.id })]);
  return (
    <Training
      voornaam={s.voornaam}
      ploeg={huidig.kort}
      keuzes={keuzes.length > 1 ? keuzes.map((p) => ({ id: p.id, kort: p.kort, gekozen: p.id === huidig.id })) : []}
      datum={t.datum}
      schema={t.schema}
      vinkjesStart={t.vinkjes}
      dagen={t.dagen}
      klassement={klassement}
      ikId={s.id}
      inKlassementStart={s.klassement}
      onVink={vinkActie}
      onTimer={timerStart}
      onPloeg={kiesPloeg}
      onAfmelden={afmelden}
      onKlassement={zetKlassement}
    />
  );
}
