import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { emailDemandeContact } from "@/lib/email";
import { prestationsPubliques } from "@/lib/prestationsPubliques";
import { FORMULE_INDECISE, VEHICULES_CONTACT } from "@/lib/contact";

/**
 * Demande de réservation ou de devis, depuis la page contact.
 *
 * Elle ne réserve rien et n'écrit aucune fiche client : elle transmet à la
 * direction ce que le visiteur a écrit, pour qu'elle le rappelle. Une
 * réservation ferme passe par le tunnel de l'accueil, qui tient l'agenda.
 */

// Un formulaire public qui envoie un e-mail est une cible. Au-delà de ce
// nombre de demandes dans l'heure, tous visiteurs confondus, ce n'est plus
// de la clientèle : on invite à appeler plutôt que de noyer la boîte.
const PLAFOND_HORAIRE = 20;

const champ = (valeur: unknown, max: number) => String(valeur ?? "").trim().slice(0, max);

export async function POST(request: Request) {
  const corps = await request.json().catch(() => null);

  // Champ invisible pour un humain : un robot qui remplit tout se trahit.
  // On lui répond comme si c'était parti.
  if (champ(corps?.site, 200)) return NextResponse.json({ ok: true });

  const nom = champ(corps?.nom, 120);
  const telephone = champ(corps?.telephone, 30);
  const email = champ(corps?.email, 160).toLowerCase();
  const ville = champ(corps?.ville, 120);
  const message = champ(corps?.message, 2000);

  if (nom.length < 2) return NextResponse.json({ error: "Indiquez votre nom." }, { status: 400 });
  if (telephone.replace(/\D/g, "").length < 9) {
    return NextResponse.json({ error: "Indiquez un numéro de téléphone." }, { status: 400 });
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ error: "Adresse e-mail invalide." }, { status: 400 });
  }
  if (ville.length < 2) return NextResponse.json({ error: "Indiquez la ville d'intervention." }, { status: 400 });

  // Formule et véhicule ne sont retenus que s'ils figurent dans les listes
  // proposées : rien de libre ne passe par ces deux champs.
  const formules = (await prestationsPubliques()).map((p) => p.titre);
  const formuleRecue = champ(corps?.formule, 80);
  const formule = [...formules, FORMULE_INDECISE].includes(formuleRecue) ? formuleRecue : null;
  const vehiculeRecu = champ(corps?.vehicule, 40);
  const vehicule = (VEHICULES_CONTACT as readonly string[]).includes(vehiculeRecu) ? vehiculeRecu : null;

  const recentes = await db.journalAudit.count({
    where: {
      action: { in: ["EMAIL_DEMANDE_CONTACT", "EMAIL_DEMANDE_CONTACT_ECHEC"] },
      createdAt: { gte: new Date(Date.now() - 3600_000) },
    },
  });
  if (recentes >= PLAFOND_HORAIRE) {
    return NextResponse.json(
      { error: "Trop de demandes pour le moment. Appelez-nous ou écrivez-nous sur WhatsApp." },
      { status: 429 }
    );
  }

  const resultat = await emailDemandeContact({
    reference: randomUUID(),
    nom,
    telephone,
    email,
    ville,
    formule,
    vehicule,
    message: message || null,
  });
  if (!resultat.envoye) {
    // Dire « c'est parti » alors que rien n'est parti laisserait le visiteur
    // attendre un rappel qui ne viendra pas.
    return NextResponse.json(
      { error: "L'envoi a échoué. Appelez-nous ou écrivez-nous sur WhatsApp, ce sera plus rapide." },
      { status: 502 }
    );
  }
  return NextResponse.json({ ok: true });
}
