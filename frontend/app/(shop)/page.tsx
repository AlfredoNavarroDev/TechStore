import type { Metadata } from "next";
import { getCategories, getProducts } from "@/lib/api-client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ProductCard } from "@/components/product-card";
import { CategoryIconStrip } from "@/components/category-icon-strip";
import { HeroBanner } from "@/components/hero-banner";
import { ForYouSection } from "./components/for-you-section";

type CatalogSearchParams = Promise<{ category?: string; q?: string; page?: string }>;

// T036 — catálogo público: filtro por categoría + búsqueda por texto (FR-002/003).
export async function generateMetadata({
  searchParams,
}: {
  searchParams: CatalogSearchParams;
}): Promise<Metadata> {
  const { category, q } = await searchParams;

  const categoryName = category
    ? (await getCategories()).find((cat) => cat.slug === category)?.name
    : undefined;

  if (categoryName) {
    return {
      title: categoryName,
      description: `Compra ${categoryName.toLowerCase()} al mejor precio en TechStore. Precios en soles con IGV incluido, envío hoy en Lima y retiro gratis en tienda.`,
      alternates: { canonical: `/?category=${encodeURIComponent(category!)}` },
    };
  }

  if (q) {
    return {
      title: `Resultados para "${q}"`,
      description: `Productos tecnológicos que coinciden con "${q}" en el catálogo de TechStore.`,
      // Resultados de búsqueda interna: no indexar (duplican/fragmentan el catálogo),
      // pero sí seguir los links a producto/categoría.
      robots: { index: false, follow: true },
    };
  }

  return {
    title: "Catálogo",
    description:
      "Explora el catálogo completo de productos tecnológicos de TechStore: precios en soles con IGV incluido, envío hoy en Lima Metropolitana y retiro gratis en tienda.",
    alternates: { canonical: "/" },
  };
}

// Server Component: searchParams es una Promise en Next.js 16 (App Router).
export default async function CatalogPage({
  searchParams,
}: {
  searchParams: CatalogSearchParams;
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
