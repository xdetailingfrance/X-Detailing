// Toutes les versions du logo, tirées du fichier officiel :
//   node scripts/logos.mjs
// Aucune retouche : redimensionnement, et transparence déduite de la
// luminosité là où le logo se pose sur un autre noir que le sien.
import { writeFile } from "node:fs/promises";
import sharp from "sharp";

const SOURCE = "public/marque/logo-x-detailing-officiel.jpg";
const SITE = "public/marque";
const APP = "mobile/assets";

const carre = (taille) => sharp(SOURCE).resize(taille, taille).removeAlpha();

/** Posé sur du noir, le résultat redonne l'image d'origine. */
async function transparent(blanc = false) {
  const { data, info } = await sharp(SOURCE).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const rgba = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < info.width * info.height; i++) {
    const px = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
    // Le fond n'est pas tout à fait noir : en dessous de 14, c'est son bruit.
    const a = Math.max(...px) <= 14 ? 0 : Math.max(...px);
    for (let k = 0; k < 3; k++) rgba[i * 4 + k] = blanc ? 255 : a ? Math.round((px[k] * 255) / a) : 0;
    rgba[i * 4 + 3] = a;
  }
  return sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

/** Au centre d'un carré vide : Android et l'écran de lancement rognent les bords. */
const centre = async (logo, taille, cote) =>
  sharp({ create: { width: taille, height: taille, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await sharp(logo).resize(cote, cote).toBuffer() }])
    .png({ compressionLevel: 9 });

/** Un .ico peut contenir des PNG : en-tête, table, puis les images. */
async function ico(tailles) {
  const images = await Promise.all(tailles.map((t) => carre(t).ensureAlpha().png().toBuffer()));
  const tete = Buffer.alloc(6 + 16 * images.length);
  tete.writeUInt16LE(1, 2);
  tete.writeUInt16LE(images.length, 4);
  let debut = tete.length;
  images.forEach((image, i) => {
    const o = 6 + 16 * i;
    tete.writeUInt8(tailles[i], o);
    tete.writeUInt8(tailles[i], o + 1);
    tete.writeUInt16LE(1, o + 4);
    tete.writeUInt16LE(32, o + 6);
    tete.writeUInt32LE(image.length, o + 8);
    tete.writeUInt32LE(debut, o + 12);
    debut += image.length;
  });
  return Buffer.concat([tete, ...images]);
}

const [logo, silhouette] = await Promise.all([transparent(), transparent(true)]);
await Promise.all([
  ...[320, 640, 1254].map((t) => carre(t).webp({ quality: 90 }).toFile(`${SITE}/logo-${t}.webp`)),
  carre(360).png().toFile(`${SITE}/logo-360.png`),
  sharp(logo).trim({ threshold: 40 }).resize(640).webp({ quality: 88 }).toFile(`${SITE}/logo-transparent-640.webp`),
  carre(512).png().toFile("src/app/icon.png"),
  carre(180).png().toFile("src/app/apple-icon.png"),
  ico([16, 32, 48]).then((b) => writeFile("src/app/favicon.ico", b)),
  carre(1024).png().toFile(`${APP}/icon.png`),
  carre(512).png().toFile(`${APP}/logo.png`),
  carre(48).png().toFile(`${APP}/favicon.png`),
  centre(logo, 1024, 1024).then((i) => i.toFile(`${APP}/splash-icon.png`)),
  centre(logo, 1024, 600).then((i) => i.toFile(`${APP}/android-icon-foreground.png`)),
  centre(silhouette, 1024, 600).then((i) => i.toFile(`${APP}/android-icon-monochrome.png`)),
]);
