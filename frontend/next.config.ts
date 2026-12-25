import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Sin esto, Turbopack infiere el workspace root buscando el lockfile más
  // cercano hacia arriba y puede toparse con uno ajeno fuera del repo (ej.
  // C:\Users\<usuario>\package-lock.json), lo que rompe el ruteo en `next dev`.
  turbopack: {
    root: path.join(__dirname),
  },
  images: {
    // Fotos de producto servidas desde Cloudflare R2 (bucket público, dominio *.r2.dev
    // en dev; en prod se reemplaza por el dominio custom conectado al bucket).
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.r2.dev",
      },
      {
        protocol: "https",
        hostname: "picsum.photos",
      },
    ],
  },
};

export default nextConfig;
