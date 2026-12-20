/**
 * Ce que l'application mobile reçoit.
 *
 * Les écrans n'ont pas besoin du dossier entier, et certains champs ne
 * doivent pas quitter le serveur (commission, candidats à l'affectation,
 * jeton de suivi). Chaque vue est donc construite champ par champ.
 */
import { soldeDu } from "@/lib/paiement";
import { lignesPrestation } from "@/lib/prestationsPubliques";
import type { RdvComplet } from "@/lib/queries";
import { libellePhoto, type PhotoPrestation } from "@/lib/types";

const photos = (liste: PhotoPrestation[]) =>
  liste.map((p, rang) => ({ cle: p.cle, libelle: libellePhoto(p, rang), disponible: Boolean(p.chemin) }));

const vehicule = (r: RdvComplet) =>
  [r.vehicule.marque, r.vehicule.modele].filter(Boolean).join(" ") || null;

/**
 * La liste « à faire » est ce que la formule annonce au client : rien n'y est
 * ajouté, une formule sans détail donne une liste vide.
 */
export const etapesDuRdv = (r: RdvComplet) => [
  ...new Set([
    ...lignesPrestation(r.pack.id, r.pack.description)
      .filter((l) => l.type === "point")
      .map((l) => l.texte),
    ...r.options.map((o) => (o.quantite > 1 ? `${o.option.nom} × ${o.quantite}` : o.option.nom)),
  ]),
];

/** Une ligne de liste : agenda, tournée, réservations. */
export function ligneRdv(r: RdvComplet) {
  return {
    id: r.id,
    dateHeure: r.dateHeure,
    dureeMinutes: r.dureeMinutes,
    statut: r.statut,
    client: r.entreprise?.raisonSociale ?? `${r.client.prenom} ${r.client.nom}`.trim(),
    pro: Boolean(r.entreprise),
    vehicule: vehicule(r),
    immatriculation: r.vehicule.immatriculation,
    prestation: r.pack.nom,
    ville: r.adresse.ville,
    operateur: r.operateur ? { id: r.operateur.id, prenom: r.operateur.prenom } : null,
    prixTotal: r.prixTotal,
    // Un professionnel règle sur facture : rien à prendre sur place.
    aEncaisser: r.entreprise || r.paiementConfirmeAt ? 0 : soldeDu(r),
    acompteStatut: r.acompteStatut,
    reponseAvant: r.acompteStatut === "AUTORISE" ? r.reponseAvant : null,
    acompte: r.acompte,
  };
}

/** Le dossier d'une prestation, tel que l'opérateur le déroule. */
export function dossierRdv(r: RdvComplet) {
  return {
    ...ligneRdv(r),
    categorie: r.categorieVehicule,
    contact: { prenom: r.client.prenom, nom: r.client.nom, telephone: r.client.telephone, email: r.client.email },
    clientId: r.clientId,
    adresse: {
      adresse: r.adresse.adresse,
      codePostal: r.adresse.codePostal,
      ville: r.adresse.ville,
      latitude: r.adresse.latitude,
      longitude: r.adresse.longitude,
      instructions: r.adresse.instructions,
    },
    contactSurPlace: r.contactSurPlace ?? r.adresse.contactSurPlace,
    emplacementCles: r.emplacementCles,
    pretPour: r.pretPour,
    notes: r.commentairePro ?? r.notes,
    etapes: etapesDuRdv(r),
    etapesFaites: r.etapesFaites,
    prixHt: r.prixHt,
    acompteRegle: r.acompteStatut === "PAYE" ? r.acompte : 0,
    ajustements: r.ajustements.map((a) => ({ montant: a.montant, motif: a.motif })),
    degats: r.degatsConstates,
    photosAvant: photos(r.photosAvant),
    photosApres: photos(r.photosApres),
    signatureControleAt: r.signatureControleAt,
    signatureFinAt: r.signatureFinAt,
    lavageDemarreAt: r.lavageDemarreAt,
    modePaiement: r.modePaiement,
    lienPaiementEnvoyeAt: r.lienPaiementEnvoyeAt,
    paiementConfirmeAt: r.paiementConfirmeAt,
    numeroFacture: r.numeroFacture,
  };
}
