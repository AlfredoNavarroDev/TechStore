import Image from "next/image";
import Link from "next/link";
import { getCategories, getProducts } from "@/lib/api-client";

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
    <div className="mx-auto w-full max-w-5xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
        Catálogo
      </h1>

      <form className="mt-6 flex flex-wrap gap-3">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Buscar productos..."
          className="min-w-[200px] flex-1 rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        />
        <select
          name="category"
          defaultValue={category ?? ""}
          className="rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        >
          <option value="">Todas las categorías</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.slug}>
              {cat.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-50 dark:text-zinc-900"
        >
          Filtrar
        </button>
      </form>

      {products.data.length === 0 ? (
        <p
          data-testid="empty-state"
          className="mt-10 text-sm text-zinc-500 dark:text-zinc-400"
        >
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
                <Link
                  href={`/products/${product.id}`}
                  className="block rounded-lg border border-zinc-200 p-4 transition hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600"
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-800">
                    {thumbnail ? (
                      <Image
                        src={thumbnail.url}
                        alt={product.name}
                        fill
                        sizes="(min-width: 768px) 33vw, 50vw"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-zinc-400">
                        Sin foto
                      </div>
                    )}
                  </div>
                  <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                    {product.category.name}
                  </p>
                  <h2 className="font-medium text-zinc-900 dark:text-zinc-50">
                    {product.name}
                  </h2>
                  {fromPriceCents !== null && (
                    <div className="mt-1 flex items-baseline gap-2">
                      {hasDiscount && fromBasePriceCents !== null && (
                        <span className="text-xs text-zinc-400 line-through dark:text-zinc-500">
                          S/ {(fromBasePriceCents / 100).toFixed(2)}
                        </span>
                      )}
                      <p
                        className={`text-sm font-semibold ${
                          hasDiscount
                            ? "text-red-600 dark:text-red-500"
                            : "text-zinc-900 dark:text-zinc-50"
                        }`}
                      >
                        Desde S/ {(fromPriceCents / 100).toFixed(2)}
                      </p>
                    </div>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
