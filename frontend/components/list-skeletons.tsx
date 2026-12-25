import { Skeleton } from "@/components/ui/skeleton";

// Placeholder de una fila "producto con foto" (favoritos, historial): mismo
// layout que esas listas (foto 80x80 + nombre/precio/CTA) para que la lista
// real no desplace el contenido al llegar.
export function ProductRowSkeleton() {
  return (
    <li className="liquid-glass flex gap-4 rounded-xl border border-border/80 bg-card/45 p-4">
      <Skeleton className="h-20 w-20 shrink-0 rounded-lg" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="mt-auto h-8 w-28 rounded-full" />
      </div>
    </li>
  );
}

// Placeholder de una fila "pedido" (mis compras, historial de pedidos):
// mismo layout que esas listas (código + fecha, badge + total, ítem + CTA).
export function OrderRowSkeleton() {
  return (
    <li className="liquid-glass flex flex-col gap-2 rounded-xl border border-border/80 bg-card/45 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-5 w-20 rounded-full" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-24 rounded-full" />
      </div>
    </li>
  );
}
