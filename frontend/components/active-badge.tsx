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
