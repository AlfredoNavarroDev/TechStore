"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CajitoMark } from "@/components/cajito";
import { Separator } from "@/components/ui/separator";
import { AUTH_SHELL_ROUTES } from "@/lib/auth-shell-routes";

export function SiteFooter() {
  const pathname = usePathname();
  // /login, /register y /reset-password traen su propio footer (auth-shell.tsx).
  if (AUTH_SHELL_ROUTES.includes(pathname)) return null;

  return (
    <footer className="border-t border-border">
      <div className="mx-auto w-full max-w-7xl px-6 py-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <CajitoMark className="h-5 w-5" />
            TechStore
          </span>
          <nav className="flex items-center gap-6">
            <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
              Catálogo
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
