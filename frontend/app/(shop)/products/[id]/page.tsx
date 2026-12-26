import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Truck, Store } from "lucide-react";
import { getProduct, type ProductVariant } from "@/lib/api-client";
import { getRelatedProducts } from "@/lib/recommendations-client";
import { SITE_URL } from "@/lib/seo";
import { ImageGallery } from "./components/image-gallery";
import { VariantSelector } from "./components/variant-selector";
import { RelatedProducts } from "./components/related-products";
import { RecordView } from "./components/record-view";

type ProductParams = Promise<{ id: string }>;

export async function generateMetadata({
  params,
}: {
  params: ProductParams;
}): Promise<Metadata> {
  const { id } = await params;
  const product = await getProduct(id);

  if (!product) {
    return { title: "Producto no encontrado" };
  }

  const description =
    product.description ??
    `${product.name}${product.brand ? ` de ${product.brand}` : ""} — compra en TechStore con envío hoy en Lima y retiro gratis en tienda.`;
  const image = product.images[0]?.url;

  return {
    title: product.name,
    description,
    alternates: { canonical: `/products/${id}` },
    openGraph: {
      type: "website",
      title: product.name,
      description,
      url: `/products/${id}`,
      images: image ? [{ url: image, alt: product.name }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: product.name,
      description,
      images: image ? [image] : undefined,
    },
  };
}

function effectivePrice(variant: ProductVariant): number {
  return variant.effectivePriceCents ?? variant.priceCents;
}

function productJsonLd(
  product: NonNullable<Awaited<ReturnType<typeof getProduct>>>,
  id: string,
) {
  const url = `${SITE_URL}/products/${id}`;
  const prices = product.variants.map(effectivePrice);
  const inStock = product.variants.some(
    (variant) => (variant.effectiveStock ?? variant.stockQuantity) > 0,
  );
  const availability = inStock
    ? "https://schema.org/InStock"
    : "https://schema.org/OutOfStock";

  const offers =
    prices.length === 0
      ? undefined
      : prices.length > 1
        ? {
            "@type": "AggregateOffer",
            priceCurrency: "PEN",
            lowPrice: (Math.min(...prices) / 100).toFixed(2),
            highPrice: (Math.max(...prices) / 100).toFixed(2),
            offerCount: prices.length,
            availability,
            url,
          }
        : {
            "@type": "Offer",
            priceCurrency: "PEN",
            price: (prices[0] / 100).toFixed(2),
            availability,
            url,
          };

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description ?? undefined,
    brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
    image: product.images.map((image) => image.url),
    offers,
  };
}

function breadcrumbJsonLd(
  product: NonNullable<Awaited<ReturnType<typeof getProduct>>>,
  id: string,
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Catálogo", item: SITE_URL },
      {
        "@type": "ListItem",
        position: 2,
        name: product.category.name,
        item: `${SITE_URL}/?category=${encodeURIComponent(product.category.slug)}`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: product.name,
        item: `${SITE_URL}/products/${id}`,
      },
    ],
  };
}

// T037 — detalle de producto: galería + selector de variantes (precio/stock).
export default async function ProductDetailPage({
  params,
}: {
  params: ProductParams;
}) {
  const { id } = await params;
  const product = await getProduct(id);

  if (!product) {
    notFound();
  }

  const related = await getRelatedProducts(id);
  const lowestPriceCents = product.variants.length
    ? Math.min(...product.variants.map(effectivePrice))
    : undefined;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-6 py-10">
      {lowestPriceCents !== undefined && (
        <>
          <meta property="og:price:amount" content={(lowestPriceCents / 100).toFixed(2)} />
          <meta property="og:price:currency" content="PEN" />
        </>
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(productJsonLd(product, id)).replace(/</g, "\\u003c"),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbJsonLd(product, id)).replace(/</g, "\\u003c"),
        }}
      />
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
