import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Truck, Store } from "lucide-react";
import { getProduct } from "@/lib/api-client";
import { getRelatedProducts } from "@/lib/recommendations-client";
import { ImageGallery } from "./components/image-gallery";
import { VariantSelector } from "./components/variant-selector";
import { RelatedProducts } from "./components/related-products";
import { RecordView } from "./components/record-view";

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
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-6 py-10">
      <RecordView productId={id} />

      <nav aria-label="Ruta de navegación" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link href="/" className="inline-flex items-center gap-1 text-foreground hover:text-primary">
          <ArrowLeft className="h-4 w-4" />
          Catálogo
        </Link>
        <span aria-hidden="true">/</span>
        <Link href={`/?category=${encodeURIComponent(product.category.slug)}`} className="hover:text-primary">
          {product.category.name}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-foreground">{product.name}</span>
      </nav>

      <section aria-label="Detalle del producto" className="animate-hero grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ImageGallery images={product.images} productName={product.name} />
        </div>

        <div className="liquid-glass flex flex-col gap-6 rounded-xl border border-border/80 bg-card/45 p-6 lg:col-span-5">
          <div className="flex flex-col gap-1">
            <p className="text-sm text-muted-foreground">
              {product.category.name}
              {product.brand ? ` · ${product.brand}` : ""}
            </p>
            <h1 className="text-2xl font-semibold text-foreground text-balance">{product.name}</h1>
            {product.description && (
              <p className="mt-2 text-sm text-muted-foreground text-pretty">{product.description}</p>
            )}
          </div>

          <VariantSelector variants={product.variants} productName={product.name} />

          <div className="flex flex-col gap-3 rounded-lg border border-border/60 bg-card/55 p-4">
            <div className="flex items-start gap-3">
              <Truck className="mt-0.5 h-5 w-5 shrink-0 text-success" />
              <div className="flex flex-col">
                <span className="text-sm font-medium text-foreground">
                  Envío express hoy en Lima Metropolitana
                </span>
                <span className="text-xs text-muted-foreground">
                  Seguimiento en mapa en tiempo real con repartidor asignado.
                </span>
              </div>
            </div>
            <div className="flex items-start gap-3 border-t border-border/40 pt-3">
              <Store className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div className="flex flex-col">
                <span className="text-sm font-medium text-foreground">Retiro gratis en tienda</span>
                <span className="text-xs text-muted-foreground">
                  Listo para recoger en 2 horas · Pago seguro con Stripe.
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <RelatedProducts products={related} />
    </div>
  );
}
