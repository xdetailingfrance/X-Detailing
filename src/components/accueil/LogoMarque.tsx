// Logo officiel X Detailing, servi tel quel, sur son fond noir d'origine : le
// mot DETAILING est clair, il disparaîtrait sur une page blanche.
//
// Aucune retouche, seulement un redimensionnement : scripts/logos.mjs tire
// toutes les versions du même fichier.
export default function LogoMarque({
  id,
  className,
  priorite,
}: {
  id?: string;
  className?: string;
  priorite?: boolean;
}) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element -- logo servi tel quel, sans optimisation */
    <img
      id={id}
      src="/marque/logo-320.webp"
      srcSet="/marque/logo-320.webp 320w, /marque/logo-640.webp 640w, /marque/logo-1254.webp 1254w"
      sizes="(max-width: 640px) 64px, 96px"
      alt="X Detailing"
      loading={priorite ? "eager" : "lazy"}
      className={`block aspect-square rounded-[14px] object-contain ${className ?? ""}`}
    />
  );
}
