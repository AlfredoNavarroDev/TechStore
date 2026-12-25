import Link from "next/link";
import { CajitoMark } from "@/components/cajito";
import { ThemeToggle } from "@/components/theme-toggle";

// Shell compartido por /login, /register y /reset-password — calco del
// "Minimal Auth Header" + "Aurora UI Dynamic Ambient Canvas" de los mockups
// Stitch (stitch-ai/.../iniciar_sesi_n_techstore_desktop, crear_cuenta_*).
// Cada página solo aporta la tarjeta de contenido (children).
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-background text-foreground">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="aurora-orb-1 absolute -top-32 -left-24 h-[680px] w-[680px] rounded-full blur-3xl" />
        <div className="aurora-orb-2 absolute top-1/4 -right-32 h-[620px] w-[620px] rounded-full blur-3xl" />
        <div className="aurora-orb-3 absolute -bottom-32 left-1/3 h-[640px] w-[640px] rounded-full blur-3xl" />
      </div>

      <header className="relative z-20 w-full">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          <Link href="/" className="inline-flex items-center gap-2 text-foreground hover:opacity-90">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded bg-primary text-primary-foreground">
              <CajitoMark className="h-4 w-4" />
            </span>
            <span className="text-base font-semibold">TechStore</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="rounded-full border border-border bg-card/70 px-3 py-1.5 text-sm font-medium text-foreground hover:text-primary"
            >
              Volver al catálogo
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-6 py-8">
        {children}
      </main>

      <footer className="relative z-10 py-4 text-center">
        <p className="text-xs text-muted-foreground">© {new Date().getFullYear()} TechStore Perú · Lima, Perú</p>
      </footer>
    </div>
  );
}
