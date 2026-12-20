import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { BASE, entetes } from "@/lib/api";

/** Télécharge un PDF avec la session et l'ouvre dans la feuille de partage. */
export async function ouvrirPdf(chemin: string, nom: string) {
  const cible = new File(Paths.cache, `${nom.replace(/[^\w-]/g, "_")}.pdf`);
  const fichier = await File.downloadFileAsync(`${BASE}${chemin}`, cible, { headers: await entetes(), idempotent: true });
  await Sharing.shareAsync(fichier.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf" });
}

/** Une photo du lavage, copiée puis proposée au partage : l'adresse privée du dossier ne circule pas. */
export async function partagerPhoto(chemin: string) {
  if (!chemin.startsWith("/")) return Sharing.shareAsync(chemin, { mimeType: "image/jpeg", UTI: "public.jpeg" });
  const cible = new File(Paths.cache, "x-detailing.jpg");
  const fichier = await File.downloadFileAsync(`${BASE}${chemin}`, cible, { headers: await entetes(), idempotent: true });
  await Sharing.shareAsync(fichier.uri, { mimeType: "image/jpeg", UTI: "public.jpeg" });
}
