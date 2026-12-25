import Link from "next/link";
import { Button } from "@/components/ui/button";

// Banner estático (sin CMS, ver spec) — una sola entrada al montar, sin
// parallax/scroll-hijack: es funcional (lleva al grid), no un show.
export function HeroBanner() {
  return (
    <div className="liquid-glass animate-hero rounded-2xl border border-border/80 bg-card/45 p-6 sm:p-10">
      <span className="inline-flex items-center gap-1.5 rounded-sm bg-primary-container px-2.5 py-1 text-xs font-medium text-on-primary-container">
        Envío el mismo día en Lima Metropolitana
      </span>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-[44px] sm:leading-[50px]">
        Todo lo que tu setup necesita, en un solo lugar
      </h1>
      <p className="mt-2 max-w-prose text-base text-muted-foreground">
        Laptops, componentes y accesorios con stock real y precios actualizados.
      </p>
      <Button
        asChild
        className="liquid-pill mt-4 rounded-full motion-safe:active:scale-[0.97] transition-transform duration-150"
      >
        <Link href="#catalogo">Ver catálogo</Link>
      </Button>
    </div>
  );
}
