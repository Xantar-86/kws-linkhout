import { Metadata } from "next";
import { ogVoor } from "@/lib/seo";
import { KAMPEN_OOK_PUBLIEK, getMutualiteitSecties } from "@/lib/mutualiteit";
import { DocumentenMutualiteitView } from "./View";

export const metadata: Metadata = {
  title: "Attest voor de mutualiteit",
  alternates: { canonical: "/documenten-mutualiteit" },
  openGraph: ogVoor("/documenten-mutualiteit"),
  description:
    "Download hier de formulieren voor je mutualiteit voor terugbetaling van voetbalgerelateerde kosten.",
};

export default async function DocumentenMutualiteitPage() {
  // Een kamp met online inschrijvingen hoort in Mijn KWS, voor wie meedeed.
  // Voorlopig staat het ook nog hier, zie KAMPEN_OOK_PUBLIEK.
  const secties = (await getMutualiteitSecties()).filter((s) => !s.kamp || KAMPEN_OOK_PUBLIEK);
  return <DocumentenMutualiteitView secties={secties} />;
}
