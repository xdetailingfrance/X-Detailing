import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { jourParis } from "@/lib/heure";
import { indisponibilitesOperateur } from "@/lib/indisponibilites";
import { HEURES_CRENEAUX, HEURES_CRENEAUX_DIMANCHE, HEURES_CRENEAUX_SAMEDI } from "@/lib/disponibilites";
import Indisponibilites from "@/components/Indisponibilites";

export const dynamic = "force-dynamic";

// Ses propres jours, et rien d'autre : tout est scopé sur session.operateurId,
// jamais sur une valeur envoyée par le navigateur.
export default async function MesAbsencesPage() {
  const session = await getSession();
  if (!session?.operateurId) redirect("/login");

  const blocages = await indisponibilitesOperateur(session.operateurId, jourParis(new Date()));

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <div>
        <Link href="/operateur" className="text-sm text-[var(--accent)] hover:underline">
          ← Ma semaine
        </Link>
        <h1 className="text-2xl font-semibold mt-1">Mes absences</h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Bloquez une journée entière pour des vacances, ou un seul créneau pour un repos. Ce qui
          est bloqué disparaît du site : personne ne peut plus le réserver. Les rendez-vous déjà
          pris restent au planning — pour ceux-là, il faut appeler le client.
        </p>
      </div>

      <Indisponibilites
        base="/api/operateur/absences"
        blocages={blocages}
        heuresSemaine={HEURES_CRENEAUX}
        heuresSamedi={HEURES_CRENEAUX_SAMEDI}
        heuresDimanche={HEURES_CRENEAUX_DIMANCHE}
      />
    </div>
  );
}
