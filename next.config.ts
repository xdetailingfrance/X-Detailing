import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Le contrat en PDF porte le logo, qu'il lit dans public/ au moment de
  // la génération. Next ne trace pas ce fichier tout seul : sans cette
  // ligne, le PDF partirait sans logo en production — et seulement en
  // production, ce qui est la pire façon de s'en apercevoir.
  outputFileTracingIncludes: {
    "/api/contrats/[id]/pdf": ["./public/marque/logo-360.png"],
    "/api/pro/contrat/pdf": ["./public/marque/logo-360.png"],
  },
};

export default nextConfig;
