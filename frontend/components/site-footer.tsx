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
