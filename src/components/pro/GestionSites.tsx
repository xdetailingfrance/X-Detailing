"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Les sites d'intervention d'une société.
 *
 * Le même composant sert des deux côtés : la direction l'ouvre sur
 * `/api/entreprises/<id>/sites`, la société sur `/api/pro/sites`. Seule
 * l'URL de base change, parce que seul le contrôle d'accès change — les
 * gestes, eux, sont les mêmes, et les dupliquer ferait diverger les deux
 * écrans à la première retouche.
 */
export type Site = {
  id: string;
  libelle: string | null;
  adresse: string;
  ville: string;
  codePostal: string | null;
  contactSurPlace: string | null;
  instructions: string | null;
};

type Brouillon = {
  libelle: string;
  adresse: string;
  ville: string;
  codePostal: string;
  contactSurPlace: string;
  instructions: string;
};

const VIDE: Brouillon = {
  libelle: "",
  adresse: "",
  ville: "",
  codePostal: "",
  contactSurPlace: "",
  instructions: "",
};

const depuis = (site: Site): Brouillon => ({
  libelle: site.libelle ?? "",
  adresse: site.adresse,
  ville: site.ville,
  codePostal: site.codePostal ?? "",
  contactSurPlace: site.contactSurPlace ?? "",
  instructions: site.instructions ?? "",
});

export default function GestionSites({
  sites,
  base,
  lectureSeule = false,
}: {
  sites: Site[];
  base: string;
  lectureSeule?: boolean;
}) {
  const router = useRouter();
  const [brouillon, setBrouillon] = useState<Brouillon>(VIDE);
  const [edite, setEdite] = useState<string | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  const champ = (cle: keyof Brouillon) => ({
    value: brouillon[cle],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setBrouillon((b) => ({ ...b, [cle]: e.target.value })),
  });

  function fermer() {
    setOuvert(false);
    setEdite(null);
    setBrouillon(VIDE);
    setMessage(null);
  }

  async function enregistrer() {
    if (occupe) return;
    setOccupe(true);
    setMessage(null);
    const reponse = await fetch(edite ? `${base}/${edite}` : base, {
      method: edite ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(brouillon),
    });
    setOccupe(false);
    if (!reponse.ok) {
      const donnees = await reponse.json().catch(() => null);
      setMessage(donnees?.error ?? "Enregistrement impossible.");
      return;
    }
    fermer();
    router.refresh();
  }

  async function retirer(site: Site) {
    if (occupe) return;
    const nom = site.libelle || `${site.adresse}, ${site.ville}`;
    if (!window.confirm(`Retirer le site « ${nom} » ?\n\nLes rendez-vous déjà passés sur ce site restent dans l'historique.`)) {
      return;
    }
    setOccupe(true);
    const reponse = await fetch(`${base}/${site.id}`, { method: "DELETE" });
    setOccupe(false);
    if (!reponse.ok) {
      const donnees = await reponse.json().catch(() => null);
      window.alert(donnees?.error ?? "Retrait impossible.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      {sites.length === 0 && (
        <p className="text-sm text-[var(--muted)]">
          Aucun site d&apos;intervention. Ajoutez-en un pour pouvoir réserver.
        </p>
      )}

      {sites.map((site) => (
        <div
          key={site.id}
          className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[var(--border)] px-4 py-3"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium">{site.libelle || site.ville}</p>
            <p className="text-sm text-[var(--muted)]">
              {site.adresse}
              {site.codePostal ? `, ${site.codePostal}` : ""} {site.ville}
            </p>
            {site.contactSurPlace && (
              <p className="text-xs text-[var(--muted)]">Contact sur place : {site.contactSurPlace}</p>
            )}
            {site.instructions && <p className="text-xs text-[var(--muted)]">{site.instructions}</p>}
          </div>
          {!lectureSeule && (
            <div className="flex shrink-0 gap-2 text-sm">
              <button
                type="button"
                onClick={() => {
                  setEdite(site.id);
                  setBrouillon(depuis(site));
                  setOuvert(true);
                  setMessage(null);
                }}
                className="rounded-full border border-[var(--border)] px-3 py-1 transition-colors hover:border-[var(--accent)]/60"
              >
                Modifier
              </button>
              <button
                type="button"
                onClick={() => retirer(site)}
                disabled={occupe}
                className="rounded-full border border-[var(--border)] px-3 py-1 text-[var(--muted)] transition-colors hover:border-red-500/60 hover:text-red-400 disabled:opacity-50"
              >
                Retirer
              </button>
            </div>
          )}
        </div>
      ))}

      {lectureSeule ? null : ouvert ? (
        <div className="flex flex-col gap-3 rounded-xl border border-[var(--border)] p-4">
          <p className="text-sm font-medium">{edite ? "Modifier le site" : "Nouveau site d'intervention"}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-[var(--muted)]">Nom du site</span>
              <input {...champ("libelle")} placeholder="Concession Mérignac" className="bo-champ" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-[var(--muted)]">Adresse</span>
              <input {...champ("adresse")} placeholder="15 avenue de l'Automobile" className="bo-champ" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-[var(--muted)]">Code postal</span>
              <input {...champ("codePostal")} placeholder="33700" className="bo-champ" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-[var(--muted)]">Ville</span>
              <input {...champ("ville")} placeholder="Mérignac" className="bo-champ" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-[var(--muted)]">Contact sur place</span>
              <input {...champ("contactSurPlace")} placeholder="Sandra, chef d'atelier — 06 …" className="bo-champ" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-[var(--muted)]">Accès, clés, consignes</span>
              <input {...champ("instructions")} placeholder="Entrée par le portail de service" className="bo-champ" />
            </label>
          </div>
          {message && <p className="text-sm text-red-400">{message}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={enregistrer}
              disabled={occupe || !brouillon.adresse.trim() || !brouillon.ville.trim()}
              className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {occupe ? "Enregistrement…" : "Enregistrer"}
            </button>
            <button
              type="button"
              onClick={fermer}
              className="rounded-full border border-[var(--border)] px-4 py-2 text-sm transition-colors hover:border-[var(--accent)]/60"
            >
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setOuvert(true);
            setEdite(null);
            setBrouillon(VIDE);
          }}
          className="w-fit rounded-full border border-[var(--border)] px-4 py-2 text-sm transition-colors hover:border-[var(--accent)]/60 hover:text-[var(--accent-clair)]"
        >
          Ajouter un site
        </button>
      )}
    </div>
  );
}
