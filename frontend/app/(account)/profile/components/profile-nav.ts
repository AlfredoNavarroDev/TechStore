import { Heart, History, Package, UserRound, type LucideIcon } from "lucide-react";

// Secciones de "Mi Perfil" (mockup Stitch v2 mi_perfil_estilo_coolbox_*):
// recorte intencional sin Direcciones/Tarjetas de crédito/Autenticación —
// no existen como features en el backend (sin dirección guardada, sin
// medios de pago guardados, sin 2FA), así que no se agregan tabs muertos.
export const PROFILE_NAV_ITEMS = [
  { tab: "perfil", label: "Mi perfil", icon: UserRound },
  { tab: "favoritos", label: "Favoritos", icon: Heart },
  { tab: "compras", label: "Mis compras", icon: Package },
  { tab: "historial", label: "Historial", icon: History },
] as const satisfies { tab: string; label: string; icon: LucideIcon }[];

export type ProfileTab = (typeof PROFILE_NAV_ITEMS)[number]["tab"];

export function isProfileTab(value: string | null): value is ProfileTab {
  return PROFILE_NAV_ITEMS.some((item) => item.tab === value);
}
