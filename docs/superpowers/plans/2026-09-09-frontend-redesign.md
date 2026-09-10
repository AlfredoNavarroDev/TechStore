# TechStore Frontend Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give TechStore's Next.js frontend a shared navigation shell (header/footer/admin sub-nav) and a consistent shadcn/ui-based visual language across all 16 existing pages, so every feature that already exists (cart, orders, coupons, promotions, admin catalog/category/pickup-location management, audit log, delivery) is reachable through visible UI instead of only by typing a URL.

**Architecture:** Add shadcn/ui (new-york style) on top of the existing Tailwind v4 setup, wrap the app in a `next-themes` provider, build a `SiteHeader`/`SiteFooter` pair rendered once from `app/layout.tsx`, add an `admin/layout.tsx` sub-nav, then restyle each existing page in place using shadcn primitives. No data-fetching, route, or API-contract changes — this is a markup/styling pass over working pages.

**Tech Stack:** Next.js 16 (App Router) + React 19, Tailwind v4, shadcn/ui (`new-york`, Radix primitives), `next-themes`, `lucide-react`, existing `next-auth` (Credentials + Google), Vitest + Testing Library (existing).

**Spec:** `docs/superpowers/specs/2026-09-09-frontend-redesign-design.md`

## Global Constraints

- No changes to backend contracts, API calls, route URLs, or Server Component data-fetching logic (`lib/api-client.ts`, `lib/cart-client.ts`, `lib/jwt.ts` stay untouched).
- Every existing `data-testid` must survive verbatim (list is enumerated per task below — grepped from the codebase, not guessed).
- One design system: shadcn/ui `new-york` style, base color `zinc`, one accent color only (`blue-600` light / `blue-500` dark, wired as `--color-primary`). Semantic colors stay separate: red (`destructive`) for discount pricing/delete/errors, emerald for stock/success. No other accent hues anywhere.
- Typography: keep `Geist Sans` for UI text, `Geist Mono` for prices, SKUs, order IDs, coupon codes, timestamps.
- Theme: `next-themes`, `attribute="class"`, `defaultTheme="system"`, manual toggle in header.
- Density: `p-6`/`gap-6`/`text-sm` baseline on cards/sections everywhere (comfortable, not compact).
- Radius: shadcn default `--radius: 0.625rem` used consistently — no mixing `rounded-full` and `rounded-md` for the same kind of element.
- Icons: `lucide-react` only, one stroke width (`1.5`), sized via Tailwind (`h-4 w-4` / `h-5 w-5`), never emoji.
- Session/role is read via `useSession()` from `next-auth/react`; `session.role` is a `string` (`"ADMIN"` for admins) per `frontend/types/next-auth.d.ts:11`. `session.accessToken` is the bearer token already used by every existing page.
- Path alias `@/*` maps to `frontend/*` (see `frontend/tsconfig.json`).
- Commits on this branch carry no `Co-Authored-By`/`Claude-Session` trailer — plain commit messages only.

---

## Task 1: Initialize shadcn/ui and install components

**Files:**
- Modify: `frontend/package.json` (new deps, via CLI)
- Modify: `frontend/app/globals.css` (shadcn init rewrites this)
- Create: `frontend/components.json`
- Create: `frontend/lib/utils.ts` (shadcn's `cn()` helper)
- Create: `frontend/components/ui/*.tsx` (shadcn primitives)
- Modify: `frontend/app/layout.tsx` (font-variable placement fix, see Step 4)

**Interfaces:**
- Produces: `cn()` from `@/lib/utils`; shadcn components importable from `@/components/ui/<name>` (`button`, `card`, `input`, `select`, `badge`, `separator`, `dialog`, `alert-dialog`, `sheet`, `dropdown-menu`, `table`, `tabs`, `skeleton`, `avatar`, `label`, `form`, `sonner`, `navigation-menu`, `breadcrumb`).

- [ ] **Step 1: Run shadcn init non-interactively**

```bash
cd frontend
npx shadcn@latest init -d
```

Expected: creates `components.json`, `lib/utils.ts`, rewrites `app/globals.css` with `@theme inline` tokens (`--color-background`, `--color-primary`, etc.), installs `class-variance-authority`, `tailwind-merge`, `clsx`, `radix-ui` (or per-package `@radix-ui/*`) into `package.json`.

- [ ] **Step 2: Install the component set**

```bash
npx shadcn@latest add button card input select badge separator dialog alert-dialog sheet dropdown-menu table tabs skeleton avatar label form sonner navigation-menu breadcrumb -y
```

Expected: files created under `frontend/components/ui/`.

- [ ] **Step 3: Set the accent color token to blue**

Open `frontend/app/globals.css`. In the `@theme inline` block (and the `.dark`/`prefers-color-scheme: dark` block shadcn generated), replace whatever `--color-primary` / `--primary` value the CLI picked with a blue accent:

```css
/* light (default) block */
--primary: oklch(0.546 0.215 262.9); /* blue-600 */
--primary-foreground: oklch(0.985 0 0);
--ring: oklch(0.546 0.215 262.9);
```

```css
/* dark block */
--primary: oklch(0.623 0.188 259.8); /* blue-500 */
--primary-foreground: oklch(0.985 0 0);
--ring: oklch(0.623 0.188 259.8);
```

Do not touch `--destructive` (keep shadcn's red) — add one more custom token for stock/success state, appended inside the same `@theme inline` block:

```css
--color-success: oklch(0.723 0.219 149.579); /* emerald-600 */
--color-success-foreground: oklch(0.985 0 0);
```

- [ ] **Step 4: Fix the Geist font gotcha shadcn's init introduces**

`shadcn init` rewrites `--font-sans`/`--font-mono` in `@theme inline` to reference `var(--font-sans)`/`var(--font-mono)`, which is circular and breaks the already-configured Geist fonts. In `frontend/app/globals.css`, inside `@theme inline`, set:

```css
--font-sans: "Geist", "Geist Fallback", ui-sans-serif, system-ui, sans-serif;
--font-mono: "Geist Mono", "Geist Mono Fallback", ui-monospace, monospace;
```

Then in `frontend/app/layout.tsx`, move the font variable classNames from `<body>` to `<html>` (they may already be there — verify):

```tsx
<html lang="en" className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
  <body className="min-h-full flex flex-col">
```

- [ ] **Step 5: Verify build**

```bash
npm run build
```

Expected: build succeeds, no missing-module errors for `@/components/ui/*` or `@/lib/utils`.

- [ ] **Step 6: Commit**

```bash
git add frontend/components.json frontend/lib/utils.ts frontend/components frontend/app/globals.css frontend/app/layout.tsx frontend/package.json frontend/package-lock.json
git commit -m "feat(frontend): initialize shadcn/ui with blue accent and Geist fonts"
```

---

## Task 2: Add theme switching (next-themes)

**Files:**
- Modify: `frontend/package.json` (add `next-themes`)
- Modify: `frontend/app/providers.tsx`
- Create: `frontend/components/theme-toggle.tsx`
- Modify: `frontend/app/layout.tsx` (`suppressHydrationWarning` on `<html>`)

**Interfaces:**
- Consumes: `Button` from `@/components/ui/button` (Task 1).
- Produces: `<Providers>` now also supplies theme context; `<ThemeToggle />` component consumed by `SiteHeader` (Task 3).

- [ ] **Step 1: Install next-themes**

```bash
cd frontend
npm install next-themes
```

- [ ] **Step 2: Wrap providers with ThemeProvider**

Edit `frontend/app/providers.tsx`:

```tsx
"use client";

import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";

// Boundary aparte porque el root layout es Server Component y SessionProvider/ThemeProvider usan contexto de React.
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        {children}
      </ThemeProvider>
    </SessionProvider>
  );
}
```

- [ ] **Step 3: Add `suppressHydrationWarning`**

In `frontend/app/layout.tsx`, add `suppressHydrationWarning` to the `<html>` tag (required by `next-themes` since it sets the `class` attribute before hydration):

```tsx
<html lang="en" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
```

- [ ] **Step 4: Create the theme toggle component**

Create `frontend/components/theme-toggle.tsx`:

```tsx
"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Cambiar tema"
      disabled={!mounted}
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      {mounted && resolvedTheme === "dark" ? (
        <Sun className="h-4 w-4" strokeWidth={1.5} />
      ) : (
        <Moon className="h-4 w-4" strokeWidth={1.5} />
      )}
    </Button>
  );
}
```

- [ ] **Step 5: Verify manually**

```bash
npm run dev
```

Open `http://localhost:3000`, confirm no theme flash and no hydration warning in the console once `ThemeToggle` is later mounted in Task 3 (it isn't rendered anywhere yet — this step just confirms `npm run dev` boots clean).

- [ ] **Step 6: Commit**

```bash
git add frontend/package.json frontend/package-lock.json frontend/app/providers.tsx frontend/app/layout.tsx frontend/components/theme-toggle.tsx
git commit -m "feat(frontend): add light/dark theme toggle via next-themes"
```

---

## Task 3: Build SiteHeader

**Files:**
- Create: `frontend/components/site-header.tsx`
- Test: `frontend/components/__tests__/site-header.test.tsx`

**Interfaces:**
- Consumes: `useSession`/`signOut` from `next-auth/react`; `getCart` from `@/lib/cart-client` (`CartView.items: CartItemView[]`); `ThemeToggle` (Task 2); shadcn `Button`, `Badge`, `Sheet`, `SheetContent`, `SheetTrigger`, `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`, `Avatar`, `AvatarFallback` (Task 1).
- Produces: `<SiteHeader />` default export, consumed by `app/layout.tsx` (Task 5).

- [ ] **Step 1: Write the failing test**

Create `frontend/components/__tests__/site-header.test.tsx`:

```tsx
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const useSessionMock = vi.fn();
vi.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
  signOut: vi.fn(),
}));
vi.mock("@/lib/cart-client", () => ({
  getCart: vi.fn().mockResolvedValue({ items: [] }),
}));

import { SiteHeader } from "@/components/site-header";

describe("SiteHeader", () => {
  it("shows login/register links for a guest", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    render(<SiteHeader />);
    expect(screen.getByRole("link", { name: /iniciar sesión/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /registrarse/i })).toBeInTheDocument();
  });

  it("shows an Admin link when session.role is ADMIN", () => {
    useSessionMock.mockReturnValue({
      data: { role: "ADMIN", accessToken: "tok", user: { name: "Ana" } },
      status: "authenticated",
    });
    render(<SiteHeader />);
    expect(screen.getByRole("button", { name: /ana/i })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd frontend
npx vitest run components/__tests__/site-header.test.tsx
```

Expected: FAIL — `Cannot find module '@/components/site-header'`.

- [ ] **Step 3: Implement SiteHeader**

Create `frontend/components/site-header.tsx`:

```tsx
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { Menu, ShoppingCart, Store } from "lucide-react";
import { getCart } from "@/lib/cart-client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/theme-toggle";

const PRIMARY_NAV = [
  { href: "/", label: "Catálogo" },
  { href: "/delivery", label: "Sucursales" },
];

function initials(name?: string | null) {
  if (!name) return "?";
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function SiteHeader() {
  const { data: session, status } = useSession();
  const [cartCount, setCartCount] = useState(0);

  useEffect(() => {
    if (status !== "authenticated" || !session?.accessToken) {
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
  }, [status, session?.accessToken]);

  const isAdmin = status === "authenticated" && session?.role === "ADMIN";

  const navLinks = (
    <>
      {PRIMARY_NAV.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          {item.label}
        </Link>
      ))}
    </>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <Store className="h-5 w-5" strokeWidth={1.5} />
            TechStore
          </Link>
          <nav className="hidden items-center gap-6 md:flex">{navLinks}</nav>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />

          <Button variant="ghost" size="icon" asChild aria-label="Carrito">
            <Link href="/cart" className="relative">
              <ShoppingCart className="h-4 w-4" strokeWidth={1.5} />
              {cartCount > 0 && (
                <Badge className="absolute -right-1 -top-1 h-4 min-w-4 justify-center rounded-full px-1 text-[10px]">
                  {cartCount}
                </Badge>
              )}
            </Link>
          </Button>

          {status === "authenticated" ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-2 px-2">
                  <Avatar className="h-6 w-6">
                    <AvatarFallback className="text-xs">
                      {initials(session.user?.name)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden text-sm font-medium sm:inline">
                    {session.user?.name}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link href="/orders">Mis pedidos</Link>
                </DropdownMenuItem>
                {isAdmin && (
                  <DropdownMenuItem asChild>
                    <Link href="/admin/products">Panel Admin</Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => signOut()}>
                  Cerrar sesión
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Button variant="ghost" asChild>
                <Link href="/login">Iniciar sesión</Link>
              </Button>
              <Button asChild>
                <Link href="/register">Registrarse</Link>
              </Button>
            </div>
          )}

          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label="Abrir menú">
                <Menu className="h-5 w-5" strokeWidth={1.5} />
              </Button>
            </SheetTrigger>
            <SheetContent side="left">
              <nav className="mt-8 flex flex-col gap-4">
                {navLinks}
                {status !== "authenticated" && (
                  <>
                    <Link href="/login" className="text-sm font-medium">
                      Iniciar sesión
                    </Link>
                    <Link href="/register" className="text-sm font-medium">
                      Registrarse
                    </Link>
                  </>
                )}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run components/__tests__/site-header.test.tsx
```

Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add frontend/components/site-header.tsx frontend/components/__tests__/site-header.test.tsx
git commit -m "feat(frontend): add SiteHeader with role-aware nav and cart badge"
```

---

## Task 4: Build SiteFooter

**Files:**
- Create: `frontend/components/site-footer.tsx`

**Interfaces:**
- Produces: `<SiteFooter />` default export, consumed by `app/layout.tsx` (Task 5).

- [ ] **Step 1: Implement SiteFooter**

Create `frontend/components/site-footer.tsx`:

```tsx
import Link from "next/link";
import { Separator } from "@/components/ui/separator";

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto w-full max-w-7xl px-6 py-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-sm font-semibold">TechStore</span>
          <nav className="flex items-center gap-6">
            <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
              Catálogo
            </Link>
            <Link href="/delivery" className="text-sm text-muted-foreground hover:text-foreground">
              Sucursales
            </Link>
          </nav>
        </div>
        <Separator className="my-6" />
        <p className="text-xs text-muted-foreground">
          © {new Date().getFullYear()} TechStore. Proyecto de portafolio.
        </p>
      </div>
    </footer>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/components/site-footer.tsx
git commit -m "feat(frontend): add SiteFooter"
```

---

## Task 5: Wire header/footer/toaster into the root layout

**Files:**
- Modify: `frontend/app/layout.tsx`

**Interfaces:**
- Consumes: `SiteHeader` (Task 3), `SiteFooter` (Task 4), `Toaster` from `@/components/ui/sonner` (Task 1).

- [ ] **Step 1: Update layout.tsx**

```tsx
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Toaster } from "@/components/ui/sonner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TechStore",
  description: "Tienda digital de productos tecnológicos",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Providers>
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}
```

- [ ] **Step 2: Run full test suite**

```bash
cd frontend
npx vitest run
```

Expected: all previously-passing tests still pass (`catalog.test.tsx`, `orders.test.tsx`, `checkout.test.tsx`, `audit-log.test.tsx`, `site-header.test.tsx`). If any page test now fails because it renders `<RootLayout>` directly and double-renders `SiteHeader`, check that test's render call — it should be rendering just the page component, not the layout (existing tests render pages standalone, so this should be unaffected).

- [ ] **Step 3: Manual check**

```bash
npm run dev
```

Visit `/` as a guest, then log in as a customer, then as an admin (or check `session.role` via devtools if you don't have an admin fixture) — confirm header changes accordingly, cart badge appears after adding an item, theme toggle switches instantly with no flash, mobile width (< 768px) collapses nav into the `Sheet`.

- [ ] **Step 4: Commit**

```bash
git add frontend/app/layout.tsx
git commit -m "feat(frontend): wire SiteHeader/SiteFooter/Toaster into root layout"
```

---

## Task 6: Build the admin sub-navigation layout

**Files:**
- Create: `frontend/app/admin/layout.tsx`
- Test: `frontend/app/admin/__tests__/admin-layout.test.tsx`

**Interfaces:**
- Consumes: shadcn `Tabs`, `TabsList`, `TabsTrigger` (Task 1); Next.js `usePathname` from `next/navigation`.
- Produces: `AdminLayout` default export applied automatically by Next.js to every route under `app/admin/*`.

- [ ] **Step 1: Write the failing test**

Create `frontend/app/admin/__tests__/admin-layout.test.tsx`:

```tsx
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/products",
}));

import AdminLayout from "@/app/admin/layout";

describe("AdminLayout", () => {
  it("renders links to all seven admin sections", () => {
    render(
      <AdminLayout>
        <p>content</p>
      </AdminLayout>,
    );
    for (const label of [
      "Productos",
      "Categorías",
      "Pedidos",
      "Cupones",
      "Promociones",
      "Sucursales",
      "Auditoría",
    ]) {
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd frontend
npx vitest run app/admin/__tests__/admin-layout.test.tsx
```

Expected: FAIL — `Cannot find module '@/app/admin/layout'`.

- [ ] **Step 3: Implement AdminLayout**

Create `frontend/app/admin/layout.tsx`:

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ADMIN_NAV = [
  { href: "/admin/products", label: "Productos" },
  { href: "/admin/categories", label: "Categorías" },
  { href: "/admin/orders", label: "Pedidos" },
  { href: "/admin/coupons", label: "Cupones" },
  { href: "/admin/promotions", label: "Promociones" },
  { href: "/admin/pickup-locations", label: "Sucursales" },
  { href: "/admin/audit-log", label: "Auditoría" },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="mx-auto w-full max-w-7xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Panel Admin</h1>
      <nav className="mt-6 flex flex-wrap gap-1 border-b border-border">
        {ADMIN_NAV.map((item) => {
          const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-8">{children}</div>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run app/admin/__tests__/admin-layout.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Remove the now-duplicated outer wrapper from every admin page**

Each `admin/*/page.tsx` currently wraps its content in something like `<div className="mx-auto w-full max-w-5xl px-6 py-10"> <h1>...</h1> ... </div>`. Since `AdminLayout` now provides the outer container, page heading, and padding, this step is a placeholder marker only — the actual per-page cleanup happens in Tasks 16-22 below when each admin page is restyled (removing the redundant wrapper there avoids double-padding without a separate blind pass). No file changes in this step.

- [ ] **Step 6: Commit**

```bash
git add frontend/app/admin/layout.tsx frontend/app/admin/__tests__/admin-layout.test.tsx
git commit -m "feat(frontend): add admin sub-navigation layout"
```

---

## Task 7: Restyle the catalog page

**Files:**
- Modify: `frontend/app/(shop)/page.tsx`
- Test (existing, must keep passing): `frontend/app/(shop)/__tests__/catalog.test.tsx`

**Interfaces:**
- Consumes: `Card`, `CardContent` (Task 1); `Badge` (Task 1); existing `getCategories`/`getProducts` from `@/lib/api-client` (unchanged).

**Testid to preserve:** `data-testid="empty-state"` (line 55 today).

- [ ] **Step 1: Read the existing test**

```bash
cd frontend
cat "app/(shop)/__tests__/catalog.test.tsx"
```

Confirm which text/roles/testids it asserts on before editing (it should assert on `empty-state` and product content — do not rename anything it queries).

- [ ] **Step 2: Restyle the page**

Edit `frontend/app/(shop)/page.tsx`, replacing raw Tailwind with shadcn primitives while keeping the exact same data flow (`searchParams`, `getCategories`, `getProducts`, `cheapestVariant` calculation, `hasDiscount` logic — none of that changes). Concretely:

- Wrap the filter form's `<input>`/`<select>`/`<button>` in shadcn `Input`, native `<select>` can stay (shadcn doesn't ship a bare `Select` that works as an uncontrolled form `<select>` without JS wiring — keep the native element but restyle with the same border/radius tokens: `border-input bg-background`).
- Replace the price display with `Badge` for the discount price and `font-mono` on all currency figures (per Global Constraints).
- Wrap each product tile's inner content in `Card`/`CardContent` instead of the raw `<div className="rounded-lg border ...">`.
- Keep `data-testid="empty-state"` on the exact same paragraph element.
- Replace `text-zinc-900 dark:text-zinc-50` etc. with `text-foreground` / `text-muted-foreground` tokens throughout.

```tsx
import Image from "next/image";
import Link from "next/link";
import { getCategories, getProducts } from "@/lib/api-client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string; page?: string }>;
}) {
  const { category, q, page } = await searchParams;

  const [categories, products] = await Promise.all([
    getCategories(),
    getProducts({ category, q, page: page ? Number(page) : undefined }),
  ]);

  return (
    <div className="mx-auto w-full max-w-7xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-foreground">Catálogo</h1>

      <form className="mt-6 flex flex-wrap gap-3">
        <Input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Buscar productos..."
          className="min-w-[200px] flex-1"
        />
        <select
          name="category"
          defaultValue={category ?? ""}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        >
          <option value="">Todas las categorías</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.slug}>
              {cat.name}
            </option>
          ))}
        </select>
        <Button type="submit">Filtrar</Button>
      </form>

      {products.data.length === 0 ? (
        <p data-testid="empty-state" className="mt-10 text-sm text-muted-foreground">
          No encontramos productos con esos filtros.
        </p>
      ) : (
        <ul className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3">
          {products.data.map((product) => {
            const thumbnail = product.images[0];
            const cheapestVariant = product.variants.length
              ? product.variants.reduce((min, v) =>
                  (v.effectivePriceCents ?? v.priceCents) <
                  (min.effectivePriceCents ?? min.priceCents)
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
              <li key={product.id}>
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
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Run the existing test**

```bash
npx vitest run "app/(shop)/__tests__/catalog.test.tsx"
```

Expected: PASS, unchanged.

- [ ] **Step 4: Lint**

```bash
npm run lint
```

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add "frontend/app/(shop)/page.tsx"
git commit -m "style(frontend): restyle catalog page with shadcn primitives"
```

---

## Task 8: Restyle the product detail page

**Files:**
- Modify: `frontend/app/(shop)/products/[id]/page.tsx`
- Leave untouched (behavior-only components, restyle classNames only if trivial, do not change props/behavior): `frontend/app/(shop)/products/[id]/components/image-gallery.tsx`, `frontend/app/(shop)/products/[id]/components/variant-selector.tsx`

**Interfaces:**
- Consumes: `Card`, `CardContent`, `Badge`, `Separator` (Task 1).

**Testids to preserve:** none defined on this page today (verify with `grep -n data-testid "app/(shop)/products/[id]/page.tsx"` before editing — if the grep is empty, none exist and none need preserving).

- [ ] **Step 1: Read the current file**

```bash
cd frontend
cat "app/(shop)/products/[id]/page.tsx"
```

- [ ] **Step 2: Restyle**

Apply the same token substitutions as Task 7 (`text-zinc-*` → `text-foreground`/`text-muted-foreground`, raw bordered `<div>` product info blocks → `Card`/`CardContent`, price figures → `font-mono`, discount price → `Badge variant="destructive"`). Keep the two-column layout (gallery left, info right) if it already exists; wrap the info column in a `Card` with a `Separator` between the price block and the variant selector. Do not modify the props or internal state of `<ImageGallery />` or `<VariantSelector />` — only the JSX around them.

- [ ] **Step 3: Run the full test suite** (no dedicated test file for this page today, so this is a regression check)

```bash
npx vitest run
```

Expected: all tests still pass.

- [ ] **Step 4: Lint**

```bash
npm run lint
```

- [ ] **Step 5: Manual check**

```bash
npm run dev
```

Visit `/products/<id>` for a real product id from your seeded data, confirm gallery and variant selector still work (select a variant, see price/stock update), in both light and dark mode.

- [ ] **Step 6: Commit**

```bash
git add "frontend/app/(shop)/products/[id]/page.tsx"
git commit -m "style(frontend): restyle product detail page with shadcn primitives"
```

---

## Task 9: Restyle the cart page

**Files:**
- Modify: `frontend/app/(shop)/cart/page.tsx`
- Modify: `frontend/app/(shop)/cart/components/coupon-input.tsx` (classNames only)

**Interfaces:**
- Consumes: `Card`, `CardContent`, `Button`, `Input`, `Separator`, `Badge` (Task 1).

**Testids to preserve:** `data-testid="cart-empty"` (line 112 today, on the `<p>`); in `coupon-input.tsx`: `data-testid="coupon-remove"` (line 62), `data-testid="coupon-code-input"` (line 86), `data-testid="coupon-apply"` (line 95).

- [ ] **Step 1: Restyle `cart/page.tsx`**

Keep every hook, state variable, and handler (`handleQuantityChange`, `handleRemove`, `getCart`, `updateCartItem`, `removeCartItem`) exactly as-is. Replace only the returned JSX:

```tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  getCart,
  removeCartItem,
  updateCartItem,
  type CartView,
} from "@/lib/cart-client";
import CouponInput from "./components/coupon-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Card, CardContent } from "@/components/ui/card";

export default function CartPage() {
  const { data: session, status: sessionStatus } = useSession();
  const [cart, setCart] = useState<CartView | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);

  useEffect(() => {
    if (sessionStatus !== "authenticated") {
      const timeoutId = setTimeout(() => setIsLoading(false), 0);
      return () => clearTimeout(timeoutId);
    }
    let cancelled = false;
    getCart(session.accessToken)
      .then((data) => {
        if (!cancelled) setCart(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo cargar el carrito.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionStatus, session]);

  async function handleQuantityChange(itemId: string, quantity: number) {
    if (!session || quantity < 1) return;
    setPendingItemId(itemId);
    setError(null);
    try {
      const updated = await updateCartItem(session.accessToken, itemId, quantity);
      setCart(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la cantidad.");
    } finally {
      setPendingItemId(null);
    }
  }

  async function handleRemove(itemId: string) {
    if (!session) return;
    setPendingItemId(itemId);
    setError(null);
    try {
      const updated = await removeCartItem(session.accessToken, itemId);
      setCart(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el producto.");
    } finally {
      setPendingItemId(null);
    }
  }

  if (sessionStatus === "loading" || isLoading) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <p className="text-sm text-muted-foreground">Cargando carrito...</p>
      </div>
    );
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-foreground">Carrito</h1>
        <p className="mt-4 text-sm text-muted-foreground">Inicia sesión para ver tu carrito.</p>
        <Button asChild className="mt-4">
          <Link href="/api/auth/signin">Iniciar sesión</Link>
        </Button>
      </div>
    );
  }

  const items = cart?.items ?? [];
  const isEmpty = items.length === 0;

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-foreground">Carrito</h1>

      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}

      {isEmpty ? (
        <p data-testid="cart-empty" className="mt-10 text-sm text-muted-foreground">
          Tu carrito está vacío.
        </p>
      ) : (
        <ul className="mt-8 divide-y divide-border">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-4 py-4">
              <div className="flex-1">
                <p className="font-medium text-foreground">{item.productName}</p>
                <p className="mt-1 font-mono text-sm text-muted-foreground">
                  S/ {(item.unitPriceCents / 100).toFixed(2)} c/u
                </p>
              </div>

              <Input
                type="number"
                min={1}
                max={item.effectiveStock}
                value={item.quantity}
                disabled={pendingItemId === item.id}
                onChange={(e) => handleQuantityChange(item.id, Number(e.target.value))}
                className="w-16"
              />

              <p className="w-24 text-right font-mono text-sm font-semibold text-foreground">
                S/ {((item.unitPriceCents * item.quantity) / 100).toFixed(2)}
              </p>

              <Button
                type="button"
                variant="link"
                className="text-destructive"
                onClick={() => handleRemove(item.id)}
                disabled={pendingItemId === item.id}
              >
                Eliminar
              </Button>
            </li>
          ))}
        </ul>
      )}

      {!isEmpty && cart && (
        <>
          <CouponInput cart={cart} accessToken={session.accessToken} onCartChange={setCart} />

          <Card className="mt-6">
            <CardContent className="p-4">
              {cart.discountCents > 0 && (
                <div className="space-y-1 font-mono text-sm text-muted-foreground">
                  <p>Subtotal: S/ {(cart.subtotalCents / 100).toFixed(2)}</p>
                  <p>Descuento: - S/ {(cart.discountCents / 100).toFixed(2)}</p>
                </div>
              )}
              <Separator className="my-3" />
              <div className="flex items-center justify-between">
                <p className="font-mono text-lg font-semibold text-foreground">
                  Total: S/ {((cart.subtotalCents - cart.discountCents) / 100).toFixed(2)}
                </p>
                <Button asChild>
                  <Link href="/checkout">Continuar al checkout</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Restyle `coupon-input.tsx` classNames only**

```bash
cat "app/(shop)/cart/components/coupon-input.tsx"
```

Read the file, then replace raw `border-zinc-*`/`text-zinc-*`/`bg-zinc-*` classes with `border-input`/`text-foreground`/`text-muted-foreground`/`bg-background` tokens and swap the plain `<button>`/`<input>` for `Button`/`Input` from `@/components/ui/*`, keeping `data-testid="coupon-remove"`, `data-testid="coupon-code-input"`, `data-testid="coupon-apply"` on the same elements and every prop/handler unchanged.

- [ ] **Step 3: Run lint and tests**

```bash
npm run lint
npx vitest run
```

Expected: no lint errors, all tests pass (no dedicated cart test file exists today, so this is a regression check against the full suite).

- [ ] **Step 4: Manual check**

Add an item to cart, change quantity, remove an item, apply/remove a coupon, in light and dark mode.

- [ ] **Step 5: Commit**

```bash
git add "frontend/app/(shop)/cart/page.tsx" "frontend/app/(shop)/cart/components/coupon-input.tsx"
git commit -m "style(frontend): restyle cart page and coupon input with shadcn primitives"
```

---

## Task 10: Restyle the checkout page

**Files:**
- Modify: `frontend/app/(shop)/checkout/page.tsx`
- Modify: `frontend/app/(shop)/checkout/components/delivery-map.tsx` (classNames only, leave Leaflet logic untouched)
- Test (existing, must keep passing): `frontend/app/(shop)/checkout/__tests__/checkout.test.tsx`

**Interfaces:**
- Consumes: `Card`, `CardContent`, `Button`, `Input`, `Label`, `RadioGroup` is NOT in the installed component set — use plain radio `<input type="radio">` restyled with `accent-primary`, or install `radio-group` if the page currently uses a fulfillment-type toggle (check first).

**Testids to preserve:** `data-testid="checkout-empty"` (line 123), `data-testid="checkout-submit"` (line 180).

- [ ] **Step 1: Read the existing test and page**

```bash
cd frontend
cat "app/(shop)/checkout/__tests__/checkout.test.tsx"
cat "app/(shop)/checkout/page.tsx"
```

Note every field name, testid, and assertion the test makes (form field values, submit button text/testid, error/empty states) before editing.

- [ ] **Step 2: If the page uses a fulfillment-type radio choice (DELIVERY vs PICKUP), install `radio-group`**

```bash
npx shadcn@latest add radio-group -y
```

- [ ] **Step 3: Restyle**

Apply the same substitution rules as prior tasks: `Card`/`CardContent` around each form section, `Input`/`Label` pairs for text fields (label above input per Global Constraints — no placeholder-as-label), `Button` for the submit action keeping `data-testid="checkout-submit"`, `RadioGroup`/`RadioGroupItem` for the fulfillment choice if present, `text-destructive` for error text, `font-mono` on all price figures, and keep `data-testid="checkout-empty"` on the same empty-cart message element. Do not change the submit handler, the Stripe redirect logic, or any field's `name` attribute (tests and possibly server actions depend on them).

- [ ] **Step 4: Restyle `delivery-map.tsx` classNames only**

Read the file, adjust only the wrapping container's classNames (border/radius/background tokens) around the Leaflet `<MapContainer>` — do not touch any `react-leaflet` props, markers, or event handlers.

- [ ] **Step 5: Run the existing test**

```bash
npx vitest run "app/(shop)/checkout/__tests__/checkout.test.tsx"
```

Expected: PASS, unchanged.

- [ ] **Step 6: Lint**

```bash
npm run lint
```

- [ ] **Step 7: Manual check**

Run through checkout with a test cart, both fulfillment types if applicable, both themes.

- [ ] **Step 8: Commit**

```bash
git add "frontend/app/(shop)/checkout/page.tsx" "frontend/app/(shop)/checkout/components/delivery-map.tsx"
git commit -m "style(frontend): restyle checkout page and delivery map with shadcn primitives"
```

---

## Task 11: Restyle the order confirmation page

**Files:**
- Modify: `frontend/app/(shop)/orders/confirmation/page.tsx`

**Interfaces:**
- Consumes: `Card`, `CardContent`, `Badge`, `Button` (Task 1).

**Testids to preserve:** verify with `grep -n data-testid "app/(shop)/orders/confirmation/page.tsx"` before editing; none were found in the initial repo-wide grep, so if the grep here is empty, no testids need preserving.

- [ ] **Step 1: Read the current file**

```bash
cd frontend
cat "app/(shop)/orders/confirmation/page.tsx"
```

- [ ] **Step 2: Restyle**

Wrap the confirmation summary in a `Card`, use `Badge` for order status, `font-mono` for the order id/total, `Button` for the "volver al catálogo" / "ver mis pedidos" call-to-action link. Keep all data-fetching and conditional logic (success vs. failure state) unchanged.

- [ ] **Step 3: Lint and full test suite**

```bash
npm run lint
npx vitest run
```

- [ ] **Step 4: Manual check**

Complete a test checkout and land on this page, confirm both success and failure paths render correctly (trigger a failure with Stripe's declined test card `4000 0000 0000 0002` if the flow supports it), in both themes.

- [ ] **Step 5: Commit**

```bash
git add "frontend/app/(shop)/orders/confirmation/page.tsx"
git commit -m "style(frontend): restyle order confirmation page with shadcn primitives"
```

---

## Task 12: Restyle login and register pages

**Files:**
- Modify: `frontend/app/(account)/login/page.tsx`
- Modify: `frontend/app/(account)/register/page.tsx`

**Interfaces:**
- Consumes: `Card`, `CardContent`, `Button`, `Input`, `Label`, `Alert`, `AlertDescription` — `alert` is not in the Task 1 install list; add it here.

**Testids to preserve:** login — `data-testid="login-error"` (line 96), `data-testid="login-submit"` (line 103). register — `data-testid="register-error"` (line 123), `data-testid="register-submit"` (line 130).

- [ ] **Step 1: Install the `alert` component**

```bash
cd frontend
npx shadcn@latest add alert -y
```

- [ ] **Step 2: Restyle `login/page.tsx`**

Per shadcn's auth-screen recipe: centered `Card` + `Label` + `Input` + `Button` + `Alert`. Read the current file first:

```bash
cat "app/(account)/login/page.tsx"
```

Wrap the form in a centered `Card` (e.g. `mx-auto mt-16 max-w-sm`), each field gets a `Label` above an `Input` (visible label, not placeholder-as-label, per Global Constraints), the error message becomes an `Alert variant="destructive"` containing `AlertDescription` with `data-testid="login-error"` on the `AlertDescription` element, and the submit button keeps `data-testid="login-submit"`. Keep every `useState`/handler/`signIn(...)` call exactly as-is — only the returned JSX changes.

- [ ] **Step 3: Restyle `register/page.tsx`** the same way, keeping `data-testid="register-error"` and `data-testid="register-submit"` and every field's `name`/validation logic untouched.

```bash
cat "app/(account)/register/page.tsx"
```

- [ ] **Step 4: Lint and full test suite**

```bash
npm run lint
npx vitest run
```

- [ ] **Step 5: Manual check**

Attempt login with wrong credentials (see the styled error `Alert`), register a new account, both themes.

- [ ] **Step 6: Commit**

```bash
git add "frontend/app/(account)/login/page.tsx" "frontend/app/(account)/register/page.tsx"
git commit -m "style(frontend): restyle login and register pages with shadcn auth-card pattern"
```

---

## Task 13: Restyle the order history page

**Files:**
- Modify: `frontend/app/(account)/orders/page.tsx`
- Test (existing, must keep passing): `frontend/app/(account)/orders/__tests__/orders.test.tsx`

**Interfaces:**
- Consumes: `Table`, `TableHeader`, `TableBody`, `TableRow`, `TableHead`, `TableCell`, `Badge` (Task 1).

**Testids to preserve:** `data-testid="orders-empty"` (line 105), `data-testid="order-row"` (line 126), `data-testid="order-detail"` (line 151).

- [ ] **Step 1: Read the existing test and page**

```bash
cd frontend
cat "app/(account)/orders/__tests__/orders.test.tsx"
cat "app/(account)/orders/page.tsx"
```

- [ ] **Step 2: Restyle**

Replace the order list markup with a shadcn `Table` (`TableHeader`/`TableBody`/`TableRow` with `data-testid="order-row"` on each `TableRow`), status shown as `Badge` (map order status to `variant`: e.g. `default` for delivered/completed, `secondary` for pending, `destructive` for cancelled — use whatever status values the existing type actually has, don't invent new ones), order totals in `font-mono`, keep `data-testid="orders-empty"` on the empty-state element and `data-testid="order-detail"` on whatever expands/shows order line items. Keep all data-fetching (`useSession`, whatever `fetch`/`api-client` call populates orders) unchanged.

- [ ] **Step 3: Run the existing test**

```bash
npx vitest run "app/(account)/orders/__tests__/orders.test.tsx"
```

Expected: PASS, unchanged.

- [ ] **Step 4: Lint**

```bash
npm run lint
```

- [ ] **Step 5: Commit**

```bash
git add "frontend/app/(account)/orders/page.tsx"
git commit -m "style(frontend): restyle order history page with shadcn Table"
```

---

## Task 14: Restyle the delivery/pickup tracking page

**Files:**
- Modify: `frontend/app/delivery/page.tsx`

**Interfaces:**
- Consumes: `Card`, `CardContent`, `Button`, `Badge` (Task 1).

**Testids to preserve:** `data-testid="delivery-orders-empty"` (line 142), `data-testid="delivery-order-row"` (line 155), `data-testid="delivery-mark-delivered"` (line 204).

- [ ] **Step 1: Read the current file**

```bash
cd frontend
cat app/delivery/page.tsx
```

- [ ] **Step 2: Restyle**

Wrap each order row in a `Card` (keep `data-testid="delivery-order-row"` on it), status as `Badge`, the "mark as delivered" action as a `Button` keeping `data-testid="delivery-mark-delivered"`, keep `data-testid="delivery-orders-empty"` on the empty-state element. Keep all data-fetching and the mark-delivered mutation handler unchanged.

- [ ] **Step 3: Lint and full test suite**

```bash
npm run lint
npx vitest run
```

- [ ] **Step 4: Manual check**

As a delivery-role/admin user (whatever role this page requires per the backend RBAC), view pending deliveries and mark one delivered, both themes.

- [ ] **Step 5: Commit**

```bash
git add frontend/app/delivery/page.tsx
git commit -m "style(frontend): restyle delivery tracking page with shadcn primitives"
```

---

## Task 15: Restyle admin/products page

**Files:**
- Modify: `frontend/app/admin/products/page.tsx`
- Modify: `frontend/app/admin/products/components/image-upload.tsx` (classNames only)

**Interfaces:**
- Consumes: `Table`, `TableHeader`, `TableBody`, `TableRow`, `TableHead`, `TableCell`, `Sheet`, `SheetContent`, `SheetTrigger`, `AlertDialog` (for delete confirmation), `DropdownMenu` (row actions), `Badge` (Task 1).

**Testids to preserve:** `data-testid="variant-row"` (line 122), `data-testid="products-empty"` (line 845), `data-testid="product-row"` (line 866); in `image-upload.tsx`: `data-testid="product-image-thumb"` (line 137).

- [ ] **Step 1: Read the current file**

This file is large (845+ lines) — read it in full before editing to understand every state variable and handler:

```bash
cd frontend
cat app/admin/products/page.tsx
```

- [ ] **Step 2: Remove the outer wrapper now owned by AdminLayout**

Since `admin/layout.tsx` (Task 6) now supplies the `mx-auto max-w-7xl px-6 py-10` container and page heading, remove any duplicate outer `<div className="mx-auto ...">`/`<h1>Productos</h1>` wrapper at the top of this page's returned JSX — return the content that was inside it directly (or a `<div className="space-y-6">` if you need a wrapping element for spacing).

- [ ] **Step 3: Restyle the list/table portion**

Replace the products list markup with `Table`, one `TableRow` per product carrying `data-testid="product-row"`, and nested variant rows carrying `data-testid="variant-row"`. Row actions (edit/delete) move into a `DropdownMenu` triggered by a kebab icon button. Keep `data-testid="products-empty"` on the empty-state element.

- [ ] **Step 4: Restyle the create/edit form**

If it's inline, move it into a `Sheet` (per the spec's admin recipe: `Table` + `DropdownMenu` + `Sheet` + `AlertDialog`), triggered from a "Nuevo producto" `Button` and from each row's "Editar" `DropdownMenuItem`. Keep every field name and the submit handler unchanged — only the presentation container changes.

- [ ] **Step 5: Add AlertDialog for delete**

Any destructive delete action must go through `AlertDialog` (never a plain `Dialog` or a bare `confirm()`), per Global Constraints and the spec's admin guidance.

- [ ] **Step 6: Restyle `image-upload.tsx` classNames only**

Read the file, keep `data-testid="product-image-thumb"` on the same element, only adjust border/radius/background tokens.

- [ ] **Step 7: Lint and full test suite**

```bash
npm run lint
npx vitest run
```

- [ ] **Step 8: Manual check**

Create a product, add a variant, upload an image, edit a product, delete a product (confirm the AlertDialog blocks accidental deletion), both themes.

- [ ] **Step 9: Commit**

```bash
git add frontend/app/admin/products/page.tsx frontend/app/admin/products/components/image-upload.tsx
git commit -m "style(frontend): restyle admin products page with shadcn Table/Sheet/AlertDialog"
```

---

## Task 16: Restyle admin/categories page

**Files:**
- Modify: `frontend/app/admin/categories/page.tsx`

**Testids to preserve:** `data-testid="categories-empty"` (line 205), `data-testid="category-row"` (line 222).

- [ ] **Step 1: Read the current file**

```bash
cd frontend
cat app/admin/categories/page.tsx
```

- [ ] **Step 2: Remove the outer wrapper now owned by AdminLayout** (same as Task 15, Step 2).

- [ ] **Step 3: Restyle** using `Table` (`data-testid="category-row"` per `TableRow`), `Sheet` for create/edit, `AlertDialog` for delete, `data-testid="categories-empty"` on the empty state. Keep all handlers unchanged.

- [ ] **Step 4: Lint and full test suite**

```bash
npm run lint
npx vitest run
```

- [ ] **Step 5: Manual check** — create, edit, delete a category, both themes.

- [ ] **Step 6: Commit**

```bash
git add frontend/app/admin/categories/page.tsx
git commit -m "style(frontend): restyle admin categories page with shadcn primitives"
```

---

## Task 17: Restyle admin/orders page

**Files:**
- Modify: `frontend/app/admin/orders/page.tsx`

**Testids to preserve:** `data-testid="orders-empty"` (line 222), `data-testid="order-row"` (line 250).

- [ ] **Step 1: Read the current file**

```bash
cd frontend
cat app/admin/orders/page.tsx
```

- [ ] **Step 2: Remove the outer wrapper now owned by AdminLayout.**

- [ ] **Step 3: Restyle** using `Table` (`data-testid="order-row"` per `TableRow`), `Badge` for order/fulfillment status, `font-mono` for totals and order ids, `data-testid="orders-empty"` on the empty state. Keep all handlers (status updates, filters) unchanged.

- [ ] **Step 4: Lint and full test suite**

```bash
npm run lint
npx vitest run
```

- [ ] **Step 5: Manual check** — filter/view admin orders, both themes.

- [ ] **Step 6: Commit**

```bash
git add frontend/app/admin/orders/page.tsx
git commit -m "style(frontend): restyle admin orders page with shadcn Table"
```

---

## Task 18: Restyle admin/coupons page

**Files:**
- Modify: `frontend/app/admin/coupons/page.tsx`

**Testids to preserve:** `data-testid="coupons-empty"` (line 408), `data-testid="coupon-row"` (line 430).

- [ ] **Step 1: Read the current file**

```bash
cd frontend
cat app/admin/coupons/page.tsx
```

- [ ] **Step 2: Remove the outer wrapper now owned by AdminLayout.**

- [ ] **Step 3: Restyle** using `Table` (`data-testid="coupon-row"` per `TableRow`), coupon codes in `font-mono` `Badge`, `Sheet` for create/edit, `AlertDialog` for delete/deactivate, `data-testid="coupons-empty"` on the empty state.

- [ ] **Step 4: Lint and full test suite**

```bash
npm run lint
npx vitest run
```

- [ ] **Step 5: Manual check** — create a coupon, apply it in a cart (cross-check with Task 9's `coupon-input.tsx`), deactivate it, both themes.

- [ ] **Step 6: Commit**

```bash
git add frontend/app/admin/coupons/page.tsx
git commit -m "style(frontend): restyle admin coupons page with shadcn primitives"
```

---

## Task 19: Restyle admin/promotions page

**Files:**
- Modify: `frontend/app/admin/promotions/page.tsx`

**Testids to preserve:** `data-testid="promotions-empty"` (line 475), `data-testid="promotion-row"` (line 497).

- [ ] **Step 1: Read the current file**

```bash
cd frontend
cat app/admin/promotions/page.tsx
```

- [ ] **Step 2: Remove the outer wrapper now owned by AdminLayout.**

- [ ] **Step 3: Restyle** using `Table` (`data-testid="promotion-row"` per `TableRow`), discount percentages/amounts in `font-mono`, `Sheet` for create/edit, `AlertDialog` for delete, `data-testid="promotions-empty"` on the empty state.

- [ ] **Step 4: Lint and full test suite**

```bash
npm run lint
npx vitest run
```

- [ ] **Step 5: Manual check** — create a promotion, confirm it reflects as a discount on the catalog page (Task 7), both themes.

- [ ] **Step 6: Commit**

```bash
git add frontend/app/admin/promotions/page.tsx
git commit -m "style(frontend): restyle admin promotions page with shadcn primitives"
```

---

## Task 20: Restyle admin/pickup-locations page

**Files:**
- Modify: `frontend/app/admin/pickup-locations/page.tsx`

**Testids to preserve:** `data-testid="pickup-locations-empty"` (line 208), `data-testid="pickup-location-row"` (line 226).

- [ ] **Step 1: Read the current file**

```bash
cd frontend
cat app/admin/pickup-locations/page.tsx
```

- [ ] **Step 2: Remove the outer wrapper now owned by AdminLayout.**

- [ ] **Step 3: Restyle** using `Table` (`data-testid="pickup-location-row"` per `TableRow`), `Sheet` for create/edit, `AlertDialog` for delete, `data-testid="pickup-locations-empty"` on the empty state.

- [ ] **Step 4: Lint and full test suite**

```bash
npm run lint
npx vitest run
```

- [ ] **Step 5: Manual check** — create/edit/delete a pickup location, confirm it appears as an option in checkout (Task 10), both themes.

- [ ] **Step 6: Commit**

```bash
git add frontend/app/admin/pickup-locations/page.tsx
git commit -m "style(frontend): restyle admin pickup-locations page with shadcn primitives"
```

---

## Task 21: Restyle admin/audit-log page

**Files:**
- Modify: `frontend/app/admin/audit-log/page.tsx`
- Test (existing, must keep passing): `frontend/app/admin/audit-log/__tests__/audit-log.test.tsx`

**Testids to preserve:** `data-testid="audit-log-empty"` (line 203), `data-testid="audit-log-row"` (line 225).

- [ ] **Step 1: Read the existing test and page**

```bash
cd frontend
cat app/admin/audit-log/__tests__/audit-log.test.tsx
cat app/admin/audit-log/page.tsx
```

- [ ] **Step 2: Remove the outer wrapper now owned by AdminLayout.** Verify the existing test doesn't assert on the removed `<h1>` text (it currently likely renders inside the page itself) — if it does, keep an `<h2>` with the same text inside the page content instead of relying solely on `AdminLayout`'s `<h1>Panel Admin</h1>`.

- [ ] **Step 3: Restyle** using `Table` (`data-testid="audit-log-row"` per `TableRow`), timestamps and actor/entity ids in `font-mono`, action type as `Badge`, `data-testid="audit-log-empty"` on the empty state. Keep the `isAdmin`/`useSession` gating logic (`session?.role === "ADMIN"`) exactly as-is.

- [ ] **Step 4: Run the existing test**

```bash
npx vitest run app/admin/audit-log/__tests__/audit-log.test.tsx
```

Expected: PASS, unchanged.

- [ ] **Step 5: Lint**

```bash
npm run lint
```

- [ ] **Step 6: Commit**

```bash
git add frontend/app/admin/audit-log/page.tsx
git commit -m "style(frontend): restyle admin audit-log page with shadcn Table"
```

---

## Task 22: Full-suite regression pass and Global Constraints audit

**Files:** none created; verification only.

- [ ] **Step 1: Run the full test suite**

```bash
cd frontend
npx vitest run
```

Expected: every test across `catalog.test.tsx`, `checkout.test.tsx`, `orders.test.tsx`, `audit-log.test.tsx`, `site-header.test.tsx`, `admin-layout.test.tsx` passes.

- [ ] **Step 2: Lint and build**

```bash
npm run lint
npm run build
```

Expected: no errors.

- [ ] **Step 3: Grep for accent-color drift**

```bash
grep -rn "purple\|violet\|fuchsia\|pink-[0-9]\|orange-[0-9]\|amber-[0-9]" app components --include="*.tsx" | grep -v "destructive\|success"
```

Expected: no matches outside intentional destructive/success semantic colors — confirms the single-accent rule (Global Constraints) held across all 16 pages plus the shell.

- [ ] **Step 4: Grep for leftover raw zinc classes**

```bash
grep -rln "text-zinc-\|bg-zinc-\|border-zinc-" app --include="*.tsx"
```

Expected: no matches (everything should route through `text-foreground`/`bg-background`/`border-border`/`text-muted-foreground` tokens now). Fix any file this lists before proceeding.

- [ ] **Step 5: Manual full walkthrough**

```bash
npm run dev
```

As a guest: browse catalog, view a product, hit checkout (redirected to login).
As a customer: log in, add to cart, apply a coupon, complete checkout, view order confirmation, view order history, view delivery page if applicable.
As an admin: confirm "Panel Admin" appears in the header dropdown, walk through all 7 admin tabs (products, categories, orders, coupons, promotions, pickup-locations, audit-log), create/edit/delete one record in at least two of them to confirm `Sheet`/`AlertDialog` flows work.
Toggle theme at each step — confirm no unstyled flash, no low-contrast text in either mode.
Resize to 375px width — confirm the header collapses into the `Sheet` menu and no page has horizontal scroll.

- [ ] **Step 6: Final commit if any fixes were needed**

```bash
git add -A
git commit -m "fix(frontend): resolve regressions found in full redesign walkthrough"
```

(Skip this commit if Steps 1-5 found nothing to fix.)
