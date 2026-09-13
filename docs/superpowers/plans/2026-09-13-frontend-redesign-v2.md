# TechStore Frontend Redesign v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Layer the "marketplace" visual language (brand, stock status, discount badges, category icons, hero, motion polish) onto the already-merged v1 shadcn foundation of TechStore's customer-facing catalog/product pages, plus a live cart-count badge fix needed to make the new bump animation honest.

**Architecture:** Extract the inline catalog card markup into a reusable `ProductCard` Server Component, add two new pure-function modules (`stock-status.ts`, `category-icon.ts`) that both server and client code can import, add two new presentational components (`CategoryIconStrip`, `HeroBanner`) composed into the existing `/` route (no new routes), and add a small `CartCountProvider` React Context so the header's cart badge reflects real-time changes instead of only the value fetched on mount.

**Tech Stack:** Next.js 16 App Router (React Server Components), TypeScript, Tailwind v4, shadcn/ui (`new-york`/`radix-nova` style, already initialized), `lucide-react`, `tw-animate-css` (already a dependency — no new animation library added), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-09-13-frontend-redesign-v2-design.md` (including its "Motion & polish" addendum)

## Global Constraints

- No backend contract changes: use only fields that already exist on `Product`/`ProductVariant`/`Category` (`frontend/lib/api-client.ts`) — `brand`, `effectiveStock`, `effectivePriceCents`, `priceCents`, `category.slug`. No new API params (`getProducts` only supports `category`/`q`/`page` — confirmed, do not add a price/brand filter UI).
- No route/URL changes: home and catalog stay the same route (`(shop)/page.tsx` → `/`). No changes to `data-testid="empty-state"` or any other existing `data-testid`/role/text that current tests assert on.
- Stock-status thresholds (frontend-only, no backend field): `effectiveStock === 0` → `"out"`, `effectiveStock < 5` → `"low"`, otherwise `"available"`.
- Motion rules (from the spec addendum): for entrance/interactive movement (scale, translate, fade) animate only `transform`/`opacity`, never layout-affecting properties (`width`/`height`/`top`/`left`); 150-300ms, `ease-out` on entrances. Cheap, non-layout color transitions (`transition-colors` on hover border/background/text, e.g. the pre-existing `hover:border-primary/50` on catalog cards) are explicitly allowed and exempt from the transform/opacity restriction — they don't cause reflow, which is what that restriction exists to prevent. Wrap any transform/scale/translate animation (not plain color transitions) so it respects `prefers-reduced-motion` (Tailwind `motion-reduce:`/`motion-safe:` variants). No new animation library — use Tailwind transitions/keyframes and the already-installed `tw-animate-css` utility classes.
- Every task must leave `npm run lint`, `npm run test -- --run`, and `npm run build` passing in `frontend/` before moving to the next task.
- Out of scope for this plan (flag to the user as a follow-up plan, not done here): homologating status badges across the 7 admin pages and the account pages to the new stock/success/warning palette. That is a separate, independent piece of work spanning many files with its own review cycle — do not fold it into these tasks.

---

### Task 1: Warning color token + `getStockStatus` helper

**Files:**
- Modify: `frontend/app/globals.css` (mirror the existing `--success`/`--success-foreground` pattern at lines 49-50, 69-73, 113-114)
- Create: `frontend/lib/stock-status.ts`
- Test: `frontend/lib/__tests__/stock-status.test.ts`

**Interfaces:**
- Produces: `export type StockStatus = "available" | "low" | "out"`, `export function getStockStatus(quantity: number): StockStatus`, `export const STOCK_STATUS_LABEL: Record<StockStatus, string>` (values: `"Disponible"`, `"Poco stock"`, `"Agotado"`).

- [ ] **Step 1: Write the failing test**

Create `frontend/lib/__tests__/stock-status.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { getStockStatus, STOCK_STATUS_LABEL } from "../stock-status";

describe("getStockStatus", () => {
  it("returns 'out' when quantity is 0", () => {
    expect(getStockStatus(0)).toBe("out");
  });

  it("returns 'low' when quantity is below 5", () => {
    expect(getStockStatus(1)).toBe("low");
    expect(getStockStatus(4)).toBe("low");
  });

  it("returns 'available' when quantity is 5 or more", () => {
    expect(getStockStatus(5)).toBe("available");
    expect(getStockStatus(100)).toBe("available");
  });
});

describe("STOCK_STATUS_LABEL", () => {
  it("has a Spanish label for every status", () => {
    expect(STOCK_STATUS_LABEL.available).toBe("Disponible");
    expect(STOCK_STATUS_LABEL.low).toBe("Poco stock");
    expect(STOCK_STATUS_LABEL.out).toBe("Agotado");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `frontend/`): `npm run test -- --run lib/__tests__/stock-status.test.ts`
Expected: FAIL — `Cannot find module '../stock-status'`

- [ ] **Step 3: Add the warning color tokens**

In `frontend/app/globals.css`, inside the `@theme inline { ... }` block (after line 50, right after `--color-success-foreground: var(--success-foreground);`), add:

```css
  --color-warning: var(--warning);
  --color-warning-foreground: var(--warning-foreground);
```

Inside `:root { ... }` (after line 73, right after the `--success-foreground` line), add:

```css
  /* Mismo criterio que --success: se usa sobre todo como text-warning, así
   * que en modo claro necesita un tono oscuro. amber-700 da ~4.6:1 sobre
   * blanco (WCAG AA). */
  --warning: oklch(0.555 0.163 48.998); /* amber-700 */
  --warning-foreground: oklch(0.985 0 0);
```

Inside `.dark { ... }` (after line 114, right after the dark-mode `--success-foreground` line), add:

```css
  --warning: oklch(0.769 0.188 70.08); /* amber-500 */
  --warning-foreground: oklch(0.141 0.005 285.823);
```

- [ ] **Step 4: Write the implementation**

Create `frontend/lib/stock-status.ts`:

```ts
// Umbral de stock definido en frontend (no existe threshold en backend):
// 0 = sin stock, <5 = poco stock, resto = disponible. Ver
// docs/superpowers/specs/2026-09-13-frontend-redesign-v2-design.md.
export type StockStatus = "available" | "low" | "out";

export function getStockStatus(quantity: number): StockStatus {
  if (quantity <= 0) return "out";
  if (quantity < 5) return "low";
  return "available";
}

export const STOCK_STATUS_LABEL: Record<StockStatus, string> = {
  available: "Disponible",
  low: "Poco stock",
  out: "Agotado",
};
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npm run test -- --run lib/__tests__/stock-status.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 6: Verify build still compiles (CSS token change)**

Run: `npm run build`
Expected: build succeeds, no CSS/type errors.

- [ ] **Step 7: Commit**

```bash
git add frontend/app/globals.css frontend/lib/stock-status.ts frontend/lib/__tests__/stock-status.test.ts
git commit -m "feat(frontend): add warning color token and getStockStatus helper"
```

---

### Task 2: Extract `ProductCard` (pure refactor, no visual change)

**Files:**
- Create: `frontend/components/product-card.tsx`
- Modify: `frontend/app/(shop)/page.tsx:1-128` (replace the inline `<li>` block with `<ProductCard />`)
- Test: `frontend/components/__tests__/product-card.test.tsx`

**Interfaces:**
- Consumes: `Product` type from `@/lib/api-client` (`frontend/lib/api-client.ts:32-40`).
- Produces: `export function ProductCard({ product }: { product: Product }): JSX.Element` — a Server Component (no `"use client"`), rendered as a `<Link>` wrapping a shadcn `Card`. Later tasks (Task 3) extend this same component/props signature — do not change the prop name (`product`) or add required props here.

This task is a **pure refactor**: the JSX inside `ProductCard` must be byte-for-byte the same markup currently in `frontend/app/(shop)/page.tsx:78-122`, just moved into its own file. No new features yet (those are Task 3).

- [ ] **Step 1: Write the failing test**

Create `frontend/components/__tests__/product-card.test.tsx`:

```tsx
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProductCard } from "../product-card";
import type { Product } from "@/lib/api-client";

const baseProduct: Product = {
  id: "p1",
  name: "Laptop ASUS TUF Gaming",
  description: null,
  brand: "ASUS",
  category: { id: "c1", name: "Laptops", slug: "laptops" },
  images: [],
  variants: [
    {
      id: "v1",
      attributes: { ram: "16GB" },
      priceCents: 509900,
      stockQuantity: 10,
      effectiveStock: 10,
      effectivePriceCents: 509900,
    },
  ],
};

describe("ProductCard", () => {
  it("renders the product name and price", () => {
    render(<ProductCard product={baseProduct} />);
    expect(screen.getByRole("heading", { name: "Laptop ASUS TUF Gaming" })).toBeInTheDocument();
    expect(screen.getByText("Desde S/ 5099.00")).toBeInTheDocument();
  });

  it("links to the product detail page", () => {
    render(<ProductCard product={baseProduct} />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/products/p1");
  });

  it("shows the strikethrough price and a discount badge when discounted", () => {
    const discounted: Product = {
      ...baseProduct,
      variants: [{ ...baseProduct.variants[0], effectivePriceCents: 449900 }],
    };
    render(<ProductCard product={discounted} />);
    expect(screen.getByText("S/ 5099.00")).toBeInTheDocument();
    expect(screen.getByText("Desde S/ 4499.00")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -- --run components/__tests__/product-card.test.tsx`
Expected: FAIL — `Cannot find module '../product-card'`

- [ ] **Step 3: Create `ProductCard` with the markup moved verbatim from the catalog page**

Create `frontend/components/product-card.tsx`:

```tsx
import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/lib/api-client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function ProductCard({ product }: { product: Product }) {
  const thumbnail = product.images[0];
  // T099 — "desde" se calcula sobre el precio efectivo (con promoción
  // aplicada si corresponde), no sobre priceCents.
  const cheapestVariant = product.variants.length
    ? product.variants.reduce((min, v) =>
        (v.effectivePriceCents ?? v.priceCents) < (min.effectivePriceCents ?? min.priceCents)
          ? v
          : min,
      )
    : null;
  const fromPriceCents = cheapestVariant
    ? (cheapestVariant.effectivePriceCents ?? cheapestVariant.priceCents)
    : null;
  const fromBasePriceCents = cheapestVariant?.priceCents ?? null;
  const hasDiscount =
    cheapestVariant !== null &&
    fromBasePriceCents !== null &&
    fromPriceCents !== null &&
    fromPriceCents < fromBasePriceCents;

  return (
    <Link href={`/products/${product.id}`}>
      <Card className="overflow-hidden transition-colors hover:border-primary/50">
        <div className="relative aspect-square w-full bg-muted">
          {thumbnail ? (
            <Image
              src={thumbnail.url}
              alt={product.name}
              fill
              sizes="(min-width: 768px) 33vw, 50vw"
              className="object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
              Sin foto
            </div>
          )}
        </div>
        <CardContent className="p-4">
          <p className="text-xs text-muted-foreground">{product.category.name}</p>
          <h2 className="font-medium text-foreground">{product.name}</h2>
          {fromPriceCents !== null && (
            <div className="mt-1 flex items-baseline gap-2">
              {hasDiscount && fromBasePriceCents !== null && (
                <span className="font-mono text-xs text-muted-foreground line-through">
                  S/ {(fromBasePriceCents / 100).toFixed(2)}
                </span>
              )}
              {hasDiscount ? (
                <Badge variant="destructive" className="font-mono">
                  Desde S/ {(fromPriceCents / 100).toFixed(2)}
                </Badge>
              ) : (
                <p className="font-mono text-sm font-semibold text-foreground">
                  Desde S/ {(fromPriceCents / 100).toFixed(2)}
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}
```

- [ ] **Step 4: Wire `ProductCard` into the catalog page**

In `frontend/app/(shop)/page.tsx`, replace the imports at the top (lines 1-7):

```tsx
import { getCategories, getProducts } from "@/lib/api-client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ProductCard } from "@/components/product-card";
```

Replace the `<ul>...</ul>` block (lines 55-125, everything between the empty-state check and its closing tag) with:

```tsx
        <ul className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3">
          {products.data.map((product) => (
            <li key={product.id}>
              <ProductCard product={product} />
            </li>
          ))}
        </ul>
```

Remove the now-unused `Image`, `Card`, `CardContent`, `Badge` imports from `page.tsx` if nothing else in the file uses them (check with a text search in the file before deleting each one).

- [ ] **Step 5: Run the new test and the existing catalog test**

Run: `npm run test -- --run components/__tests__/product-card.test.tsx app/\(shop\)/__tests__/catalog.test.tsx`
Expected: PASS (3 + 1 tests). The catalog test only checks the empty state, so it must be unaffected.

- [ ] **Step 6: Run full test suite, lint, and build**

Run: `npm run test -- --run && npm run lint && npm run build`
Expected: all pass, no unused-import lint errors.

- [ ] **Step 7: Commit**

```bash
git add frontend/components/product-card.tsx frontend/components/__tests__/product-card.test.tsx "frontend/app/(shop)/page.tsx"
git commit -m "refactor(frontend): extract ProductCard from catalog page"
```

---

### Task 3: Enrich `ProductCard` — brand, stock badge, discount %, motion

**Files:**
- Modify: `frontend/components/product-card.tsx` (from Task 2)
- Modify: `frontend/components/__tests__/product-card.test.tsx` (from Task 2)

**Interfaces:**
- Consumes: `getStockStatus`, `STOCK_STATUS_LABEL` from `@/lib/stock-status` (Task 1).
- Produces: no new exports — same `ProductCard({ product })` signature, richer output.

- [ ] **Step 1: Extend the test file with the new assertions**

Add to `frontend/components/__tests__/product-card.test.tsx` (inside the existing `describe("ProductCard", ...)` block, after the last `it`):

```tsx
  it("shows the brand when present", () => {
    render(<ProductCard product={baseProduct} />);
    expect(screen.getByText("ASUS")).toBeInTheDocument();
  });

  it("does not render a brand line when brand is null", () => {
    render(<ProductCard product={{ ...baseProduct, brand: null }} />);
    expect(screen.queryByText("ASUS")).not.toBeInTheDocument();
  });

  it("shows an 'Agotado' stock badge when effectiveStock is 0", () => {
    const outOfStock: Product = {
      ...baseProduct,
      variants: [{ ...baseProduct.variants[0], effectiveStock: 0 }],
    };
    render(<ProductCard product={outOfStock} />);
    expect(screen.getByText("Agotado")).toBeInTheDocument();
  });

  it("shows a 'Poco stock' badge when effectiveStock is below 5", () => {
    const lowStock: Product = {
      ...baseProduct,
      variants: [{ ...baseProduct.variants[0], effectiveStock: 3 }],
    };
    render(<ProductCard product={lowStock} />);
    expect(screen.getByText("Poco stock")).toBeInTheDocument();
  });

  it("shows a 'Disponible' badge when effectiveStock is 5 or more", () => {
    render(<ProductCard product={baseProduct} />);
    expect(screen.getByText("Disponible")).toBeInTheDocument();
  });

  it("shows a discount percentage badge when discounted", () => {
    const discounted: Product = {
      ...baseProduct,
      variants: [{ ...baseProduct.variants[0], effectivePriceCents: 254950 }],
    };
    render(<ProductCard product={discounted} />);
    expect(screen.getByText("-50%")).toBeInTheDocument();
  });
```

Add the import needed by the "brand null" case is already covered (spreads `baseProduct`); no new imports required in the test file.

- [ ] **Step 2: Run tests to verify the new ones fail**

Run: `npm run test -- --run components/__tests__/product-card.test.tsx`
Expected: the 3 pre-existing tests PASS, the 6 new ones FAIL (brand/badges not rendered yet).

- [ ] **Step 3: Implement the enrichment in `ProductCard`**

Replace the full contents of `frontend/components/product-card.tsx` with:

```tsx
import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/lib/api-client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getStockStatus, STOCK_STATUS_LABEL } from "@/lib/stock-status";

const STOCK_BADGE_CLASS: Record<ReturnType<typeof getStockStatus>, string> = {
  available: "text-success border-success/30",
  low: "text-warning border-warning/30",
  out: "",
};

export function ProductCard({ product }: { product: Product }) {
  const thumbnail = product.images[0];
  // T099 — "desde" se calcula sobre el precio efectivo (con promoción
  // aplicada si corresponde), no sobre priceCents.
  const cheapestVariant = product.variants.length
    ? product.variants.reduce((min, v) =>
        (v.effectivePriceCents ?? v.priceCents) < (min.effectivePriceCents ?? min.priceCents)
          ? v
          : min,
      )
    : null;
  const fromPriceCents = cheapestVariant
    ? (cheapestVariant.effectivePriceCents ?? cheapestVariant.priceCents)
    : null;
  const fromBasePriceCents = cheapestVariant?.priceCents ?? null;
  const hasDiscount =
    cheapestVariant !== null &&
    fromBasePriceCents !== null &&
    fromPriceCents !== null &&
    fromPriceCents < fromBasePriceCents;
  const discountPercent =
    hasDiscount && fromBasePriceCents !== null && fromPriceCents !== null
      ? Math.round(((fromBasePriceCents - fromPriceCents) / fromBasePriceCents) * 100)
      : null;
  const stockStatus = getStockStatus(cheapestVariant?.effectiveStock ?? 0);

  return (
    <Link href={`/products/${product.id}`} className="block active:scale-[0.98] transition-transform duration-150">
      <Card className="overflow-hidden transition-colors duration-200 hover:border-primary/50">
        <div className="relative aspect-square w-full overflow-hidden bg-muted">
          {thumbnail ? (
            <Image
              src={thumbnail.url}
              alt={product.name}
              fill
              sizes="(min-width: 768px) 33vw, 50vw"
              className="object-cover transition-transform duration-300 ease-out hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
              Sin foto
            </div>
          )}
          {discountPercent !== null && (
            <Badge variant="destructive" className="absolute right-2 top-2">
              -{discountPercent}%
            </Badge>
          )}
        </div>
        <CardContent className="p-4">
          <p className="text-xs text-muted-foreground">{product.category.name}</p>
          <h2 className="font-medium text-foreground">{product.name}</h2>
          {product.brand && (
            <p className="text-xs text-muted-foreground">{product.brand}</p>
          )}
          {fromPriceCents !== null && (
            <div className="mt-1 flex items-baseline gap-2">
              {hasDiscount && fromBasePriceCents !== null && (
                <span className="font-mono text-xs text-muted-foreground line-through">
                  S/ {(fromBasePriceCents / 100).toFixed(2)}
                </span>
              )}
              {hasDiscount ? (
                <Badge variant="destructive" className="font-mono">
                  Desde S/ {(fromPriceCents / 100).toFixed(2)}
                </Badge>
              ) : (
                <p className="font-mono text-sm font-semibold text-foreground">
                  Desde S/ {(fromPriceCents / 100).toFixed(2)}
                </p>
              )}
            </div>
          )}
          <Badge
            variant={stockStatus === "out" ? "destructive" : "outline"}
            className={`mt-2 ${STOCK_BADGE_CLASS[stockStatus]}`}
          >
            {STOCK_STATUS_LABEL[stockStatus]}
          </Badge>
        </CardContent>
      </Card>
    </Link>
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm run test -- --run components/__tests__/product-card.test.tsx`
Expected: PASS (9 tests). Note the "-50%" test: base 5099.00, effective 2549.50 → `(509900-254950)/509900 = 0.5` → `-50%`.

- [ ] **Step 5: Run full suite, lint, build**

Run: `npm run test -- --run && npm run lint && npm run build`
Expected: all pass.

- [ ] **Step 6: Manual check (motion-safe)**

Run `npm run dev` in `frontend/`, open `/` in a browser, confirm: hovering a product card image zooms slightly and the card border tints toward the primary color; clicking a card shows a brief press-down scale before navigating. Confirm in both light and dark mode (theme toggle in header). Stop the dev server after checking.

- [ ] **Step 7: Commit**

```bash
git add frontend/components/product-card.tsx frontend/components/__tests__/product-card.test.tsx
git commit -m "feat(frontend): add brand, stock badge, discount %, and press/hover motion to ProductCard"
```

---

### Task 4: `CategoryIconStrip` component

**Files:**
- Create: `frontend/lib/category-icon.ts`
- Create: `frontend/components/category-icon-strip.tsx`
- Modify: `frontend/app/(shop)/page.tsx` (wire the strip in above the search form)
- Test: `frontend/lib/__tests__/category-icon.test.ts`
- Test: `frontend/components/__tests__/category-icon-strip.test.tsx`

**Interfaces:**
- Consumes: `Category` type from `@/lib/api-client` (`id`, `name`, `slug`).
- Produces: `export function getCategoryIcon(slug: string): LucideIcon` (from `frontend/lib/category-icon.ts`); `export function CategoryIconStrip({ categories }: { categories: Category[] })` (Server Component).

- [ ] **Step 1: Write the failing test for the icon-matching function**

Create `frontend/lib/__tests__/category-icon.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { Laptop, Gamepad2, Monitor, Mouse, Printer, Cpu, Box } from "lucide-react";
import { getCategoryIcon } from "../category-icon";

describe("getCategoryIcon", () => {
  it("matches laptop/notebook slugs to the Laptop icon", () => {
    expect(getCategoryIcon("laptops")).toBe(Laptop);
    expect(getCategoryIcon("notebooks-14")).toBe(Laptop);
  });

  it("matches gamer/gaming slugs to the Gamepad2 icon", () => {
    expect(getCategoryIcon("gamer")).toBe(Gamepad2);
    expect(getCategoryIcon("laptops-gaming")).toBe(Gamepad2);
  });

  it("matches monitor slugs to the Monitor icon", () => {
    expect(getCategoryIcon("monitores")).toBe(Monitor);
  });

  it("matches peripheral slugs to the Mouse icon", () => {
    expect(getCategoryIcon("perifericos")).toBe(Mouse);
    expect(getCategoryIcon("teclados-y-mouse")).toBe(Mouse);
  });

  it("matches printer slugs to the Printer icon", () => {
    expect(getCategoryIcon("impresoras")).toBe(Printer);
  });

  it("matches desktop/pc slugs to the Cpu icon", () => {
    expect(getCategoryIcon("computadoras-de-escritorio")).toBe(Cpu);
  });

  it("falls back to Box for an unmapped slug", () => {
    expect(getCategoryIcon("cables-y-adaptadores")).toBe(Box);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -- --run lib/__tests__/category-icon.test.ts`
Expected: FAIL — `Cannot find module '../category-icon'`

- [ ] **Step 3: Implement `getCategoryIcon`**

Create `frontend/lib/category-icon.ts`:

```ts
import { Laptop, Gamepad2, Monitor, Mouse, Printer, Cpu, Box, type LucideIcon } from "lucide-react";

// No hay campo de ícono en Category (backend: solo id/name/slug), así que
// resolvemos por coincidencia de palabra clave en el slug. Fallback a Box
// para cualquier categoría que un admin cree y no matchee ninguna regla.
const KEYWORD_ICONS: Array<{ keywords: string[]; icon: LucideIcon }> = [
  { keywords: ["gamer", "gaming"], icon: Gamepad2 },
  { keywords: ["laptop", "notebook"], icon: Laptop },
  { keywords: ["monitor", "pantalla"], icon: Monitor },
  { keywords: ["periferico", "perifericos", "mouse", "teclado"], icon: Mouse },
  { keywords: ["impresora", "printer"], icon: Printer },
  { keywords: ["computadora", "desktop", "escritorio", "torre", "pc"], icon: Cpu },
];

export function getCategoryIcon(slug: string): LucideIcon {
  const normalized = slug.toLowerCase();
  for (const { keywords, icon } of KEYWORD_ICONS) {
    if (keywords.some((keyword) => normalized.includes(keyword))) {
      return icon;
    }
  }
  return Box;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test -- --run lib/__tests__/category-icon.test.ts`
Expected: PASS (7 tests). Note gaming check order: `["gamer","gaming"]` is checked before `["laptop","notebook"]`, so `"laptops-gaming"` matches Gamepad2 first — matches the test above.

- [ ] **Step 5: Write the failing test for the strip component**

Create `frontend/components/__tests__/category-icon-strip.test.tsx`:

```tsx
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { CategoryIconStrip } from "../category-icon-strip";
import type { Category } from "@/lib/api-client";

const categories: Category[] = [
  { id: "c1", name: "Laptops", slug: "laptops" },
  { id: "c2", name: "Monitores", slug: "monitores" },
];

describe("CategoryIconStrip", () => {
  it("renders one link per category", () => {
    render(<CategoryIconStrip categories={categories} />);
    expect(screen.getByRole("link", { name: /laptops/i })).toHaveAttribute(
      "href",
      "/?category=laptops",
    );
    expect(screen.getByRole("link", { name: /monitores/i })).toHaveAttribute(
      "href",
      "/?category=monitores",
    );
  });

  it("renders nothing when there are no categories", () => {
    const { container } = render(<CategoryIconStrip categories={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
```

- [ ] **Step 6: Run test to verify it fails**

Run: `npm run test -- --run components/__tests__/category-icon-strip.test.tsx`
Expected: FAIL — `Cannot find module '../category-icon-strip'`

- [ ] **Step 7: Implement `CategoryIconStrip`**

Create `frontend/components/category-icon-strip.tsx`:

```tsx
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
            href={`/?category=${category.slug}`}
            className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 flex shrink-0 flex-col items-center gap-2 text-center"
            style={{ animationDelay: `${index * 40}ms`, animationFillMode: "backwards" }}
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors duration-200 hover:bg-primary/20">
              <Icon className="h-6 w-6" strokeWidth={1.5} />
            </span>
            <span className="text-xs text-muted-foreground">{category.name}</span>
          </Link>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 8: Run test to verify it passes**

Run: `npm run test -- --run components/__tests__/category-icon-strip.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 9: Wire `CategoryIconStrip` into the catalog page**

In `frontend/app/(shop)/page.tsx`, add the import:

```tsx
import { CategoryIconStrip } from "@/components/category-icon-strip";
```

Insert it right after the `<h1>` and before the `<form>` (i.e., between the current lines for the title and the search form):

```tsx
      <h1 className="text-2xl font-semibold text-foreground">
        Catálogo
      </h1>

      <div className="mt-6">
        <CategoryIconStrip categories={categories} />
      </div>

      <form className="mt-6 flex flex-wrap gap-3">
```

- [ ] **Step 10: Run full suite, lint, build**

Run: `npm run test -- --run && npm run lint && npm run build`
Expected: all pass.

- [ ] **Step 11: Commit**

```bash
git add frontend/lib/category-icon.ts frontend/lib/__tests__/category-icon.test.ts frontend/components/category-icon-strip.tsx frontend/components/__tests__/category-icon-strip.test.tsx "frontend/app/(shop)/page.tsx"
git commit -m "feat(frontend): add CategoryIconStrip to the catalog page"
```

---

### Task 5: `HeroBanner` component

**Files:**
- Create: `frontend/components/hero-banner.tsx`
- Modify: `frontend/app/(shop)/page.tsx` (wire the hero in above `CategoryIconStrip`, add `id="catalogo"` anchor to the product grid section)
- Test: `frontend/components/__tests__/hero-banner.test.tsx`

**Interfaces:**
- Produces: `export function HeroBanner()` — a static Server Component, no props.

- [ ] **Step 1: Write the failing test**

Create `frontend/components/__tests__/hero-banner.test.tsx`:

```tsx
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { HeroBanner } from "../hero-banner";

describe("HeroBanner", () => {
  it("renders the headline and a CTA linking to the catalog anchor", () => {
    render(<HeroBanner />);
    expect(
      screen.getByRole("heading", { name: /todo lo que tu setup necesita/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ver catálogo/i })).toHaveAttribute(
      "href",
      "#catalogo",
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -- --run components/__tests__/hero-banner.test.tsx`
Expected: FAIL — `Cannot find module '../hero-banner'`

- [ ] **Step 3: Implement `HeroBanner`**

Create `frontend/components/hero-banner.tsx`:

```tsx
import Link from "next/link";
import { Button } from "@/components/ui/button";

// Banner estático (sin CMS, ver spec) — una sola entrada al montar, sin
// parallax/scroll-hijack: es funcional (lleva al grid), no un show.
export function HeroBanner() {
  return (
    <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500 rounded-xl border border-border bg-primary/5 px-6 py-10 text-center sm:px-10 sm:text-left">
      <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">
        Todo lo que tu setup necesita, en un solo lugar
      </h1>
      <p className="mt-2 max-w-prose text-sm text-muted-foreground">
        Laptops, componentes y accesorios con stock real y precios actualizados.
      </p>
      <Button asChild className="mt-4 active:scale-[0.97] transition-transform duration-150">
        <Link href="#catalogo">Ver catálogo</Link>
      </Button>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test -- --run components/__tests__/hero-banner.test.tsx`
Expected: PASS (1 test).

- [ ] **Step 5: Wire `HeroBanner` into the catalog page and add the anchor**

In `frontend/app/(shop)/page.tsx`, add the import:

```tsx
import { HeroBanner } from "@/components/hero-banner";
```

Replace the current `<h1>...</h1>` heading (the one from Task 4, Step 9) with:

```tsx
      <HeroBanner />

      <div className="mt-6">
        <CategoryIconStrip categories={categories} />
      </div>
```

Add `id="catalogo"` to the product grid's wrapping element. Since the grid currently renders directly under the `<div className="mx-auto w-full max-w-7xl px-6 py-10">` root, wrap the empty-state/grid conditional block in a `<div id="catalogo" className="mt-8">` and move the `mt-8`/`mt-10` margins already present on the `<ul>`/`<p data-testid="empty-state">` down to this wrapper instead (so spacing stays the same, just the anchor moves up a level):

```tsx
      <div id="catalogo" className="mt-8">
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
```

- [ ] **Step 6: Run the catalog test to confirm the empty state still works**

Run: `npm run test -- --run "app/(shop)/__tests__/catalog.test.tsx"`
Expected: PASS — `getByTestId("empty-state")` still finds the paragraph (same `data-testid`, just nested one level deeper).

- [ ] **Step 7: Run full suite, lint, build**

Run: `npm run test -- --run && npm run lint && npm run build`
Expected: all pass.

- [ ] **Step 8: Manual check**

Run `npm run dev`, open `/`, confirm the hero fades/slides in once on load, the "Ver catálogo" button scrolls to the product grid, and nothing renders twice. Check with the OS-level "reduce motion" setting on (or Chrome DevTools → Rendering → "Emulate CSS prefers-reduced-motion: reduce") that the hero appears instantly with no slide. Stop the dev server after checking.

- [ ] **Step 9: Commit**

```bash
git add frontend/components/hero-banner.tsx frontend/components/__tests__/hero-banner.test.tsx "frontend/app/(shop)/page.tsx"
git commit -m "feat(frontend): add HeroBanner to the catalog page"
```

---

### Task 6: Stock badge in product detail (`VariantSelector`)

**Files:**
- Modify: `frontend/app/(shop)/products/[id]/components/variant-selector.tsx:94-98`
- Create: `frontend/app/(shop)/products/[id]/components/__tests__/variant-selector.test.tsx`

**Interfaces:**
- Consumes: `getStockStatus`, `STOCK_STATUS_LABEL` from `@/lib/stock-status` (Task 1); `Badge` from `@/components/ui/badge`.

- [ ] **Step 1: Write the failing test**

Create `frontend/app/(shop)/products/[id]/components/__tests__/variant-selector.test.tsx`:

```tsx
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { VariantSelector } from "../variant-selector";
import type { ProductVariant } from "@/lib/api-client";

const useSessionMock = vi.fn();
vi.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
}));
vi.mock("@/lib/cart-client", () => ({
  addCartItem: vi.fn(),
}));

const baseVariant: ProductVariant = {
  id: "v1",
  attributes: { ram: "16GB" },
  priceCents: 100000,
  stockQuantity: 10,
  effectiveStock: 10,
};

describe("VariantSelector stock badge", () => {
  it("shows 'Disponible' when effectiveStock is 5 or more", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    render(<VariantSelector variants={[baseVariant]} />);
    expect(screen.getByText("Disponible")).toBeInTheDocument();
  });

  it("shows 'Poco stock' when effectiveStock is below 5", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    render(<VariantSelector variants={[{ ...baseVariant, effectiveStock: 2 }]} />);
    expect(screen.getByText("Poco stock")).toBeInTheDocument();
  });

  it("shows 'Agotado' when effectiveStock is 0", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    render(<VariantSelector variants={[{ ...baseVariant, effectiveStock: 0 }]} />);
    expect(screen.getByText("Agotado")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -- --run "app/(shop)/products/[id]/components/__tests__/variant-selector.test.tsx"`
Expected: FAIL — `getByText("Disponible")` finds nothing (current text is `"10 en stock"`).

- [ ] **Step 3: Replace the plain stock text with a `Badge`**

In `frontend/app/(shop)/products/[id]/components/variant-selector.tsx`, add the import (after line 7):

```tsx
import { Badge } from "@/components/ui/badge";
import { getStockStatus, STOCK_STATUS_LABEL } from "@/lib/stock-status";
```

Replace lines 94-98 (the `<p className="mt-1 text-sm text-muted-foreground">...</p>` block showing "X en stock" / "Sin stock") with:

```tsx
      <Badge
        variant={
          getStockStatus(selected.effectiveStock ?? selected.stockQuantity) === "out"
            ? "destructive"
            : "outline"
        }
        className={`mt-1 ${
          getStockStatus(selected.effectiveStock ?? selected.stockQuantity) === "available"
            ? "text-success border-success/30"
            : getStockStatus(selected.effectiveStock ?? selected.stockQuantity) === "low"
              ? "text-warning border-warning/30"
              : ""
        }`}
      >
        {STOCK_STATUS_LABEL[getStockStatus(selected.effectiveStock ?? selected.stockQuantity)]}
      </Badge>
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test -- --run "app/(shop)/products/[id]/components/__tests__/variant-selector.test.tsx"`
Expected: PASS (3 tests).

- [ ] **Step 5: Run full suite, lint, build**

Run: `npm run test -- --run && npm run lint && npm run build`
Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add "frontend/app/(shop)/products/[id]/components/variant-selector.tsx" "frontend/app/(shop)/products/[id]/components/__tests__/variant-selector.test.tsx"
git commit -m "feat(frontend): show stock-status badge on product detail variant selector"
```

---

### Task 7: Live cart-count context + badge bump animation

The header currently fetches the cart count once on mount (`frontend/components/site-header.tsx:35-56`) via local `useState`, so adding an item from the product page never updates the header badge until a full reload. This task adds a small shared context so the badge reflects the real count returned by `addCartItem`, and adds the "bump" animation promised by the spec's motion addendum (which needs a real count change to be honest, not decorative).

**Files:**
- Create: `frontend/lib/cart-count-context.tsx`
- Test: `frontend/lib/__tests__/cart-count-context.test.tsx`
- Modify: `frontend/app/providers.tsx`
- Modify: `frontend/components/site-header.tsx:1-56` (and the cart badge JSX at lines 92-101)
- Modify: `frontend/components/__tests__/site-header.test.tsx` (wrap every `render(<SiteHeader />)` call)
- Modify: `frontend/app/(shop)/products/[id]/components/variant-selector.tsx` (the `handleAddToCart` function)
- Modify: `frontend/app/(shop)/products/[id]/components/__tests__/variant-selector.test.tsx` (from Task 6 — wrap renders, update the `addCartItem` mock to return a cart)

**Interfaces:**
- Produces: `export function CartCountProvider({ children }: { children: React.ReactNode })`, `export function useCartCount(): { count: number; setCount: (count: number) => void }`.

- [ ] **Step 1: Write the failing test for the context**

Create `frontend/lib/__tests__/cart-count-context.test.tsx`:

```tsx
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CartCountProvider, useCartCount } from "../cart-count-context";

function Consumer() {
  const { count, setCount } = useCartCount();
  return (
    <div>
      <span data-testid="count">{count}</span>
      <button onClick={() => setCount(3)}>set to 3</button>
    </div>
  );
}

describe("CartCountProvider / useCartCount", () => {
  it("starts at 0 and updates when setCount is called", async () => {
    render(
      <CartCountProvider>
        <Consumer />
      </CartCountProvider>,
    );
    expect(screen.getByTestId("count")).toHaveTextContent("0");

    await userEvent.click(screen.getByRole("button", { name: "set to 3" }));

    expect(screen.getByTestId("count")).toHaveTextContent("3");
  });

  it("throws when used outside a CartCountProvider", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Consumer />)).toThrow(
      "useCartCount must be used within a CartCountProvider",
    );
    consoleError.mockRestore();
  });
});
```

Add `import { vi } from "vitest";` to the top import line (change `import { describe, expect, it } from "vitest";` to `import { describe, expect, it, vi } from "vitest";`).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -- --run lib/__tests__/cart-count-context.test.tsx`
Expected: FAIL — `Cannot find module '../cart-count-context'`

- [ ] **Step 3: Implement the context**

Create `frontend/lib/cart-count-context.tsx`:

```tsx
"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

interface CartCountContextValue {
  count: number;
  setCount: (count: number) => void;
}

const CartCountContext = createContext<CartCountContextValue | null>(null);

export function CartCountProvider({ children }: { children: ReactNode }) {
  const [count, setCount] = useState(0);
  return (
    <CartCountContext.Provider value={{ count, setCount }}>
      {children}
    </CartCountContext.Provider>
  );
}

export function useCartCount(): CartCountContextValue {
  const ctx = useContext(CartCountContext);
  if (!ctx) {
    throw new Error("useCartCount must be used within a CartCountProvider");
  }
  return ctx;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test -- --run lib/__tests__/cart-count-context.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 5: Wire the provider into `Providers`**

Replace the full contents of `frontend/app/providers.tsx` with:

```tsx
"use client";

import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";
import { CartCountProvider } from "@/lib/cart-count-context";

// Boundary aparte porque el root layout es Server Component y SessionProvider/ThemeProvider usan contexto de React.
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <CartCountProvider>{children}</CartCountProvider>
      </ThemeProvider>
    </SessionProvider>
  );
}
```

- [ ] **Step 6: Update `site-header.test.tsx` to wrap every render in the provider**

In `frontend/components/__tests__/site-header.test.tsx`, add the import (after the `SiteHeader` import on line 14):

```tsx
import { CartCountProvider } from "@/lib/cart-count-context";
```

Add this helper right after the imports, before `describe("SiteHeader", ...)`:

```tsx
function renderHeader() {
  return render(
    <CartCountProvider>
      <SiteHeader />
    </CartCountProvider>,
  );
}
```

Replace every occurrence of `render(<SiteHeader />)` in this file (there are 6: lines 19, 29, 47, 60, 73, 82 per the current file — replace each one) with `renderHeader()`.

- [ ] **Step 7: Run the header tests to confirm they still pass (regression check before changing site-header.tsx)**

Run: `npm run test -- --run components/__tests__/site-header.test.tsx`
Expected: PASS (5 tests) — this confirms the provider wrapper doesn't break existing behavior before we touch the component itself.

- [ ] **Step 8: Add a failing test that the header updates when the shared count changes**

Add the import (with the other imports at the top of the file, after the `SiteHeader` and `CartCountProvider` imports):

```tsx
import { useCartCount } from "@/lib/cart-count-context";
```

Add this helper component at module scope, after the `renderHeader` helper from Step 6:

```tsx
function CartCountBumper({ to }: { to: number }) {
  const { setCount } = useCartCount();
  return <button onClick={() => setCount(to)}>bump to {to}</button>;
}
```

Add this test inside `describe("SiteHeader", ...)`, after the existing tests:

```tsx
  it("updates the cart badge when the shared count changes elsewhere in the tree", async () => {
    useSessionMock.mockReturnValue({
      data: { role: "CUSTOMER", accessToken: "tok", user: { name: "Ana" } },
      status: "authenticated",
    });
    render(
      <CartCountProvider>
        <SiteHeader />
        <CartCountBumper to={2} />
      </CartCountProvider>,
    );

    expect(screen.queryByText("2")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "bump to 2" }));

    expect(await screen.findByText("2")).toBeInTheDocument();
  });
```

This exercises exactly the bug being fixed: something outside `SiteHeader` (here, the test's `CartCountBumper`; in the real app, `VariantSelector` after a successful add-to-cart) changes the shared count, and the header's badge reflects it without a remount. The animation class itself is not asserted here since jsdom does not run CSS transitions — the manual check in Step 14 covers the visual behavior.

- [ ] **Step 9: Run the new test to verify it fails**

Run: `npm run test -- --run components/__tests__/site-header.test.tsx`
Expected: FAIL on the new test — `SiteHeader` still uses its own local `useState(0)` (from before Step 6's wrapper change, the component itself is untouched), so the badge reflects only what `getCart` returned on mount, never `CartCountBumper`'s `setCount(2)`.

- [ ] **Step 10: Modify `site-header.tsx` to consume the shared context**

In `frontend/components/site-header.tsx`, add the import (after line 19):

```tsx
import { useCartCount } from "@/lib/cart-count-context";
```

Replace lines 33-56 (the `SiteHeader` function's session/state setup) with:

```tsx
export function SiteHeader() {
  const { data: session, status } = useSession();
  const { count: cartCount, setCount: setCartCount } = useCartCount();
  const previousCount = useRef(cartCount);
  const [isBumping, setIsBumping] = useState(false);

  useEffect(() => {
    if (status !== "authenticated" || !session?.accessToken) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCartCount(0);
      return;
    }
    let cancelled = false;
    getCart(session.accessToken)
      .then((cart) => {
        if (!cancelled) {
          setCartCount(cart.items.reduce((sum, item) => sum + item.quantity, 0));
        }
      })
      .catch(() => {
        if (!cancelled) setCartCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [status, session?.accessToken, setCartCount]);

  useEffect(() => {
    if (cartCount > previousCount.current) {
      setIsBumping(true);
      const timeout = setTimeout(() => setIsBumping(false), 300);
      previousCount.current = cartCount;
      return () => clearTimeout(timeout);
    }
    previousCount.current = cartCount;
  }, [cartCount]);
```

Add `useRef` to the React import at the top of the file (line 4 currently `import { useEffect, useState } from "react";` becomes `import { useEffect, useRef, useState } from "react";`).

Replace the cart `Badge` JSX (lines 95-98, inside the cart `Link`) with:

```tsx
              {cartCount > 0 && (
                <Badge
                  className={`absolute -right-1 -top-1 h-4 min-w-4 justify-center rounded-full px-1 text-[10px] transition-transform duration-200 motion-safe:${
                    isBumping ? "scale-125" : "scale-100"
                  }`}
                >
                  {cartCount}
                </Badge>
              )}
```

- [ ] **Step 11: Run the site-header test suite to verify it now passes**

Run: `npm run test -- --run components/__tests__/site-header.test.tsx`
Expected: PASS (6 tests — the 5 original ones plus the new bump-propagation test from Step 8).

- [ ] **Step 12: Update `VariantSelector` to publish the real count from the `addCartItem` response**

In `frontend/app/(shop)/products/[id]/components/variant-selector.tsx`, add the import (with the other imports near the top):

```tsx
import { useCartCount } from "@/lib/cart-count-context";
```

Inside the `VariantSelector` function, add the hook call (right after the existing `useState` calls, e.g. after the `addStatus` state line):

```tsx
  const { setCount } = useCartCount();
```

Replace the body of `handleAddToCart`'s try block:

```tsx
    try {
      await addCartItem(session.accessToken, selected.id, quantity);
      setAddStatus({ kind: "success" });
    } catch (err) {
```

with:

```tsx
    try {
      const updatedCart = await addCartItem(session.accessToken, selected.id, quantity);
      setCount(updatedCart.items.reduce((sum, item) => sum + item.quantity, 0));
      setAddStatus({ kind: "success" });
    } catch (err) {
```

- [ ] **Step 13: Update the Task 6 `variant-selector.test.tsx` for the new dependency**

In `frontend/app/(shop)/products/[id]/components/__tests__/variant-selector.test.tsx` (created in Task 6), add the import:

```tsx
import { CartCountProvider } from "@/lib/cart-count-context";
```

Change the `vi.mock("@/lib/cart-client", ...)` to return a resolved cart (needed now that `handleAddToCart` reads `.items` off the response):

```tsx
vi.mock("@/lib/cart-client", () => ({
  addCartItem: vi.fn().mockResolvedValue({ items: [] }),
}));
```

Wrap every `render(<VariantSelector ... />)` call in the file with `<CartCountProvider>`, e.g.:

```tsx
render(
  <CartCountProvider>
    <VariantSelector variants={[baseVariant]} />
  </CartCountProvider>,
);
```

- [ ] **Step 14: Run the full test suite**

Run: `npm run test -- --run`
Expected: all tests pass, including the updated `site-header.test.tsx` and `variant-selector.test.tsx`.

- [ ] **Step 15: Run lint and build**

Run: `npm run lint && npm run build`
Expected: both pass.

- [ ] **Step 16: Manual check**

Run `npm run dev`. Log in as a customer, open a product detail page, note the header cart badge count (or its absence). Click "Agregar al carrito". Confirm the header badge appears/updates immediately (no page reload) and briefly scales up before settling — check in both light and dark mode, and with reduced-motion emulated (the bump should be instant/skipped, per `motion-safe:`). Stop the dev server after checking.

- [ ] **Step 17: Commit**

```bash
git add frontend/lib/cart-count-context.tsx frontend/lib/__tests__/cart-count-context.test.tsx frontend/app/providers.tsx frontend/components/site-header.tsx frontend/components/__tests__/site-header.test.tsx "frontend/app/(shop)/products/[id]/components/variant-selector.tsx" "frontend/app/(shop)/products/[id]/components/__tests__/variant-selector.test.tsx"
git commit -m "feat(frontend): live cart-count context with bump animation on add-to-cart"
```

---

## Self-Review Notes

- **Spec coverage:** `ProductCard` brand/stock/discount (Task 3), `CategoryIconStrip` (Task 4), `HeroBanner` (Task 5), stock-status helper (Task 1), product-detail stock badge (Task 6) all map directly to spec sections. Motion addendum rules (transform/opacity only, motion-safe, 150-300ms, ease-out, isolated Client Component leaves) are applied in Tasks 3-5 and 7. The spec's "homologar badges en admin/cuentas" item is explicitly deferred (see Global Constraints) rather than silently dropped.
- **Type/signature consistency:** `getStockStatus(quantity: number): StockStatus` and `STOCK_STATUS_LABEL` (Task 1) are used with identical names/signatures in Task 3 and Task 6. `getCategoryIcon(slug: string): LucideIcon` (Task 4) has no other consumers. `useCartCount()` returning `{ count, setCount }` (Task 7) is defined once and consumed identically in `site-header.tsx` and `variant-selector.tsx`.
- **No placeholders:** every step has literal code, exact file paths, and concrete copy (hero headline/CTA text) rather than TBD markers.
