"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { PermissionPro } from "@/lib/permissions";

/*
 * Navigation de l'Espace Pro.
 *
 * Les entrées dépendent du rôle : le comptable n'a pas de planning, et ce
 * n'est pas qu'une question d'affichage — le serveur lui refuse aussi la
 * route. Ce qui est caché ici est interdit là-bas.
 */

export type LienPro = { href: string; libelle: string; permission: PermissionPro | null };

const LIENS: LienPro[] = [
  { href: "/espace-pro", libelle: "Accueil", permission: null },
  { href: "/espace-pro/planning", libelle: "Planning", permission: "planning" },
  { href: "/espace-pro/rendez-vous", libelle: "Mes rendez-vous", permission: "planning" },
  { href: "/espace-pro/vehicules", libelle: "Véhicules", permission: "planning" },
  { href: "/espace-pro/factures", libelle: "Factures", permission: "factures" },
  { href: "/espace-pro/contrat", libelle: "Mon contrat", permission: "contrat" },
  { href: "/espace-pro/equipe", libelle: "Équipe", permission: "equipe" },
  { href: "/espace-pro/parametres", libelle: "Paramètres", permission: null },
];

export default function NavPro({
  permissions,
  peutReserver,
}: {
  permissions: PermissionPro[];
  peutReserver: boolean;
}) {
  const chemin = usePathname();
  const [ouvert, setOuvert] = useState(false);
  const liens = LIENS.filter((l) => l.permission === null || permissions.includes(l.permission));

  const lien = (l: LienPro) => {
    const actif = chemin === l.href || (l.href !== "/espace-pro" && chemin.startsWith(l.href));
    return (
      <Link
        key={l.href}
        href={l.href}
        onClick={() => setOuvert(false)}
        className={`rounded-xl px-3 py-2 text-sm transition-colors ${
          actif
            ? "bg-[var(--surface-2)] text-[var(--accent-clair)]"
            : "text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--foreground)]"
        }`}
      >
        {l.libelle}
      </Link>
    );
  };

  return (
    <>
      {/* Téléphone : un bouton, puis un tiroir. */}
      <div className="flex items-center justify-between gap-3 md:hidden">
        <button
          type="button"
          onClick={() => setOuvert((o) => !o)}
          className="bo-bouton"
          aria-expanded={ouvert}
          aria-controls="menu-pro"
        >
          {ouvert ? "Fermer" : "Menu"}
        </button>
        {peutReserver && (
          <Link
            href="/espace-pro/reserver"
            className="rounded-full bg-[var(--accent-2)] px-4 py-2 text-sm font-semibold text-white"
          >
            Réserver un lavage
          </Link>
        )}
      </div>
      {ouvert && (
        <nav id="menu-pro" className="flex flex-col gap-1 md:hidden">
          {liens.map(lien)}
        </nav>
      )}

      <nav className="hidden flex-col gap-1 md:flex">
        {peutReserver && (
          <Link
            href="/espace-pro/reserver"
            className="mb-3 rounded-full bg-[var(--accent-2)] px-4 py-3 text-center text-sm font-semibold text-white transition-colors hover:bg-[var(--accent)]"
          >
            Réserver un lavage
          </Link>
        )}
        {liens.map(lien)}
      </nav>
    </>
  );
}
