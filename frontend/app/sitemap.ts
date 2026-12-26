import type { MetadataRoute } from "next";
import { getCategories, getProducts } from "@/lib/api-client";
import { SITE_URL } from "@/lib/seo";

async function getAllProductIds(): Promise<string[]> {
  const first = await getProducts({ page: 1 });
  const totalPages = Math.ceil(first.total / first.pageSize);

  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, i) => getProducts({ page: i + 2 })),
  );

  return [first, ...rest].flatMap((result) => result.data.map((product) => product.id));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, productIds] = await Promise.all([getCategories(), getAllProductIds()]);

  return [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    ...categories.map((category) => ({
      url: `${SITE_URL}/?category=${encodeURIComponent(category.slug)}`,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
    ...productIds.map((id) => ({
      url: `${SITE_URL}/products/${id}`,
      changeFrequency: "daily" as const,
      priority: 0.6,
    })),
  ];
}
