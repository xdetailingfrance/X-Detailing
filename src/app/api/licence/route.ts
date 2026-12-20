import { NextResponse } from "next/server";
import { candidater } from "@/lib/licencies";
import { deposerAssurance } from "@/lib/assurance";
import { limiteur } from "@/lib/limite";

const tropDAppels = limiteur(5, 10 * 60000);

/** Candidature publique d'un licencié, attestation d'assurance comprise. */
export async function POST(request: Request) {
  if (tropDAppels(request)) return NextResponse.json({ error: "Trop de demandes. Patientez quelques minutes." }, { status: 429 });
  const formulaire = await request.formData().catch(() => null);
  if (!formulaire) return NextResponse.json({ error: "Formulaire illisible." }, { status: 400 });
  const champs = Object.fromEntries([...formulaire].filter(([, v]) => typeof v === "string"));
  const fichier = formulaire.get("assurance");
  const resultat = await candidater(champs);
  if (!resultat.ok) return NextResponse.json({ error: resultat.erreur }, { status: 400 });
  // Dossier enregistré : un souci de fichier ne le fait pas perdre, la
  // direction voit que l'attestation manque et la dépose elle-même.
  const depot = resultat.valeur.id && fichier instanceof File && fichier.size > 0 ? await deposerAssurance(resultat.valeur.id, fichier, String(champs.assuranceExpireLe ?? "")) : null;
  return NextResponse.json({ ok: true, attestation: depot ? depot.ok : null }, { status: 201 });
}
