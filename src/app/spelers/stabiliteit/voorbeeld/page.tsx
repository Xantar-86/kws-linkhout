import Link from "next/link";
import { magPloeg, vereisGebruiker } from "@/lib/jeugd/toegang";
import { zichtbarePloegen } from "@/lib/jeugd/gegevens";
import { schema } from "@/lib/stabiliteit/schema";
import { klassementPloeg, vandaag } from "@/lib/stabiliteit/voortgang";
import { Training } from "@/app/stabiliteitstraining/Training";

export const metadata = { title: "Stabiliteitstraining: voorbeeld" };

/**
 * Wat de spelers van een ploeg zien, in een gsm-kader. Niets wordt bewaard:
 * de trainer kan alles uitproberen, ook de timer en de stap-voor-stapmodus.
 */
export default async function Voorbeeld({ searchParams }: { searchParams: Promise<{ ploeg?: string }> }) {
  const ik = await vereisGebruiker();
  const { ploeg: ploegId } = await searchParams;
  const ploegen = await zichtbarePloegen(ik);
  const ploeg = ploegen.find((p) => p.id === ploegId) ?? ploegen[0];
  if (!ploeg || !magPloeg(ik, ploeg.id)) {
    return <p className="text-inkt-700">Geen toegang tot deze ploeg.</p>;
  }
  const [s, klassement] = await Promise.all([schema(ploeg.id), klassementPloeg(ploeg.id)]);
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <Link href={`/spelers/stabiliteit?ploeg=${ploeg.id}&tab=oefeningen`} className="text-sm text-inkt-600 hover:text-inkt-900">
          ← Stabiliteitstraining {ploeg.kort}
        </Link>
        <h1 className="font-display text-3xl font-bold uppercase">Zo zien je spelers het</h1>
        <p className="text-sm text-inkt-700">Probeer gerust alles uit: afvinken, de timer en Start training. In dit voorbeeld wordt niets bewaard.</p>
      </div>
      <div className="mx-auto w-full max-w-[400px] rounded-[48px] bg-inkt-900 p-3 shadow-2xl ring-1 ring-black/10">
        {/* transform maakt van dit kader het vlak voor de vaste lagen (timer, stap voor stap). */}
        <div className="relative h-[780px] overflow-hidden rounded-[38px] bg-inkt-950 text-white [color-scheme:dark] [transform:translateZ(0)]">
          <div className="h-full overflow-y-auto overflow-x-hidden">
            <Training voornaam="Speler" ploeg={ploeg.kort} keuzes={[]} datum={vandaag()} schema={s} vinkjesStart={[]} dagen={[]} klassement={klassement} voorbeeld />
          </div>
        </div>
      </div>
    </div>
  );
}
