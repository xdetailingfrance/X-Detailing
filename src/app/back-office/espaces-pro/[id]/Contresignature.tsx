"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import SignaturePad from "@/components/SignaturePad";

/**
 * La signature de X Detailing sur le contrat du client.
 *
 * Elle ne conditionne rien — le contrat permettait déjà de réserver. Ce
 * qu'elle produit, c'est l'exemplaire signé des deux côtés, celui qu'on
 * remet et qu'on archive. Tant qu'elle manque, le PDF le dit.
 */
export default function Contresignature({
  contratId,
  version,
  signeParLeClient,
}: {
  contratId: string;
  version: number;
  signeParLeClient: boolean;
}) {
  const router = useRouter();
  const [signataire, setSignataire] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const nomValide = signataire.trim().length >= 3;

  async function contresigner(signature: string) {
    if (!nomValide || occupe) return;
    setOccupe(true);
    setMessage(null);
    const reponse = await fetch(`/api/contrats/${contratId}/contresigner`, {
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
    <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4">
      <div>
        <p className="text-sm font-medium">Contresigner la version {version}</p>
        <p className="text-xs text-[var(--muted)]">
          {signeParLeClient
            ? "Le client a signé. Votre signature achève le contrat : il sera prévenu et pourra télécharger l'exemplaire signé."
            : "Vous pouvez signer avant le client. Le contrat ne sera complet qu'une fois sa signature apposée."}
        </p>
      </div>
      <label className="flex max-w-sm flex-col gap-1 text-sm">
        Nom et fonction du signataire
        <input
          className="bo-champ"
          value={signataire}
          onChange={(e) => setSignataire(e.target.value)}
          placeholder="Prénom Nom, président"
        />
      </label>
      <SignaturePad label="Contresigner" onValider={contresigner} disabled={!nomValide || occupe} />
      {!nomValide && <p className="text-xs text-[var(--muted)]">Indiquez d&apos;abord le nom du signataire.</p>}
      {message && <p className="text-sm text-[var(--danger)]">{message}</p>}
    </div>
  );
}
