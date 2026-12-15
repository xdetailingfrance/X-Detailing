// Découpage de la description d'une formule : du texte libre du
// back-office aux lignes d'une carte. Aucune base n'est nécessaire.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lignesDescription } from "@/lib/descriptionFormule";

test("une description à puces garde son introduction, ses rubriques et ses gestes", () => {
  const lignes = lignesDescription(
    "Une remise en beauté complète.\n\nINTÉRIEUR :\n• Aspiration complète de l’habitacle\n• Nettoyage des vitres intérieures\n\nEXTÉRIEUR :\n• Pré-lavage à la mousse active"
  );
  assert.deepEqual(lignes, [
    { type: "texte", texte: "Une remise en beauté complète." },
    { type: "titre", texte: "Intérieur" },
    { type: "point", texte: "Aspiration complète de l’habitacle", icone: "aspiration" },
    { type: "point", texte: "Nettoyage des vitres intérieures", icone: "vitre" },
    { type: "titre", texte: "Extérieur" },
    { type: "point", texte: "Pré-lavage à la mousse active", icone: "mousse" },
  ]);
});

test("une longue phrase se coupe par geste, sans casser une énumération de noms", () => {
  const lignes = lignesDescription(
    "Nettoyage complet de l'habitacle : aspiration des sièges, moquettes et tapis, dépoussiérage des surfaces plastiques. Finition soignée. Sans shampouinage des sièges."
  );
  assert.deepEqual(
    lignes.map((l) => `${l.type}:${l.texte}`),
    [
      "titre:Nettoyage complet de l'habitacle",
      "point:Aspiration des sièges, moquettes et tapis",
      "point:Dépoussiérage des surfaces plastiques",
      "point:Finition soignée",
      "sans:Sans shampouinage des sièges",
    ]
  );
});

test("rien n'est inventé : une description vide ne donne aucune ligne", () => {
  assert.deepEqual(lignesDescription(null), []);
  assert.deepEqual(lignesDescription("  \n "), []);
});
