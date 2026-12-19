"use client";

import { useEffect } from "react";

/** Rouvre l'application tout de suite ; le bouton reste si le téléphone refuse. */
export default function Retour({ lien }: { lien: string }) {
  useEffect(() => {
    window.location.assign(lien);
  }, [lien]);
  return (
    <a href={lien} className="rounded-full bg-[#7b3cff] px-7 py-3.5 text-sm font-semibold text-white">
      Ouvrir l&apos;application
    </a>
  );
}
