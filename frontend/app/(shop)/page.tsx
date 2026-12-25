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

      <div className="mt-8">
        <h2 className="text-xl font-semibold text-foreground">Explora por categoría</h2>
        <div className="mt-4">
          <CategoryIconStrip categories={categories} activeCategory={category} />
        </div>
      </div>

      <form className="mt-8 flex flex-wrap gap-3">
        <Input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Buscar productos..."
          className="min-w-[200px] flex-1 rounded-xl bg-card/75"
        />
        <select
          name="category"
          defaultValue={category ?? ""}
          className="rounded-xl border border-input bg-card/75 px-3 py-2 text-sm text-foreground"
        >
          <option value="">Todas las categorías</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.slug}>
              {cat.name}
            </option>
          ))}
        </select>
        <Button type="submit" className="liquid-pill rounded-full">
          Filtrar
        </Button>
      </form>

      <div id="catalogo" className="mt-10 scroll-mt-20 border-t border-border pt-6">
        <h2 className="text-2xl font-semibold text-foreground">Catálogo</h2>
        <p className="mt-1 text-sm text-foreground">
          Precios en Soles peruanos (S/) con IGV incluido · Retiro en tienda y envío hoy.
        </p>

        <div className="mt-6">
          {products.data.length === 0 ? (
            <p data-testid="empty-state" className="text-base text-foreground">
              No encontramos productos con esos filtros.
            </p>
          ) : (
            <ul className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {products.data.map((product) => (
                <li key={product.id} className="h-full">
                  <ProductCard product={product} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <ForYouSection />
    </div>
  );
}
