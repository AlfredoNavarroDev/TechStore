import { getCategories, getProducts } from "@/lib/api-client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ProductCard } from "@/components/product-card";
import { CategoryIconStrip } from "@/components/category-icon-strip";
import { HeroBanner } from "@/components/hero-banner";
import { ForYouSection } from "./components/for-you-section";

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
      <HeroBanner />

      <div className="mt-6">
        <CategoryIconStrip categories={categories} />
      </div>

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

      <div id="catalogo" className="mt-8 scroll-mt-20">
        {products.data.length === 0 ? (
          <p data-testid="empty-state" className="text-sm text-muted-foreground">
            No encontramos productos con esos filtros.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3">
            {products.data.map((product) => (
              <li key={product.id}>
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        )}
      </div>

      <ForYouSection />
    </div>
  );
}
