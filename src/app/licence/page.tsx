import type { Metadata } from "next";
import Vitrine from "@/components/vitrine/Vitrine";
import { BOUTON_PLEIN, HeroPage } from "@/components/vitrine/blocs";
import { CartonFormulaire, EnTeteFormulaire } from "@/components/vitrine/champs";
import { db } from "@/lib/db";
import CandidatureLicencie from "./CandidatureLicencie";

// Hors des moteurs de recherche tant que X Detailing n'a pas lancé son
// recrutement : l'application et un lien envoyé y mènent.
export const metadata: Metadata = { title: "Rejoindre le réseau X Detailing", description: "Candidature pour devenir licencié X Detailing dans votre secteur.", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function PageLicence() {
  const ouverts = await db.secteur.findMany({ where: { reseau: true, licencieId: null }, select: { nom: true }, orderBy: { nom: "asc" } });
  return (
    <Vitrine page="pro">
      <HeroPage
        ariane="Réseau"
        surtitre="RÉSEAU X DETAILING"
        titre={<>Devenez licencié <span className="shine">dans votre secteur</span></>}
        texte="Un secteur, un seul licencié. Les demandes de vos communes arrivent directement chez vous, et le client vous paie directement."
        actions={<a className="btn" href="#dossier" style={BOUTON_PLEIN}>Envoyer ma candidature</a>}
      />
      <section style={{ padding: "20px clamp(20px,4vw,48px) 96px" }}>
        <div style={{ maxWidth: "820px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "24px" }}>
          {ouverts.length > 0 && (
            <p style={{ margin: 0, fontSize: "16px", lineHeight: 1.6, color: "#4A4458" }}>
              <strong style={{ color: "#0B0912" }}>Secteurs ouverts :</strong> {ouverts.map((s) => s.nom).join(", ")}.
            </p>
          )}
          <CartonFormulaire id="dossier">
            <EnTeteFormulaire titre="Votre dossier" texte="Il n'ouvre pas de compte et ne vous engage à rien. X Detailing le lit, puis vous rappelle." />
            <CandidatureLicencie />
          </CartonFormulaire>
        </div>
      </section>
    </Vitrine>
  );
}
