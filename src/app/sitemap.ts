import type { MetadataRoute } from "next";
import { origineSite } from "@/lib/email";

/**
 * sitemap.xml — il répondait 404.
 *
 * Seules les pages publiques y figurent. Un plan de site qui annonce des
 * pages privées ou inexistantes dessert plus qu'il n'aide.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const site = origineSite();
  const maintenant = new Date();
  return [
    { url: `${site}/`, lastModified: maintenant, changeFrequency: "weekly", priority: 1 },
    { url: `${site}/tarifs`, lastModified: maintenant, changeFrequency: "weekly", priority: 0.9 },
    { url: `${site}/lavage-auto-domicile-merignac`, lastModified: maintenant, changeFrequency: "monthly", priority: 0.7 },
    { url: `${site}/contact`, lastModified: maintenant, changeFrequency: "yearly", priority: 0.6 },
    { url: `${site}/pro`, lastModified: maintenant, changeFrequency: "monthly", priority: 0.8 },
    { url: `${site}/conditions-generales`, lastModified: maintenant, changeFrequency: "yearly", priority: 0.3 },
    { url: `${site}/confidentialite`, lastModified: maintenant, changeFrequency: "yearly", priority: 0.2 },
  ];
}
