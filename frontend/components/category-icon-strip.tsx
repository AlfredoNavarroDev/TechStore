import Link from "next/link";
import type { Category } from "@/lib/api-client";
import { getCategoryIcon } from "@/lib/category-icon";

// Entrada en cascada vía animation-delay por índice — sin JS, sigue siendo
// Server Component (ver spec, sección "Motion & polish").
export function CategoryIconStrip({ categories }: { categories: Category[] }) {
  if (categories.length === 0) {
    return null;
  }

  return (
    <div className="flex gap-4 overflow-x-auto pb-2">
      {categories.map((category, index) => {
        const Icon = getCategoryIcon(category.slug);
        return (
          <Link
            key={category.id}
            href={`/?category=${encodeURIComponent(category.slug)}`}
            className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 flex shrink-0 flex-col items-center gap-2 text-center"
            style={{ animationDelay: `${index * 40}ms`, animationFillMode: "backwards" }}
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors duration-200 hover:bg-primary/20">
              <Icon className="h-6 w-6" />
            </span>
            <span className="text-xs text-muted-foreground">{category.name}</span>
          </Link>
        );
      })}
    </div>
  );
}
