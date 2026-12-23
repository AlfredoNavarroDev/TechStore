import Link from "next/link";
import { CajitoFigure } from "@/components/cajito";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-16 text-center">
      <CajitoFigure />
      <h1 className="mt-6 text-2xl font-semibold text-foreground">Página no encontrada</h1>
      <p className="mt-2 text-sm text-muted-foreground">Este paquete no llegó a ningún lado.</p>
      <Button asChild className="mt-4">
        <Link href="/">Ir al catálogo</Link>
      </Button>
    </div>
  );
}
