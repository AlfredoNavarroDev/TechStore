import { notFound } from "next/navigation";
import { getProduct } from "@/lib/api-client";
import { getRelatedProducts } from "@/lib/recommendations-client";
import { ImageGallery } from "./components/image-gallery";
import { VariantSelector } from "./components/variant-selector";
import { RelatedProducts } from "./components/related-products";
import { RecordView } from "./components/record-view";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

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

  const related = await getRelatedProducts(id);

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-10">
      <RecordView productId={id} />
      <div className="grid gap-10 md:grid-cols-2">
        <ImageGallery images={product.images} productName={product.name} />

        <Card>
          <CardContent className="flex flex-col gap-4">
            <div>
              <p className="text-sm text-muted-foreground">
                {product.category.name}
              </p>
              <h1 className="text-2xl font-semibold text-foreground">
                {product.name}
              </h1>
              {product.brand && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {product.brand}
                </p>
              )}
              {product.description && (
                <p className="mt-4 text-sm text-muted-foreground">
                  {product.description}
                </p>
              )}
            </div>

            <Separator />

            <VariantSelector variants={product.variants} />
          </CardContent>
        </Card>
      </div>

      <RelatedProducts products={related} />
    </div>
  );
}
