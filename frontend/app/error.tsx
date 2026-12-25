"use client";

import { useEffect } from "react";
import Link from "next/link";
import { CajitoFigure } from "@/components/cajito";
import { Button } from "@/components/ui/button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-16 text-center">
      <CajitoFigure />
      <h1 className="mt-6 text-2xl font-semibold text-foreground">Algo salió mal</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Tuvimos un problema al cargar esta página. Puedes reintentar o volver al catálogo.
      </p>
      <div className="mt-4 flex items-center justify-center gap-3">
        <Button onClick={() => reset()}>Reintentar</Button>
        <Button asChild variant="outline">
          <Link href="/">Ir al catálogo</Link>
        </Button>
      </div>
    </div>
  );
}
