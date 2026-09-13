import { Laptop, Gamepad2, Monitor, Mouse, Printer, Cpu, Box, type LucideIcon } from "lucide-react";

// No hay campo de ícono en Category (backend: solo id/name/slug), así que
// resolvemos por coincidencia de palabra clave en el slug. Fallback a Box
// para cualquier categoría que un admin cree y no matchee ninguna regla.
const KEYWORD_ICONS: Array<{ keywords: string[]; icon: LucideIcon }> = [
  { keywords: ["gamer", "gaming"], icon: Gamepad2 },
  { keywords: ["laptop", "notebook"], icon: Laptop },
  { keywords: ["monitor", "pantalla"], icon: Monitor },
  { keywords: ["periferico", "perifericos", "mouse", "teclado"], icon: Mouse },
  { keywords: ["impresora", "printer"], icon: Printer },
  { keywords: ["computadora", "desktop", "escritorio", "torre", "pc"], icon: Cpu },
];

export function getCategoryIcon(slug: string): LucideIcon {
  const normalized = slug.toLowerCase();
  for (const { keywords, icon } of KEYWORD_ICONS) {
    if (keywords.some((keyword) => normalized.includes(keyword))) {
      return icon;
    }
  }
  return Box;
}
