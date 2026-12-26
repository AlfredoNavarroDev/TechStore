// URL pública de producción — usada por metadataBase, sitemap.ts y robots.ts.
// Override vía NEXT_PUBLIC_SITE_URL si cambia el dominio (custom domain, otro proyecto Vercel).
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://tech-store-lemon-theta.vercel.app";

export const SITE_NAME = "TechStore";
