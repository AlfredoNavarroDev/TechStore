import Link from "next/link";
import { Button } from "@/components/ui/button";

// Banner estático (sin CMS, ver spec) — una sola entrada al montar, sin
// parallax/scroll-hijack: es funcional (lleva al grid), no un show.
export function HeroBanner() {
  return (
    <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500 rounded-xl border border-border bg-primary/5 px-6 py-10 text-center sm:px-10 sm:text-left">
      <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">
        Todo lo que tu setup necesita, en un solo lugar
      </h1>
      <p className="mt-2 max-w-prose text-sm text-muted-foreground">
        Laptops, componentes y accesorios con stock real y precios actualizados.
      </p>
      <Button asChild className="mt-4 motion-safe:active:scale-[0.97] transition-transform duration-150">
        <Link href="#catalogo">Ver catálogo</Link>
      </Button>
    </div>
  );
}
