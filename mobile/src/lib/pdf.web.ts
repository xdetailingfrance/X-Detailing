import { entetes } from "@/lib/api";

export async function ouvrirPdf(chemin: string, _nom: string) {
  const reponse = await fetch(chemin, { headers: await entetes() });
  if (!reponse.ok) throw new Error("Document indisponible.");
  window.open(URL.createObjectURL(await reponse.blob()));
}
