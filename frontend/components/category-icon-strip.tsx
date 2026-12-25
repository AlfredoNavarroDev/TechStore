import Link from "next/link";
import { LayoutGrid } from "lucide-react";
import type { Category } from "@/lib/api-client";
import { getCategoryIcon } from "@/lib/category-icon";
import { cn } from "@/lib/utils";

// Entrada en cascada vía animation-delay por índice — sin JS, sigue siendo
// Server Component (ver spec, sección "Motion & polish"). Círculos pill,
// calco del strip "Explora por categoría" del mockup Stitch (cat_logo_*).
export function CategoryIconStrip({
  categories,
  activeCategory,
}: {
  categories: Category[];
  activeCategory?: string;
}) {
  if (categories.length === 0) {
    return null;
  }

  return (
    <div className="flex gap-4 overflow-x-auto pb-2">
      <CategoryPill href="/" label="Todos" active={!activeCategory} Icon={LayoutGrid} index={0} />
      {categories.map((category, index) => (
        <CategoryPill
          key={category.id}
          href={`/?category=${encodeURIComponent(category.slug)}`}
          label={category.name}
          active={activeCategory === category.slug}
          Icon={getCategoryIcon(category.slug)}
          index={index + 1}
        />
      ))}
    </div>
  );
}

function CategoryPill({
  href,
  label,
  active,
  Icon,
  index,
}: {
  href: string;
  label: string;
  active: boolean;
  Icon: React.ComponentType<{ className?: string }>;
  index: number;
}) {
  return (
    <Link
      href={href}
      className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 group flex shrink-0 flex-col items-center gap-2 text-center"
      style={{ animationDelay: `${index * 40}ms`, animationFillMode: "backwards" }}
    >
      <span
        className={cn(
          "flex h-14 w-14 items-center justify-center rounded-full border transition-[transform,border-color] duration-150 group-hover:scale-105",
          active
            ? "border-primary bg-primary-container text-on-primary-container"
            : "border-border bg-card text-foreground group-hover:border-primary",
        )}
      >
        <Icon className="h-6 w-6" />
      </span>
      <span
        className={cn(
          "text-xs",
          active ? "font-medium text-on-primary-container" : "text-muted-foreground",
        )}
      >
        {label}
      </span>
    </Link>
  );
}
