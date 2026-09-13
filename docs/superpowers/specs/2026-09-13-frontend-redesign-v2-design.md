# TechStore Frontend Redesign v2 — Marketplace visual layer

## Contexto

El rediseño de Sep 9-10 (shadcn/ui, `SiteHeader`/`SiteFooter`, tokens, restyle de las 16 páginas) existía solo en la rama `worktree-frontend-redesign` y nunca se había mergeado a `main` — por eso la app en producción seguía siendo el boilerplate de `create-next-app` sin navegación. Esa rama se mergeó a `main` como parte de este trabajo (merge commit, sin conflictos; `npm install` + lint + 13/13 tests + build verificados post-merge). Esta spec es la **capa v2** que se construye sobre esa base ya mergeada.

## Problema

Con la base v1 en `main`, la app ya es navegable y consistente, pero visualmente "plana": tarjetas de producto sin marca ni estado de stock, sin banners, sin jerarquía de categorías, sin la densidad/señales de confianza (precio tachado, disponibilidad, marca) que usan los sitios de referencia del mercado peruano de cómputo (CompuPlaza, R&M, Coolbox, Impacto, SB Data, MiPCLista — capturas de referencia revisadas con el usuario).

## Dirección visual (validada con el usuario vía companion visual)

- **Un solo acento**: azul (`--color-primary`, ya definido en v1). Rojo (`destructive`) solo para descuentos/estados críticos. Verde (`success`) para disponibilidad. Sin otros acentos.
- **Densidad dual, mismo lenguaje**:
  - **Páginas de venta** (home, catálogo, producto, carrito, checkout): tratamiento "marketplace" — hero banner, tira de categorías con íconos, tarjetas de producto con marca + precio tachado/final + estado de stock + botón de acción.
  - **Páginas de tarea** (cuentas, admin): mismos tokens/radios/badges/botones, pero sin banners ni iconografía grande — densidad funcional para trabajar rápido (esto es, en gran parte, lo que v1 ya construyó para admin; se ajustan solo detalles de badge/estado para que compartan vocabulario visual con las páginas de venta).
- Tipografía: se mantiene Geist Sans/Geist Mono de v1 (no se adopta Arial de las referencias — Geist ya da más carácter y ya está integrado).

## Feasibilidad de datos (verificada contra el modelo real, sin cambios de contrato backend)

| Campo en tarjeta | Estado | Fuente |
|---|---|---|
| Marca | Existe, no se renderiza | `product.brand` (`lib/api-client.ts`) |
| Precio con descuento | Existe y ya se renderiza | `effectivePriceCents` vs `priceCents` (catálogo ya lo usa) |
| Estado de stock (Disponible/Poco stock/Agotado) | Dato numérico existe; el estado de 3 niveles es derivado en frontend | `variant.effectiveStock` de la variante más barata (la misma que ya se usa para "Desde S/X"); umbrales: `0` → Agotado, `<5` → Poco stock, resto → Disponible. Constante local, sin campo backend nuevo. |
| Ícono de categoría | No existe en backend (`Category` solo tiene `id/name/slug`) | Mapa `slug → ícono lucide` en frontend. Sin migración. |

No se toca ningún contrato de API, ruta, ni `data-testid` existente (mismo criterio que v1).

## Componentes nuevos/extraídos

- **`components/product-card.tsx`** (nuevo, cliente o server según props): extrae el markup de tarjeta hoy inline en `(shop)/page.tsx:78-122`, para reusarlo en catálogo, home ("Más vendidos") y, si aplica, resultados relacionados en producto. Props: `product`, sin fetch propio.
  - Agrega: badge de marca (esquina superior o bajo la imagen), `Badge` de stock con color semántico (`success`/`ca8a04`-warning/`destructive`), badge de "-X%" cuando `hasDiscount`.
- **`components/category-icon-strip.tsx`** (nuevo): recibe `categories` (ya se obtienen en `getCategories()`), resuelve ícono por `slug` vía mapa local (`lucide-react`, fallback a un ícono genérico `Box` si el slug no está mapeado), enlaza a `/?category=slug`.
- **`components/hero-banner.tsx`** (nuevo, contenido estático/config por ahora — no hay CMS): un solo banner por vista, no apilar varios como las referencias. Home usa un banner; catálogo no lleva hero (evita duplicar jerarquía).
- **Stock helper**: `lib/stock-status.ts` — función pura `getStockStatus(effectiveStock: number): "available" | "low" | "out"` con los umbrales de arriba, reusada por `product-card` y por producto detalle.

## Tratamiento por página

- **Home (`(shop)/page.tsx` pasa a ser landing, catálogo se mueve o se mantiene combinado — decisión de implementación)**: `HeroBanner` → `CategoryIconStrip` → sección "Más vendidos"/"Nuevos" usando `ProductCard` en grid de 4 columnas (desktop).
- **Catálogo**: sidebar de filtros (precio — sin rango real en backend hoy, se puede omitir slider o usar filtro simple por categoría/marca ya soportado; **no inventar filtro de precio si el backend no lo soporta** — verificar `getProducts` params antes de prometer slider de precio) + grid de `ProductCard`.
- **Producto detalle**: agrega marca junto al nombre, `Badge` de stock junto al selector de variante (ya existe `variant-selector.tsx`, se le pasa el stock derivado).
- **Carrito/checkout**: sin cambios estructurales grandes; se homologan badges de stock/descuento si se muestran ahí.
- **Cuentas/Admin**: sin banners; se revisan los `Badge` de estado (activo/inactivo/agotado) ya construidos en v1 para que compartan la misma paleta semántica (verde/ámbar/rojo) que los nuevos badges de stock de venta.

## Non-goals (igual que v1, reafirmado)

- Sin cambios de contrato backend, rutas o `data-testid`.
- Sin CMS para banners — contenido de hero es estático/hardcodeado por ahora.
- Sin slider de filtro de precio si `getProducts` no lo soporta hoy (verificar antes de implementar; si no existe, queda fuera de esta spec).
- Sin fotos reales de producto todavía — se usan los placeholders/estado "Sin foto" ya existente en `product-card`.

## Testing

- Mismo criterio v1: leer cada `__tests__` antes de tocar una página, preservar `data-testid` y roles usados en tests existentes (`empty-state`, etc.).
- Nuevo: test unitario para `getStockStatus` (3 umbrales) y snapshot/render test de `ProductCard` con los 3 estados de stock + con/sin descuento + con/sin marca.
- Manual: light/dark, guest/cliente/admin, catálogo vacío (empty state), producto sin variantes con stock.

## Rollout

1. Extraer `ProductCard` + `stock-status.ts` (refactor sin cambio visual aún) — confirma que nada se rompe antes de agregar features.
2. Agregar marca + badge de stock + badge de descuento al `ProductCard`.
3. `CategoryIconStrip` + wire en home/catálogo.
4. `HeroBanner` en home.
5. Homologar badges de estado en admin/cuentas a la misma paleta semántica.

Cada bloque: `npm run lint`, `npm run test`, `npm run build`, chequeo manual (light/dark, 3 roles).

## Motion & polish (addendum)

TechStore es mayormente **Operate mode** (catálogo, carrito, checkout, cuentas, admin son pantallas de tarea, no de marketing) — solo el hero del home tiene un componente de venta/persuasión. Por eso las reglas de copy/landing de `design-taste-frontend` (límite de palabras en hero, ban de eyebrows, etc.) **no aplican** fuera de esa pieza puntual; el resto usa las guías de animación/accesibilidad de `ui-ux-pro-max`, `emil-design-eng`, Vercel (`nextjs`, React best practices, `shadcn`) y Web Interface Guidelines.

### Reglas globales

- Animar solo `transform`/`opacity`. Nunca `transition: all`, nunca animar `width/height/top/left`.
- 150-300ms para micro-interacciones; `ease-out` en entradas, `ease-in-out` en movimiento en pantalla. Sin `ease-in` (se siente lento/con delay).
- Honrar `prefers-reduced-motion`: toda animación más allá de un fade/color simple se reduce o apaga.
- `focus-visible:ring-*` en todo elemento interactivo — nunca `outline-none` sin reemplazo.
- Loading: texto termina en "…" ("Guardando…"); el botón de submit se deshabilita recién al iniciar el request (no antes) y muestra spinner mientras dura.
- Interactividad aislada en Client Components "leaf" chicos (ej. el badge del carrito), no en todo `SiteHeader`/`layout` — Server Components no llevan `"use client"` innecesario (regla RSC de `vercel:nextjs`/React best practices).

### Aplicado a los componentes de esta spec

- **`ProductCard`**: `active:scale-[0.98]` en el link completo (feedback de press); imagen con `hover:scale-[1.03] transition-transform duration-300 ease-out` dentro del `overflow-hidden` ya existente; el `hover:border-primary/50` actual suma `transition-colors duration-200` explícito.
- **`CategoryIconStrip`**: entrada en cascada (~40ms por ítem) vía CSS `animation-delay` por `nth-child` — sin JS, sigue siendo Server Component.
- **`HeroBanner`**: una sola entrada (opacity + `translateY(8px)`, ~400ms ease-out) al montar. Sin parallax ni scroll-hijack — es un banner funcional (lleva a una categoría/oferta), no una pieza de scrollytelling.
- **Añadir al carrito**: botón deshabilitado + spinner mientras corre el Server Action; al confirmar, toast de `sonner` (ya instalado) + el badge de cantidad en el header hace un "bump" de escala (1 → 1.15 → 1, ~250ms) en un Client Component chico que envuelve solo el badge.
- **Badges de stock/descuento**: color + texto siempre juntos (ya cumplido en el spec — nunca color solo). Sin animación, son indicadores de estado.
- **Dropdowns/Sheets/Dialogs** (admin, cuentas): ya animados vía Radix/shadcn (`data-state` + tailwindcss-animate) con origen desde el trigger, duración 150-250ms — no se tocan.
- **Touch targets**: iconos de carrito/hamburguesa/theme-toggle necesitan área de toque ≥44×44px aunque el ícono visual sea 20-24px (padding en el botón, no agrandar el ícono).

### Fuera de alcance

- Reglas de copy/landing de `design-taste-frontend` (em-dash, límite de palabras de hero, eyebrows, bans de layout de marketing) fuera del hero del home.
- GSAP / scroll-hijacking — no hace falta scrollytelling en catálogo/checkout.

## Preguntas abiertas / a confirmar en implementación

- ¿Home y catálogo son la misma ruta (`/`) o se separan (`/` = landing con hero, `/catalogo` = grid+filtros puro)? Definir antes de tocar rutas — **no cambiar la URL de catálogo** si algo depende de ella (revisar tests/links antes).
- Confirmar en `lib/api-client.ts` los parámetros reales de `getProducts` antes de prometer cualquier filtro nuevo (marca, precio) en la UI — si no existen server-side, el filtro queda para una iteración futura con cambio de backend, fuera de alcance de esta spec.
