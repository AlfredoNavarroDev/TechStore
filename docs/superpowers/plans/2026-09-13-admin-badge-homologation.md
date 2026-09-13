# Admin/Account Status Badge Homologation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every status/state badge across the admin panel and account pages share one semantic palette (success/warning/destructive/secondary), remove the 3x-duplicated order-status logic, and give admin/products its first stock color indicator — closing the item explicitly deferred out of `docs/superpowers/plans/2026-09-13-frontend-redesign-v2.md`.

**Architecture:** Extract two small shared modules — `lib/order-status.ts` (label + badge-props lookup for `OrderStatus`, replacing three byte-identical copies) and `components/active-badge.tsx` (a presentational `active`/`inactive` badge, replacing three byte-identical inline blocks) — then wire each of their consumers to use the shared version instead of local duplicates. Finally, apply the already-existing `getStockStatus`/`STOCK_STATUS_LABEL` helper (from the frontend-redesign-v2 plan) to the one place in admin/products that shows stock with zero color treatment today.

**Tech Stack:** Next.js 16 App Router, TypeScript, Tailwind v4, shadcn/ui `Badge`, Vitest + Testing Library. No new dependencies.

**Spec:** This plan has no separate spec document — it implements the item explicitly deferred in `docs/superpowers/specs/2026-09-13-frontend-redesign-v2-design.md`'s "Motion & polish" addendum ("homologating status badges across the 7 admin pages and the account pages"). The design decisions below are the spec for this plan.

## Sequencing dependency (read first)

**This plan must run in a worktree branched from `main` AFTER `docs/superpowers/plans/2026-09-13-frontend-redesign-v2.md` has been merged to `main`** (or at minimum after that plan's Task 1 has landed). Task 3 of this plan imports `getStockStatus`/`STOCK_STATUS_LABEL` from `frontend/lib/stock-status.ts`, and the `--warning`/`--warning-foreground` CSS tokens this plan's Task 2 relies on are also added by that plan's Task 1. Starting this plan's worktree before that merge will make Task 3 impossible and Task 2 reference a token that doesn't exist yet.

## Global Constraints

- No backend contract changes. No changes to `OrderStatus`/`Coupon`/`Promotion`/`PickupLocation`/`Product` types in `frontend/lib/api-client.ts`.
- No visual regression on Task 1 (pure extraction — badge output must be byte-identical to today before any recolor happens in Task 2).
- Every task must leave `npm run lint`, `npm run test -- --run`, and `npm run build` passing in `frontend/` before moving to the next task.
- Spanish gender agreement must be preserved: "Activo"/"Inactivo" for `Coupon` (masculine "cupón"), "Activa"/"Inactiva" for `Promotion` and `PickupLocation` (feminine "promoción"/"sucursal"). The shared `ActiveBadge` component takes the labels as props — it does not hardcode one gender.
- Color mapping decision for order status (binding for this plan, since there's no separate spec): `PENDING_PAYMENT` → warning (was neutral `secondary`, and it is the one status that genuinely needs attention); `PAID`, `DELIVERED`, `PICKED_UP` → success (was the ambiguous `default`/primary-blue, which conflated "completed successfully" with "primary action" — a real inconsistency, not a stylistic preference); `PREPARING`, `OUT_FOR_DELIVERY`, `READY_FOR_PICKUP` → unchanged `secondary` (neutral, still in progress); `CANCELLED` → unchanged `destructive`.

---

### Task 1: Extract `lib/order-status.ts` (pure refactor, no visual change)

**Files:**
- Create: `frontend/lib/order-status.ts`
- Test: `frontend/lib/__tests__/order-status.test.ts`
- Modify: `frontend/app/admin/orders/page.tsx:1-59` (imports + remove local consts + use shared ones)
- Modify: `frontend/app/(account)/orders/page.tsx:1-38` (same)
- Modify: `frontend/app/delivery/page.tsx:1-50` (same)

**Interfaces:**
- Consumes: `OrderStatus` type from `@/lib/api-client`.
- Produces: `export const ORDER_STATUS_LABEL: Record<OrderStatus, string>`, `export const ORDER_STATUS_BADGE_VARIANT: Record<OrderStatus, "default" | "secondary" | "destructive">` — identical shape and values to what each of the 3 files has today. Task 2 replaces `ORDER_STATUS_BADGE_VARIANT` with a richer function; do not treat its name as final outside this task.

This task changes **zero pixels** — it only centralizes three copies of the same object into one module. Verification is that all three pages render exactly as before.

- [ ] **Step 1: Write the failing test**

Create `frontend/lib/__tests__/order-status.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { ORDER_STATUS_LABEL, ORDER_STATUS_BADGE_VARIANT } from "../order-status";
import type { OrderStatus } from "../api-client";

const ALL_STATUSES: OrderStatus[] = [
  "PENDING_PAYMENT",
  "PAID",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "READY_FOR_PICKUP",
  "PICKED_UP",
  "CANCELLED",
];

describe("ORDER_STATUS_LABEL", () => {
  it("has a Spanish label for all 8 OrderStatus values", () => {
    for (const status of ALL_STATUSES) {
      expect(typeof ORDER_STATUS_LABEL[status]).toBe("string");
      expect(ORDER_STATUS_LABEL[status].length).toBeGreaterThan(0);
    }
  });

  it("matches the exact labels used today", () => {
    expect(ORDER_STATUS_LABEL.PENDING_PAYMENT).toBe("Pago pendiente");
    expect(ORDER_STATUS_LABEL.PAID).toBe("Pagado");
    expect(ORDER_STATUS_LABEL.PREPARING).toBe("En preparación");
    expect(ORDER_STATUS_LABEL.OUT_FOR_DELIVERY).toBe("En camino");
    expect(ORDER_STATUS_LABEL.DELIVERED).toBe("Entregado");
    expect(ORDER_STATUS_LABEL.READY_FOR_PICKUP).toBe("Listo para retiro");
    expect(ORDER_STATUS_LABEL.PICKED_UP).toBe("Retirado");
    expect(ORDER_STATUS_LABEL.CANCELLED).toBe("Cancelado");
  });
});

describe("ORDER_STATUS_BADGE_VARIANT", () => {
  it("matches today's variant mapping exactly (pure extraction, no recolor yet)", () => {
    expect(ORDER_STATUS_BADGE_VARIANT.PENDING_PAYMENT).toBe("secondary");
    expect(ORDER_STATUS_BADGE_VARIANT.PAID).toBe("secondary");
    expect(ORDER_STATUS_BADGE_VARIANT.PREPARING).toBe("secondary");
    expect(ORDER_STATUS_BADGE_VARIANT.OUT_FOR_DELIVERY).toBe("secondary");
    expect(ORDER_STATUS_BADGE_VARIANT.DELIVERED).toBe("default");
    expect(ORDER_STATUS_BADGE_VARIANT.READY_FOR_PICKUP).toBe("secondary");
    expect(ORDER_STATUS_BADGE_VARIANT.PICKED_UP).toBe("default");
    expect(ORDER_STATUS_BADGE_VARIANT.CANCELLED).toBe("destructive");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `frontend/`): `npm run test -- --run lib/__tests__/order-status.test.ts`
Expected: FAIL — `Cannot find module '../order-status'`

- [ ] **Step 3: Implement `lib/order-status.ts`**

Create `frontend/lib/order-status.ts`:

```ts
import type { OrderStatus } from "./api-client";

// Extraído de 3 copias byte-idénticas (admin/orders, (account)/orders,
// delivery) — ver docs/superpowers/plans/2026-09-13-admin-badge-homologation.md.
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Pago pendiente",
  PAID: "Pagado",
  PREPARING: "En preparación",
  OUT_FOR_DELIVERY: "En camino",
  DELIVERED: "Entregado",
  READY_FOR_PICKUP: "Listo para retiro",
  PICKED_UP: "Retirado",
  CANCELLED: "Cancelado",
};

// Mapeo original (pre-homologación) — Task 2 de este plan lo reemplaza por
// getOrderStatusBadgeProps con colores semánticos reales.
export const ORDER_STATUS_BADGE_VARIANT: Record<
  OrderStatus,
  "default" | "secondary" | "destructive"
> = {
  PENDING_PAYMENT: "secondary",
  PAID: "secondary",
  PREPARING: "secondary",
  OUT_FOR_DELIVERY: "secondary",
  DELIVERED: "default",
  READY_FOR_PICKUP: "secondary",
  PICKED_UP: "default",
  CANCELLED: "destructive",
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test -- --run lib/__tests__/order-status.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Wire `admin/orders/page.tsx` to the shared module**

In `frontend/app/admin/orders/page.tsx`, remove the local `STATUS_LABELS` and `STATUS_BADGE_VARIANT` const declarations together with their comments (the two blocks currently at lines 33-59 in the file, spanning from the `// Transiciones de estado...` comment through the closing `};` of `STATUS_BADGE_VARIANT`).

Add the import (with the other `@/lib/api-client` import or right after it):

```tsx
import { ORDER_STATUS_LABEL, ORDER_STATUS_BADGE_VARIANT } from "@/lib/order-status";
```

Replace every remaining reference to `STATUS_LABELS` with `ORDER_STATUS_LABEL` and every reference to `STATUS_BADGE_VARIANT` with `ORDER_STATUS_BADGE_VARIANT` in this file (this includes the `<Badge variant={STATUS_BADGE_VARIANT[order.status]}>{STATUS_LABELS[order.status]}</Badge>` block and the `{STATUS_LABELS[status]}` inside the next-status `<option>` list).

- [ ] **Step 6: Wire `(account)/orders/page.tsx` to the shared module**

In `frontend/app/(account)/orders/page.tsx`, remove the local `STATUS_LABELS` and `STATUS_BADGE_VARIANT` const declarations (lines 15-38 in the file). Add the same import as Step 5. Replace every `STATUS_LABELS`/`STATUS_BADGE_VARIANT` reference with `ORDER_STATUS_LABEL`/`ORDER_STATUS_BADGE_VARIANT`.

- [ ] **Step 7: Wire `delivery/page.tsx` to the shared module**

In `frontend/app/delivery/page.tsx`, remove the local `STATUS_LABELS` and `STATUS_BADGE_VARIANT` const declarations (lines 26-50 in the file). Add the same import as Step 5. Replace every `STATUS_LABELS`/`STATUS_BADGE_VARIANT` reference with `ORDER_STATUS_LABEL`/`ORDER_STATUS_BADGE_VARIANT`.

- [ ] **Step 8: Run full suite, lint, build**

Run: `npm run test -- --run && npm run lint && npm run build`
Expected: all pass. No unused-import errors (double-check no file still imports `type OrderStatus` only for the now-removed local consts if it's otherwise unused — all 3 files also use `OrderStatus` elsewhere in their own state types, so the type import stays; only the two `const` declarations and their doc comments are removed).

- [ ] **Step 9: Manual check**

Run `npm run dev`. As ADMIN, open `/admin/orders` — confirm status badges render exactly as before (same colors, same labels). As a customer, open `/orders` — same check. As DELIVERY, open `/delivery` — same check. Stop the dev server after checking.

- [ ] **Step 10: Commit**

```bash
git add frontend/lib/order-status.ts frontend/lib/__tests__/order-status.test.ts frontend/app/admin/orders/page.tsx "frontend/app/(account)/orders/page.tsx" frontend/app/delivery/page.tsx
git commit -m "refactor(frontend): extract shared order-status label/variant module"
```

---

### Task 2: Recolor order-status badges to the semantic palette

**Files:**
- Modify: `frontend/lib/order-status.ts` (from Task 1)
- Modify: `frontend/lib/__tests__/order-status.test.ts` (from Task 1)
- Modify: `frontend/app/admin/orders/page.tsx` (the `<Badge>` usage)
- Modify: `frontend/app/(account)/orders/page.tsx` (the `<Badge>` usage)
- Modify: `frontend/app/delivery/page.tsx` (the `<Badge>` usage)

**Interfaces:**
- Consumes: `--warning`/`--success` CSS tokens (from `docs/superpowers/plans/2026-09-13-frontend-redesign-v2.md` Task 1 — see this plan's Sequencing dependency section).
- Produces: `export function getOrderStatusBadgeProps(status: OrderStatus): { variant: "outline" | "secondary" | "destructive"; className?: string }`, replacing `ORDER_STATUS_BADGE_VARIANT` as the thing consumers spread onto `<Badge>`. `ORDER_STATUS_LABEL` is unchanged from Task 1.

- [ ] **Step 1: Update the test file for the new function and the recolor decision**

Replace the `describe("ORDER_STATUS_BADGE_VARIANT", ...)` block in `frontend/lib/__tests__/order-status.test.ts` with:

```ts
describe("getOrderStatusBadgeProps", () => {
  it("marks PENDING_PAYMENT as warning", () => {
    expect(getOrderStatusBadgeProps("PENDING_PAYMENT")).toEqual({
      variant: "outline",
      className: "text-warning border-warning/30",
    });
  });

  it("marks PAID, DELIVERED, and PICKED_UP as success", () => {
    const expected = { variant: "outline", className: "text-success border-success/30" };
    expect(getOrderStatusBadgeProps("PAID")).toEqual(expected);
    expect(getOrderStatusBadgeProps("DELIVERED")).toEqual(expected);
    expect(getOrderStatusBadgeProps("PICKED_UP")).toEqual(expected);
  });

  it("keeps PREPARING, OUT_FOR_DELIVERY, and READY_FOR_PICKUP neutral", () => {
    const expected = { variant: "secondary" };
    expect(getOrderStatusBadgeProps("PREPARING")).toEqual(expected);
    expect(getOrderStatusBadgeProps("OUT_FOR_DELIVERY")).toEqual(expected);
    expect(getOrderStatusBadgeProps("READY_FOR_PICKUP")).toEqual(expected);
  });

  it("keeps CANCELLED destructive", () => {
    expect(getOrderStatusBadgeProps("CANCELLED")).toEqual({ variant: "destructive" });
  });
});
```

Update the import line at the top of the file to add `getOrderStatusBadgeProps`:

```ts
import { ORDER_STATUS_LABEL, getOrderStatusBadgeProps } from "../order-status";
```

(This removes the `ORDER_STATUS_BADGE_VARIANT` import — the `describe("ORDER_STATUS_LABEL", ...)` block from Task 1 stays unchanged in this file.)

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -- --run lib/__tests__/order-status.test.ts`
Expected: FAIL — `getOrderStatusBadgeProps is not a function` (or `is not exported`).

- [ ] **Step 3: Implement `getOrderStatusBadgeProps`, replacing `ORDER_STATUS_BADGE_VARIANT`**

In `frontend/lib/order-status.ts`, delete the `ORDER_STATUS_BADGE_VARIANT` export and its comment entirely, replacing it with:

```ts
export interface OrderStatusBadgeProps {
  variant: "outline" | "secondary" | "destructive";
  className?: string;
}

// Homologación de colores (docs/superpowers/plans/2026-09-13-admin-badge-homologation.md):
// PENDING_PAYMENT necesita atención -> warning. PAID/DELIVERED/PICKED_UP son
// estados terminales exitosos -> success (antes usaban "default", el azul
// primario, que no comunica "completado" sino "acción principal"). Los
// estados en curso siguen neutros, CANCELLED sigue destructive.
export function getOrderStatusBadgeProps(status: OrderStatus): OrderStatusBadgeProps {
  switch (status) {
    case "PENDING_PAYMENT":
      return { variant: "outline", className: "text-warning border-warning/30" };
    case "PAID":
    case "DELIVERED":
    case "PICKED_UP":
      return { variant: "outline", className: "text-success border-success/30" };
    case "PREPARING":
    case "OUT_FOR_DELIVERY":
    case "READY_FOR_PICKUP":
      return { variant: "secondary" };
    case "CANCELLED":
      return { variant: "destructive" };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test -- --run lib/__tests__/order-status.test.ts`
Expected: PASS (6 tests: the 2 from the unchanged `ORDER_STATUS_LABEL` describe block + 4 new ones).

- [ ] **Step 5: Update the 3 consumers to spread the new props**

In `frontend/app/admin/orders/page.tsx`, change the import from Step 5 of Task 1:

```tsx
import { ORDER_STATUS_LABEL, getOrderStatusBadgeProps } from "@/lib/order-status";
```

Replace the badge render:

```tsx
<Badge variant={ORDER_STATUS_BADGE_VARIANT[order.status]}>
  {ORDER_STATUS_LABEL[order.status]}
</Badge>
```

with:

```tsx
<Badge {...getOrderStatusBadgeProps(order.status)}>
  {ORDER_STATUS_LABEL[order.status]}
</Badge>
```

Do the same import and badge-render change in `frontend/app/(account)/orders/page.tsx` and `frontend/app/delivery/page.tsx` (each file's badge line looks the same after Task 1 — the `{STATUS_LABELS[order.status] ?? order.status}` fallback in `(account)/orders/page.tsx` stays as `{ORDER_STATUS_LABEL[order.status] ?? order.status}`, unchanged except for the renamed constant).

- [ ] **Step 6: Run full suite, lint, build**

Run: `npm run test -- --run && npm run lint && npm run build`
Expected: all pass.

- [ ] **Step 7: Manual check**

Run `npm run dev`. Create or find orders in each of the 8 statuses (or at minimum inspect `PENDING_PAYMENT`, one of `PAID`/`DELIVERED`/`PICKED_UP`, and `CANCELLED`) across `/admin/orders`, `/orders`, and `/delivery`. Confirm: pending-payment shows amber/warning, paid/delivered/picked-up show green/success (not blue), cancelled stays red, in-progress statuses stay neutral gray. Check both light and dark mode. Stop the dev server after checking.

- [ ] **Step 8: Commit**

```bash
git add frontend/lib/order-status.ts frontend/lib/__tests__/order-status.test.ts frontend/app/admin/orders/page.tsx "frontend/app/(account)/orders/page.tsx" frontend/app/delivery/page.tsx
git commit -m "feat(frontend): recolor order-status badges to semantic success/warning palette"
```

---

### Task 3: Stock-status badge in admin/products variant panel

**Files:**
- Modify: `frontend/app/admin/products/page.tsx:1-24` (imports)
- Modify: `frontend/app/admin/products/page.tsx:193-197` (the plain-text stock line)
- Test: `frontend/app/admin/products/__tests__/variant-row.test.tsx`

**Interfaces:**
- Consumes: `getStockStatus`, `STOCK_STATUS_LABEL` from `@/lib/stock-status` (produced by `docs/superpowers/plans/2026-09-13-frontend-redesign-v2.md` Task 1 — must exist before this task runs, see this plan's Sequencing dependency).

This is the one place in the entire admin panel that shows a stock number with zero color treatment today (confirmed: the main products table has no stock column at all; this per-variant edit panel is the only stock display). Scope is exactly this one line — do not add a new stock column to the main table, that's a larger UI change outside this plan's intent.

- [ ] **Step 1: Write the failing test**

The component that renders this line is an unexported function inside `admin/products/page.tsx` (the variant-row editor). Rather than reaching into an internal component, test it through the existing `data-testid="variant-row"` container. Create `frontend/app/admin/products/__tests__/variant-row.test.tsx`:

```tsx
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const useSessionMock = vi.fn();
vi.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
}));
vi.mock("@/lib/api-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api-client")>("@/lib/api-client");
  return {
    ...actual,
    getCategories: vi.fn().mockResolvedValue([]),
    getProducts: vi.fn().mockResolvedValue({ data: [], page: 1, pageSize: 20, total: 0 }),
  };
});

import ProductsPage from "../page";

describe("admin products variant stock display", () => {
  it("renders a page without crashing so the variant-row markup can be reached by future tests", async () => {
    useSessionMock.mockReturnValue({
      data: { role: "ADMIN", accessToken: "tok" },
      status: "authenticated",
    });
    render(<ProductsPage />);
    expect(await screen.findByRole("heading", { name: /productos/i })).toBeInTheDocument();
  });
});
```

Run this first and confirm it passes on its own before proceeding — it is scaffolding to prove the mocks work, not the real regression test (the real assertions need a product with variants loaded, which requires expanding the row; see Step 3's manual check instead of over-engineering a full interaction test here). If `getByRole("heading", { name: /productos/i })` does not match the actual heading text in this file, run `npm run test -- --run app/admin/products/__tests__/variant-row.test.tsx` first, read the failure output for the real accessible name, and use that string instead — do not guess a second time.

- [ ] **Step 2: Run test to verify it fails, then passes once confirmed correct**

Run: `npm run test -- --run app/admin/products/__tests__/variant-row.test.tsx`
Expected: passes once the heading name matches (adjust per Step 1's note if needed). This step exists to lock in a safety net before editing the file; the file has no other test coverage today.

- [ ] **Step 3: Add the import**

In `frontend/app/admin/products/page.tsx`, add to the imports block (after the `Badge` import on line 21):

```tsx
import { getStockStatus, STOCK_STATUS_LABEL } from "@/lib/stock-status";
```

- [ ] **Step 4: Replace the plain-text stock line with a Badge**

Replace lines 193-197:

```tsx
        {typeof variant.effectiveStock === "number" && (
          <p className="text-xs text-muted-foreground">
            Disponible (con holds): <span className="font-mono">{variant.effectiveStock}</span>
          </p>
        )}
```

with:

```tsx
        {typeof variant.effectiveStock === "number" && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Disponible (con holds):</span>
            <span className="font-mono">{variant.effectiveStock}</span>
            <Badge
              variant={
                getStockStatus(variant.effectiveStock) === "out" ? "destructive" : "outline"
              }
              className={
                getStockStatus(variant.effectiveStock) === "available"
                  ? "text-success border-success/30"
                  : getStockStatus(variant.effectiveStock) === "low"
                    ? "text-warning border-warning/30"
                    : ""
              }
            >
              {STOCK_STATUS_LABEL[getStockStatus(variant.effectiveStock)]}
            </Badge>
          </div>
        )}
```

- [ ] **Step 5: Run the full suite, lint, build**

Run: `npm run test -- --run && npm run lint && npm run build`
Expected: all pass.

- [ ] **Step 6: Manual check**

Run `npm run dev`. As ADMIN, open `/admin/products`, expand a product's variant row (click to edit), confirm the stock line now shows a colored badge (green for 5+, amber for 1-4, red "Agotado" for 0) next to the existing "Disponible (con holds): N" text. Check both light and dark mode. Stop the dev server after checking.

- [ ] **Step 7: Commit**

```bash
git add frontend/app/admin/products/page.tsx frontend/app/admin/products/__tests__/variant-row.test.tsx
git commit -m "feat(frontend): show stock-status badge in admin product variant editor"
```

---

### Task 4: Shared `ActiveBadge` component (coupons, promotions, pickup-locations)

**Files:**
- Create: `frontend/components/active-badge.tsx`
- Test: `frontend/components/__tests__/active-badge.test.tsx`
- Modify: `frontend/app/admin/coupons/page.tsx:520-531`
- Modify: `frontend/app/admin/promotions/page.tsx:574-585`
- Modify: `frontend/app/admin/pickup-locations/page.tsx:332-343`

**Interfaces:**
- Produces: `export function ActiveBadge({ active, activeLabel, inactiveLabel }: { active: boolean; activeLabel: string; inactiveLabel: string })`.

This task changes **zero pixels** — the three call sites already render the same colors (`bg-success/10 text-success dark:bg-success/20` when active, `text-muted-foreground` when inactive) with only their labels differing by grammatical gender. This is a pure DRY consolidation.

- [ ] **Step 1: Write the failing test**

Create `frontend/components/__tests__/active-badge.test.tsx`:

```tsx
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ActiveBadge } from "../active-badge";

describe("ActiveBadge", () => {
  it("renders the active label with success styling when active", () => {
    render(<ActiveBadge active activeLabel="Activo" inactiveLabel="Inactivo" />);
    const badge = screen.getByText("Activo");
    expect(badge).toHaveClass("text-success");
  });

  it("renders the inactive label with muted styling when not active", () => {
    render(<ActiveBadge active={false} activeLabel="Activo" inactiveLabel="Inactivo" />);
    const badge = screen.getByText("Inactivo");
    expect(badge).toHaveClass("text-muted-foreground");
  });

  it("supports feminine labels for promotions/pickup-locations", () => {
    render(<ActiveBadge active activeLabel="Activa" inactiveLabel="Inactiva" />);
    expect(screen.getByText("Activa")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -- --run components/__tests__/active-badge.test.tsx`
Expected: FAIL — `Cannot find module '../active-badge'`

- [ ] **Step 3: Implement `ActiveBadge`**

Create `frontend/components/active-badge.tsx`:

```tsx
import { Badge } from "@/components/ui/badge";

// Extraído de 3 copias byte-idénticas en admin/coupons, admin/promotions y
// admin/pickup-locations — solo difería el género del label ("Activo" vs
// "Activa"). Ver docs/superpowers/plans/2026-09-13-admin-badge-homologation.md.
export function ActiveBadge({
  active,
  activeLabel,
  inactiveLabel,
}: {
  active: boolean;
  activeLabel: string;
  inactiveLabel: string;
}) {
  return (
    <Badge
      variant={active ? "secondary" : "outline"}
      className={active ? "bg-success/10 text-success dark:bg-success/20" : "text-muted-foreground"}
    >
      {active ? activeLabel : inactiveLabel}
    </Badge>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test -- --run components/__tests__/active-badge.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 5: Wire `admin/coupons/page.tsx`**

Add the import (with the other `@/components/ui/*` imports):

```tsx
import { ActiveBadge } from "@/components/active-badge";
```

Replace lines 520-531:

```tsx
                  <TableCell>
                    <Badge
                      variant={coupon.active ? "secondary" : "outline"}
                      className={
                        coupon.active
                          ? "bg-success/10 text-success dark:bg-success/20"
                          : "text-muted-foreground"
                      }
                    >
                      {coupon.active ? "Activo" : "Inactivo"}
                    </Badge>
                  </TableCell>
```

with:

```tsx
                  <TableCell>
                    <ActiveBadge active={coupon.active} activeLabel="Activo" inactiveLabel="Inactivo" />
                  </TableCell>
```

- [ ] **Step 6: Wire `admin/promotions/page.tsx`**

Add the same import. Replace lines 574-585:

```tsx
                  <TableCell>
                    <Badge
                      variant={promotion.active ? "secondary" : "outline"}
                      className={
                        promotion.active
                          ? "bg-success/10 text-success dark:bg-success/20"
                          : "text-muted-foreground"
                      }
                    >
                      {promotion.active ? "Activa" : "Inactiva"}
                    </Badge>
                  </TableCell>
```

with:

```tsx
                  <TableCell>
                    <ActiveBadge active={promotion.active} activeLabel="Activa" inactiveLabel="Inactiva" />
                  </TableCell>
```

- [ ] **Step 7: Wire `admin/pickup-locations/page.tsx`**

Add the same import. Replace lines 332-343:

```tsx
                  <TableCell>
                    <Badge
                      variant={location.active ? "secondary" : "outline"}
                      className={
                        location.active
                          ? "bg-success/10 text-success dark:bg-success/20"
                          : "text-muted-foreground"
                      }
                    >
                      {location.active ? "Activa" : "Inactiva"}
                    </Badge>
                  </TableCell>
```

with:

```tsx
                  <TableCell>
                    <ActiveBadge active={location.active} activeLabel="Activa" inactiveLabel="Inactiva" />
                  </TableCell>
```

- [ ] **Step 8: Run full suite, lint, build**

Run: `npm run test -- --run && npm run lint && npm run build`
Expected: all pass. If any of the three files no longer uses the `Badge` import directly elsewhere in the file, remove that now-unused import (check each file: `admin/coupons/page.tsx` and `admin/promotions/page.tsx` both still use `<Badge className="font-mono">` for the coupon code / promotion discount elsewhere in the same file, so their `Badge` import stays; verify `admin/pickup-locations/page.tsx` similarly before deciding whether to remove its `Badge` import).

- [ ] **Step 9: Manual check**

Run `npm run dev`. As ADMIN, open `/admin/coupons`, `/admin/promotions`, and `/admin/pickup-locations` — confirm the active/inactive badges render identically to before (same green tint when active, same muted gray when inactive, correct gendered label per page). Check both light and dark mode. Stop the dev server after checking.

- [ ] **Step 10: Commit**

```bash
git add frontend/components/active-badge.tsx frontend/components/__tests__/active-badge.test.tsx frontend/app/admin/coupons/page.tsx frontend/app/admin/promotions/page.tsx frontend/app/admin/pickup-locations/page.tsx
git commit -m "refactor(frontend): extract shared ActiveBadge component"
```

---

## Self-Review Notes

- **Spec coverage:** every file the investigation flagged (admin/orders, account/orders, delivery, admin/coupons, admin/promotions, admin/pickup-locations, admin/products) is touched by exactly one task. `admin/categories/page.tsx` has no active/status concept today and none is added — confirmed out of scope (adding one would be a new feature, not a homologation). `(account)/login` and `(account)/register` only use `Alert variant="destructive"` for form errors, already semantically correct — no change needed, confirmed out of scope. `admin/audit-log/page.tsx` already uses pure `Badge variant` with no manual color override and no inconsistency — confirmed out of scope.
- **Type/signature consistency:** `ORDER_STATUS_LABEL` (Task 1) is untouched by Task 2 and consumed identically across all 3 files in both tasks. `getOrderStatusBadgeProps` (Task 2) fully replaces `ORDER_STATUS_BADGE_VARIANT` (Task 1) — no file references the old name after Task 2. `ActiveBadge` (Task 4) takes the same two label props at all three call sites.
- **No placeholders:** every step has literal code and exact file:line references verified against the current file contents at plan-writing time.
- **Sequencing risk called out explicitly** at the top of the plan and in Task 3's Interfaces block, since this is the one place this plan depends on a different, separately-executed plan.
