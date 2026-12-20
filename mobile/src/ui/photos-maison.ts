/** Photos prises sur nos prestations, les mêmes que sur le site. */
export const PHOTOS = {
  camion: require("../../assets/photos/camion.jpg") as number,
  porsche: require("../../assets/photos/porsche.jpg") as number,
  tiguan: require("../../assets/photos/tiguan.jpg") as number,
  bmw: require("../../assets/photos/bmw.jpg") as number,
  mini: require("../../assets/photos/mini.jpg") as number,
  peugeot: require("../../assets/photos/peugeot.jpg") as number,
  coffre: require("../../assets/photos/coffre.jpg") as number,
  volkswagen: require("../../assets/photos/volkswagen.jpg") as number,
  renault: require("../../assets/photos/renault.jpg") as number,
};

export const REALISATIONS = [
  { photo: PHOTOS.mini, nom: "Mini Clubman", detail: "Intérieur" },
  { photo: PHOTOS.volkswagen, nom: "Volkswagen", detail: "Console centrale" },
  { photo: PHOTOS.coffre, nom: "SUV", detail: "Coffre" },
  { photo: PHOTOS.renault, nom: "Renault", detail: "Console centrale" },
];

/** Une formule garde la même photo partout, cadrée sur l'essentiel. Les noms viennent du back-office. */
export function photoFormule(titre: string) {
  const cadre = (source: number, haut: number) => ({ source, contentPosition: { left: "50%", top: `${haut}%` } as const });
  if (/luxe|premium/i.test(titre)) return cadre(PHOTOS.porsche, 55);
  if (/concession/i.test(titre)) return cadre(PHOTOS.bmw, 60);
  if (/ext[ée]rieur/i.test(titre)) return cadre(PHOTOS.tiguan, 35);
  return cadre(PHOTOS.peugeot, 35);
}
