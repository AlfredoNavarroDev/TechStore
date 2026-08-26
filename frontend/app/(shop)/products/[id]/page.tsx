import { notFound } from "next/navigation";
import { getProduct } from "@/lib/api-client";
import { ImageGallery } from "./components/image-gallery";
import { VariantSelector } from "./components/variant-selector";

// T037 — detalle de producto: galería + selector de variantes (precio/stock).
export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = await getProduct(id);

  if (!product) {
    notFound();
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-10 px-6 py-10 md:grid-cols-2">
      <ImageGallery images={product.images} productName={product.name} />

      <div>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {product.category.name}
        </p>
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
          {product.name}
        </h1>
        {product.brand && (
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            {product.brand}
          </p>
        )}
        {product.description && (
          <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">
            {product.description}
          </p>
        )}

        <div className="mt-6">
          <VariantSelector variants={product.variants} />
        </div>
      </div>
    </div>
  );
}
