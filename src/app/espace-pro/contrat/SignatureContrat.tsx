"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import SignaturePad from "@/components/SignaturePad";
import { Carte } from "@/components/pro/ui";

/**
 * Signature tactile du contrat par le responsable.
 *
 * Elle formalise, elle ne débloque rien : la réservation fonctionnait déjà.
 * C'est pourquoi ce bloc est en bas de page et non devant la porte.
 */
export default function SignatureContrat({ version }: { version: number }) {
  const router = useRouter();
  const [signataire, setSignataire] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const nomValide = signataire.trim().length >= 3;

  async function signer(signature: string) {
    if (!nomValide || occupe) return;
    setOccupe(true);
    setMessage(null);
    const reponse = await fetch("/api/pro/contrat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ signataire, signature }),
    });
    setOccupe(false);
    if (!reponse.ok) {
      const donnees = await reponse.json().catch(() => null);
      setMessage(donnees?.error ?? "La signature n'a pas pu être enregistrée.");
      return;
    }
    router.refresh();
  }

  return (
    <Carte className="flex flex-col gap-4">
      <p className="text-sm text-[var(--muted)]">
        En signant, vous acceptez la version {version} du contrat et sa grille de prix, telles qu&apos;affichées
        ci-dessus.
      </p>
      <label className="flex flex-col gap-1 text-sm">
        Nom et fonction du signataire
        <input
          className="bo-champ"
          value={signataire}
          onChange={(e) => setSignataire(e.target.value)}
          placeholder="Prénom Nom, gérant"
        />
      </label>
      {/* Le pavé reste inerte tant que le nom manque : une signature sans
          signataire identifié ne vaut rien. */}
      <SignaturePad label="Signer le contrat" onValider={signer} disabled={!nomValide || occupe} />
      {!nomValide && <p className="text-xs text-[var(--muted)]">Indiquez d&apos;abord le nom du signataire.</p>}
      {message && <p className="text-sm text-[var(--danger)]">{message}</p>}
    </Carte>
  );
}
