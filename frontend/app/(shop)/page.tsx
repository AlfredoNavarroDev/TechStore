import Image from "next/image";
import Link from "next/link";
import { getCategories, getProducts } from "@/lib/api-client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

// T036 — catálogo público: filtro por categoría + búsqueda por texto (FR-002/003).
// Server Component: searchParams es una Promise en Next.js 16 (App Router).
export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string; page?: string }>;
}) {
  const { category, q, page } = await searchParams;

  const [categories, products] = await Promise.all([
    getCategories(),
    getProducts({ category, q, page: page ? Number(page) : undefined }),
  ]);

  return (
    <div className="mx-auto w-full max-w-7xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-foreground">Catálogo</h1>

      <form className="mt-6 flex flex-wrap gap-3">
        <Input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Buscar productos..."
          className="min-w-[200px] flex-1"
        />
        <select
          name="category"
          defaultValue={category ?? ""}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        >
          <option value="">Todas las categorías</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.slug}>
              {cat.name}
            </option>
          ))}
        </select>
        <Button type="submit">Filtrar</Button>
      </form>

      {products.data.length === 0 ? (
        <p data-testid="empty-state" className="mt-10 text-sm text-muted-foreground">
          No encontramos productos con esos filtros.
        </p>
      ) : (
        <ul className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3">
          {products.data.map((product) => {
            const thumbnail = product.images[0];
            // T099 — "desde" se calcula sobre el precio efectivo (con
            // promoción aplicada si corresponde), no sobre priceCents.
            const cheapestVariant = product.variants.length
              ? product.variants.reduce((min, v) =>
                  (v.effectivePriceCents ?? v.priceCents) <
                  (min.effectivePriceCents ?? min.priceCents)
                    ? v
                    : min,
                )
              : null;
            const fromPriceCents = cheapestVariant
              ? (cheapestVariant.effectivePriceCents ?? cheapestVariant.priceCents)
              : null;
            const fromBasePriceCents = cheapestVariant?.priceCents ?? null;
            const hasDiscount =
              cheapestVariant !== null &&
              fromBasePriceCents !== null &&
              fromPriceCents !== null &&
              fromPriceCents < fromBasePriceCents;

            return (
              <li key={product.id}>
                <Link href={`/products/${product.id}`}>
                  <Card className="overflow-hidden transition-colors hover:border-primary/50">
                    <div className="relative aspect-square w-full bg-muted">
                      {thumbnail ? (
                        <Image
                          src={thumbnail.url}
                          alt={product.name}
                          fill
                          sizes="(min-width: 768px) 33vw, 50vw"
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                          Sin foto
                        </div>
                      )}
                    </div>
                    <CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">{product.category.name}</p>
                      <h2 className="font-medium text-foreground">{product.name}</h2>
                      {fromPriceCents !== null && (
                        <div className="mt-1 flex items-baseline gap-2">
                          {hasDiscount && fromBasePriceCents !== null && (
                            <span className="font-mono text-xs text-muted-foreground line-through">
                              S/ {(fromBasePriceCents / 100).toFixed(2)}
                            </span>
                          )}
                          {hasDiscount ? (
                            <Badge variant="destructive" className="font-mono">
                              Desde S/ {(fromPriceCents / 100).toFixed(2)}
                            </Badge>
                          ) : (
                            <p className="font-mono text-sm font-semibold text-foreground">
                              Desde S/ {(fromPriceCents / 100).toFixed(2)}
                            </p>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
