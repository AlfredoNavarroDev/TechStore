"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { Menu, ShoppingCart } from "lucide-react";
import { CajitoMark } from "@/components/cajito";
import { getCart, type CartActor } from "@/lib/cart-client";
import { useCartCount } from "@/lib/cart-count-context";
import { AUTH_SHELL_ROUTES } from "@/lib/auth-shell-routes";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const PRIMARY_NAV = [{ href: "/", label: "Catálogo" }];
// Solo autenticado (mockup Stitch v2 cat_logo_*/mi_perfil_*): el header de
// invitado se queda con Catálogo + Iniciar sesión/Registrarse.
const AUTHENTICATED_NAV = [
  { href: "/orders", label: "Mis pedidos" },
  { href: "/profile", label: "Mi perfil" },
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
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const { count: cartCount, setCount: setCartCount } = useCartCount();
  const previousCount = useRef<number | null>(null);
  const [isBumping, setIsBumping] = useState(false);

  useEffect(() => {
    if (status === "loading") return;
    let cancelled = false;
    const actor: CartActor =
      status === "authenticated" && session?.accessToken
        ? { accessToken: session.accessToken }
        : {};
    getCart(actor)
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
    if (previousCount.current !== null && cartCount > previousCount.current) {
      setIsBumping(true);
      const timeout = setTimeout(() => setIsBumping(false), 300);
      previousCount.current = cartCount;
      return () => clearTimeout(timeout);
    }
    previousCount.current = cartCount;
  }, [cartCount]);

  const isAdmin = status === "authenticated" && session?.role === "ADMIN";
  // /delivery es el panel del repartidor (gated en la propia página sobre
  // session.role === "DELIVERY"), no un localizador de tiendas: el enlace vive
  // dentro del menú autenticado y solo se renderiza para ese rol.
  const isDelivery = status === "authenticated" && session?.role === "DELIVERY";

  // /login, /register y /reset-password traen su propio header minimal
  // (components/auth-shell.tsx, calco del mockup Stitch) — no el de la tienda.
  if (AUTH_SHELL_ROUTES.includes(pathname)) return null;

  const navItems =
    status === "authenticated" ? [...PRIMARY_NAV, ...AUTHENTICATED_NAV] : PRIMARY_NAV;

  const navLinks = (
    <>
      {navItems.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={cn(
            "text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
            pathname === item.href && "font-semibold text-foreground",
          )}
        >
          {item.label}
        </Link>
      ))}
    </>
  );

  return (
    <header className="liquid-glass sticky top-0 z-40 border-b border-border/80 bg-card/45 backdrop-blur-xl dark:bg-card/45">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="group flex items-center gap-2 font-semibold">
            <CajitoMark className="h-7 w-7" />
            TechStore
          </Link>
          <nav className="hidden items-center gap-6 md:flex">{navLinks}</nav>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />

          <Button variant="ghost" size="icon" asChild aria-label="Carrito">
            <Link href="/cart" className="relative">
              <ShoppingCart className="h-4 w-4" />
              {cartCount > 0 && (
                <Badge
                  className={`absolute -right-1 -top-1 h-4 min-w-4 justify-center rounded-full px-1 text-[10px] transition-transform duration-200 ${
                    isBumping ? "motion-safe:scale-125" : "motion-safe:scale-100"
                  }`}
                >
                  {cartCount}
                </Badge>
              )}
            </Link>
          </Button>

          {status === "loading" ? (
            <Skeleton className="h-9 w-9 shrink-0 rounded-full sm:w-28" />
          ) : status === "authenticated" ? (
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
                {isDelivery && (
                  <DropdownMenuItem asChild>
                    <Link href="/delivery">Mis entregas</Link>
                  </DropdownMenuItem>
                )}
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
              <Button asChild className="liquid-pill rounded-full">
                <Link href="/register">Registrarse</Link>
              </Button>
            </div>
          )}

          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label="Abrir menú">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left">
              <SheetTitle className="sr-only">Menú</SheetTitle>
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
