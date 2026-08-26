import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Fotos de producto servidas desde Cloudflare R2 (bucket público, dominio *.r2.dev
    // en dev; en prod se reemplaza por el dominio custom conectado al bucket).
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.r2.dev",
      },
    ],
  },
};

export default nextConfig;
