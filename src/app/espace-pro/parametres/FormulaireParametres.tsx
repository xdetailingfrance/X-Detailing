"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Carte, Rubrique } from "@/components/pro/ui";

/** Ce que le compte peut changer lui-même. */
export default function FormulaireParametres({
  nom: nomInitial,
  email,
  notificationsEmail: notificationsInitiales,
  emailFacturation: facturationInitiale,
}: {
  nom: string;
  email: string;
  notificationsEmail: boolean;
  emailFacturation: string | null;
}) {
  const router = useRouter();
  const [nom, setNom] = useState(nomInitial);
  const [notifications, setNotifications] = useState(notificationsInitiales);
  const [emailFacturation, setEmailFacturation] = useState(facturationInitiale ?? "");
  const [ancien, setAncien] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function envoyer(charge: Record<string, unknown>, confirmation: string) {
    setOccupe(true);
    setMessage(null);
    setSucces(null);
    const reponse = await fetch("/api/pro/parametres", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(charge),
    });
    setOccupe(false);
    if (!reponse.ok) {
      const donnees = await reponse.json().catch(() => null);
      setMessage(donnees?.error ?? "Enregistrement impossible.");
      return false;
    }
    setSucces(confirmation);
    router.refresh();
    return true;
  }

  return (
    <>
      <Rubrique titre="Mon compte" aide={email}>
        <Carte className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <label className="flex flex-col gap-1 text-sm">
              Nom affiché
              <input className="bo-champ" value={nom} onChange={(e) => setNom(e.target.value)} />
            </label>
            <button
              type="button"
              onClick={() => envoyer({ nom }, "Nom enregistré.")}
              disabled={occupe}
              className="bo-bouton"
            >
              Enregistrer
            </button>
          </div>

          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={notifications}
              onChange={(e) => {
                setNotifications(e.target.checked);
                envoyer(
                  { notificationsEmail: e.target.checked },
                  e.target.checked ? "Vous recevrez nos e-mails." : "E-mails désactivés pour ce compte."
                );
              }}
              className="mt-1"
            />
            <span>
              Recevoir les e-mails de X Detailing
              <span className="block text-xs text-[var(--muted)]">
                Confirmations, rappels de la veille, factures et relances. Elles restent visibles dans l&apos;espace même
                sans e-mail.
              </span>
            </span>
          </label>

          {facturationInitiale !== null && (
            <div className="grid gap-3 border-t border-[var(--border)] pt-4 sm:grid-cols-[1fr_auto] sm:items-end">
              <label className="flex flex-col gap-1 text-sm">
                Adresse de facturation de la société
                <input
                  type="email"
                  className="bo-champ"
                  value={emailFacturation}
                  onChange={(e) => setEmailFacturation(e.target.value)}
                  placeholder="comptabilite@societe.fr"
                />
                <span className="text-xs text-[var(--muted)]">C&apos;est là que partent les factures et les relevés.</span>
              </label>
              <button
                type="button"
                onClick={() => envoyer({ emailFacturation }, "Adresse de facturation enregistrée.")}
                disabled={occupe}
                className="bo-bouton"
              >
                Enregistrer
              </button>
            </div>
          )}
        </Carte>
      </Rubrique>

      <Rubrique titre="Mot de passe">
        <Carte className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              Mot de passe actuel
              <input
                type="password"
                className="bo-champ"
                value={ancien}
                onChange={(e) => setAncien(e.target.value)}
                autoComplete="current-password"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Nouveau mot de passe
              <input
                type="password"
                className="bo-champ"
                value={nouveau}
                onChange={(e) => setNouveau(e.target.value)}
                autoComplete="new-password"
              />
              <span className="text-xs text-[var(--muted)]">Dix caractères au minimum.</span>
            </label>
          </div>
          <button
            type="button"
            onClick={async () => {
              const ok = await envoyer(
                { ancienMotDePasse: ancien, motDePasse: nouveau },
                "Mot de passe changé."
              );
              if (ok) {
                setAncien("");
                setNouveau("");
              }
            }}
            disabled={!ancien || nouveau.length < 10 || occupe}
            className="w-fit rounded-full bg-[var(--accent-2)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
          >
            Changer le mot de passe
          </button>
        </Carte>
      </Rubrique>

      {message && <p className="text-sm text-[var(--danger)]">{message}</p>}
      {succes && <p className="text-sm text-[var(--success)]">{succes}</p>}
    </>
  );
}
