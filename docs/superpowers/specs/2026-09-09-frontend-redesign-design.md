# TechStore Frontend Redesign — Design

## Problem

The frontend (`frontend/app/`, Next.js 16 App Router) has 16 pages across `(shop)`, `(account)`, `admin`, and `delivery`, but `app/layout.tsx` has no header, footer, or navigation of any kind — only `<Providers>{children}</Providers>`. Every page is reachable only by typing its URL directly. There is also no shared component library or design token system: each page hand-writes raw Tailwind classes (`text-zinc-900 dark:text-zinc-50`, `rounded-md border border-zinc-300 ...`), so spacing, color, and component shape drift page to page.

Net effect: functionality that exists in the backend and in individual pages (cart, orders, coupons, promotions, admin catalog/category/pickup-location management, audit log, delivery map) is invisible to a user browsing the site normally.

## Goals

1. Make every existing feature reachable through visible navigation, gated by auth/role.
2. Establish one consistent visual language (component library + tokens) across all 16 pages instead of ad-hoc Tailwind per page.
3. Support both light and dark themes with a user-facing toggle.
4. Do this without changing any backend contract, route URL, data-fetching logic, or test IDs (`data-testid`) that existing e2e/unit tests rely on.

## Non-goals

- No change to business logic, API calls, or Server Component data fetching.
- No change to route structure/URLs.
- No new features (wishlist, etc. remain out of scope per existing MVP boundaries).
- No rewrite of `lib/api-client.ts`, `lib/cart-client.ts`, `lib/jwt.ts`.

## Design system

- **Foundation:** shadcn/ui, `new-york` style, Radix primitives, on top of the existing Tailwind v4 setup. Initialized via `npx shadcn@latest init -d` inside `frontend/`.
- **Base palette:** `zinc` (neutral), matching the grayscale already used across pages today.
- **Accent:** one accent color only — electric blue (`--color-primary`, Tailwind `blue-600`/`indigo-600` range) for primary actions, active nav state, and links. Semantic colors stay separate: red (`destructive`) for discount pricing / delete actions / errors, green (`success`-style, via Tailwind `emerald`) for stock/success states. No other accent hues.
- **Typography:** keep `Geist Sans` (UI text) and `Geist Mono` (already imported in `layout.tsx`) — apply Geist Mono specifically to prices, SKUs, order IDs, coupon codes, and timestamps for tabular alignment.
- **Theme:** `next-themes`, `attribute="class"`, `defaultTheme="system"`. A toggle (sun/moon icon button) lives in the header.
- **Density:** "comfortable" scale everywhere — `p-6`/`gap-6`/`text-sm` as the baseline for cards and sections; do not mix in a denser scale.
- **Radius:** shadcn default `--radius: 0.625rem`, applied consistently (no ad-hoc `rounded-full` next to `rounded-md` for the same kind of element).
- **Icons:** `lucide-react`, one stroke width (`1.5` or `2`), sized `h-4 w-4` / `h-5 w-5` via Tailwind classes only (no custom SVGs).
- **Components to install via shadcn CLI:** `button`, `card`, `input`, `select`, `badge`, `separator`, `dialog`, `alert-dialog`, `sheet`, `dropdown-menu`, `table`, `tabs`, `skeleton`, `avatar`, `label`, `form`, `sonner` (toasts), `navigation-menu`, `breadcrumb`.

## Navigation shell

### `SiteHeader` (new, `app/components/site-header.tsx`, client component)

Rendered from `app/layout.tsx` for every route except perhaps a minimal variant is not needed — one header for the whole app, admin included (with an "Admin" nav entry instead of a separate admin-only header).

Contents, left to right:
- Logo/wordmark → links to `/` (catalog).
- Primary nav (desktop, inline; mobile, inside a `Sheet` opened by a hamburger button):
  - Catálogo (`/`)
  - Delivery/Sucursales (`/delivery`)
- Right side:
  - Cart icon with item-count `Badge` → `/cart`
  - Theme toggle button
  - Auth-aware section:
    - **Guest:** "Iniciar sesión" / "Registrarse" buttons → `/login`, `/register`
    - **Authenticated customer:** avatar `DropdownMenu` → "Mis pedidos" (`/orders`), "Cerrar sesión"
    - **Admin role:** same dropdown additionally shows "Panel Admin" (`/admin/products` as entry point)

Session/role read comes from the existing NextAuth session (whatever hook/util the codebase already uses for `(account)` pages) — reuse it, do not invent a second auth path.

### `SiteFooter` (new, `app/components/site-footer.tsx`)

Minimal: brand name, a couple of links (Catálogo, Sucursales), copyright line. Rendered once from `app/layout.tsx` below `{children}`.

### `admin/layout.tsx` (new)

Wraps all `admin/*` pages with a persistent sub-navigation (Tabs or a left sidebar — implementer's call based on how it reads with 6 items) linking:

- Productos (`/admin/products`)
- Categorías (`/admin/categories`)
- Pedidos (`/admin/orders`)
- Cupones (`/admin/coupons`)
- Promociones (`/admin/promotions`)
- Sucursales (`/admin/pickup-locations`)
- Auditoría (`/admin/audit-log`)

This is the piece that makes the admin feature set (currently 6 completely disconnected URLs) discoverable as one panel.

## Page-level treatment

Every existing page (`(shop)/page.tsx`, `(shop)/products/[id]/page.tsx`, `(shop)/cart/page.tsx`, `(shop)/checkout/page.tsx`, `(shop)/orders/confirmation/page.tsx`, `(account)/login`, `(account)/register`, `(account)/orders`, `delivery/page.tsx`, and the 7 `admin/*` pages) gets its markup rebuilt with shadcn primitives and the token/spacing rules above, keeping:

- The same data-fetching (`getProducts`, `getCategories`, etc. from `lib/api-client.ts`) untouched.
- The same `data-testid` attributes referenced by existing tests (grep each `__tests__` file before editing its page; e.g. `data-testid="empty-state"` in the catalog page must survive).
- The same form field names/behavior (server actions, client components like `image-gallery.tsx`, `variant-selector.tsx`, `coupon-input.tsx`, `image-upload.tsx`, `delivery-map.tsx` keep their props/behavior, just get restyled).

Guidance per surface (impeccable "Operate" mode applies — this is a task-completion app, not a marketing site):
- **Shop pages (catalog, product detail, cart, checkout):** `Card` for product tiles, `Table`/`Card` list for cart lines, `Form` + `Input`/`Select` for checkout fields, `Badge` for discount/stock states, skeletons for loading.
- **Account pages (login, register, orders):** centered `Card` + `Label` + `Input` + `Button` for auth forms (per shadcn's recommended auth-screen recipe); `Table` for order history.
- **Admin pages:** `Table` + `DropdownMenu` row actions + `Sheet` or `Dialog` for create/edit forms + `AlertDialog` for destructive actions (delete category, void coupon, etc.) — never a plain `Dialog` for anything destructive.
- **Empty/loading/error states:** every list/table gets a designed empty state (already present in catalog as `data-testid="empty-state"` — preserve the testid, restyle the presentation) and a `Skeleton` loading state where data is fetched client-side.

## Testing

- Existing unit tests (`vitest`) and their `__tests__` files must keep passing; before restyling a page, read its test file to know which `data-testid`/roles/text the tests assert on.
- No new test infrastructure needed — this is a visual/markup change, not a behavior change.
- Manual pass after each block (see Rollout) in the browser: verify light and dark mode, verify nav shows/hides the right items per auth state (guest/customer/admin), verify mobile collapse.

## Rollout (execution order, one plan)

1. **Foundation:** `shadcn init`, install listed components, add `next-themes` + theme toggle, build `SiteHeader`, `SiteFooter`, wire into `app/layout.tsx`, build `admin/layout.tsx`. This alone fixes the "can't find the features" problem.
2. **Shop pages:** catalog, product detail, cart, checkout, order confirmation.
3. **Account pages:** login, register, order history, delivery/sucursales.
4. **Admin pages:** products, categories, orders, coupons, promotions, pickup-locations, audit-log.

Each block is a self-contained set of file edits; run `npm run lint`, `npm run test`, and a manual browser check (light + dark, guest + logged-in + admin) before moving to the next block.

## Open questions / assumptions

- Confirmed: session/role is read today via `useSession()` from `next-auth/react` (client-side), e.g. in `(account)/orders/page.tsx`, `(shop)/cart/page.tsx`, `admin/*` pages. `SiteHeader` is a client component and reuses `useSession()` the same way — no second auth path.
- Sidebar vs. tabs for the admin sub-nav is left to implementation judgment (whichever reads better once real content is in place); either satisfies the goal of making all 6 admin sections discoverable.
