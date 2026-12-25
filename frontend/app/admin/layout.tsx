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
  { href: "/admin/audit-log", label: "Auditoría" },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="relative">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="aurora-orb-1 absolute -top-32 -left-24 h-[680px] w-[680px] rounded-full opacity-60 blur-3xl" />
        <div className="aurora-orb-2 absolute top-1/4 -right-32 h-[620px] w-[620px] rounded-full opacity-60 blur-3xl" />
        <div className="aurora-orb-3 absolute -bottom-32 left-1/3 h-[640px] w-[640px] rounded-full opacity-60 blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-7xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-foreground">Panel de administración</h1>

        <nav className="mt-6 flex flex-wrap gap-2" aria-label="Módulos de administración">
          {ADMIN_NAV.map((item) => {
            const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "liquid-glass rounded-full px-4 py-2 text-sm font-medium transition-colors",
                  active
                    ? "liquid-pill bg-primary text-primary-foreground"
                    : "border border-border/70 bg-card/70 text-foreground hover:border-primary",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}
