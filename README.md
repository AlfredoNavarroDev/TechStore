# TechStore

Tienda digital de productos tecnológicos (laptops, PCs, componentes, periféricos), 100% delivery (tarifa fija, con mapa de seguimiento).

Proyecto de portafolio — full-stack e-commerce con backend modular, auth, carrito, checkout y pagos.

## Stack

**Backend** (`backend/`)
- NestJS 11 + TypeORM sobre **Neon Postgres**
- **Redis** (cliente oficial, ej. Redis Cloud) — guest cart, cache de catálogo
- **Cloudflare R2** — fotos de producto (S3-compatible, URL guardada en Postgres)
- Auth: JWT + roles (`USER`/`ADMIN`/`DELIVERY`), puente con NextAuth para OAuth, hash de contraseña con `bcrypt`
- **Stripe** (Checkout Sessions + webhooks)
- **Resend** — email transaccional (bienvenida, confirmación de pedido, reset de contraseña, estado de delivery)
- Validación de env y DTOs con **Zod** / `class-validator`
- Rate limiting con `@nestjs/throttler`, seguridad de headers con `helmet`
- API versionada por URI (`/api/v1`)

**Frontend** (`frontend/`)
- Next.js 16 (App Router) + React 19
- NextAuth (Credentials + Google)
- Tailwind CSS v4 + **shadcn/ui** (Radix UI) para componentes
- `react-hook-form` para formularios, `sonner` para toasts, `lucide-react` para íconos
- **Leaflet** / `react-leaflet` — mapa de seguimiento de delivery
- Vitest + Testing Library para tests

## Estructura

```
TechStore/
├── backend/     # API NestJS
└── frontend/    # Next.js App Router
```

## Funcionalidades

- **Catálogo**: categorías, productos con variantes e imágenes, búsqueda/filtros, recomendaciones de productos.
- **Cuenta**: registro, login (credenciales + Google vía NextAuth), recuperación de contraseña, perfil editable (datos + teléfono), historial de compras, favoritos (wishlist).
- **Carrito y checkout**: carrito con stock hold temporal, cupones, promociones, pago con Stripe Checkout (webhooks).
- **Pedidos**: seguimiento de estado (`PAID → PREPARING → OUT_FOR_DELIVERY → DELIVERED`), delivery a domicilio (tarifa fija) con mapa de seguimiento en vivo; rol `DELIVERY` dedicado para repartidores (solo puede marcar `OUT_FOR_DELIVERY → DELIVERED` en pedidos asignados).
- **Email transaccional** (Resend): bienvenida, confirmación de pedido, reset de contraseña, estado de delivery.
- **Panel admin**: productos, categorías, cupones, promociones, pedidos (gestión de estado), log de auditoría.
- **Auditoría**: registro de cambios sobre entidades sensibles (actor, diff antes/después, timestamp).

## Modelo de datos (resumen)

`User` (roles: `USER` | `ADMIN` | `DELIVERY`), `Category`, `Product` + `ProductVariant` + `ProductImage`, `Cart`/`CartItem`/`StockHold`, `Order`/`OrderItem` (delivery únicamente — sin recojo en sucursal), `Payment`, `Coupon`/`CouponRedemption`, `Promotion`, `WishlistItem`, `PasswordResetToken`, `AuditLog`.

## Variables de entorno

### `backend/.env`
```
DATABASE_URL=postgresql://user:pass@ep-xxx.neon.tech/techstore?sslmode=require
REDIS_URL=redis://default:password@host:port
JWT_SECRET=
JWT_EXPIRES_IN=15m
REFRESH_TOKEN_TTL_DAYS=7
GOOGLE_CLIENT_ID=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
STOCK_HOLD_TTL_MINUTES=15
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=techstore-products
R2_PUBLIC_URL=
CORS_ORIGIN=http://localhost:3000
RESEND_API_KEY=
EMAIL_FROM=TechStore <onboarding@resend.dev>
FRONTEND_URL=http://localhost:3000
PORT=3001
NODE_ENV=development
```

### `frontend/.env.local`
```
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1
```

## Levantar en local

```bash
# Backend
cd backend
npm install
npm run start:dev      # http://localhost:3001

# Frontend
cd frontend
npm install
npm run dev             # http://localhost:3000
```

No requiere Docker: Postgres (Neon), Redis (Redis Cloud) y storage de fotos (Cloudflare R2) son servicios cloud.

## Deployment

Backend en **Render**, frontend en **Vercel**, DB en **Neon**, Redis en **Redis Cloud** (official). Deploy automático: ambos proveedores conectan directo al repo de GitHub (push a `main` = deploy), sin paso manual ni deploy hook. `.github/workflows/*-ci.yml` solo corren lint + test + build como gate (no deployan).

### Orden de setup (hay dependencia circular de URLs — seguir este orden)

1. **Neon**: ya en uso (`DATABASE_URL`). Confirmar branch de prod separada de la branch de test (`TEST_DATABASE_URL`).
2. **Redis Cloud**: crear database free tier → copiar `REDIS_URL` (`redis://default:<password>@<host>:<port>`).
3. **Render** (backend):
   - New Web Service → conectar repo GitHub → Root Directory `backend`.
   - Build Command: `npm ci && npm run build` — Start Command: `npm run start:prod`.
   - Health Check Path: `/health`.
   - Variables de entorno: todas las de `backend/.env.example` con valores reales de prod (`CORS_ORIGIN` y `FRONTEND_URL` se completan en el paso 4, por ahora dejar el dominio de Vercel que se va a crear o placeholder).
   - Deploy → copiar la URL pública (`https://<nombre>.onrender.com`).
4. **Vercel** (frontend):
   - Import repo → Root Directory `frontend`.
   - Variables de entorno: `NEXT_PUBLIC_API_URL=https://<render-url>/api/v1`, `NEXTAUTH_URL=https://<vercel-url>`, `NEXTAUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
   - Deploy → copiar la URL pública (`https://<proyecto>.vercel.app` o dominio custom).
5. Volver a **Render** y actualizar `CORS_ORIGIN` y `FRONTEND_URL` con la URL real de Vercel → redeploy.
6. **Google Cloud Console** → OAuth Client → agregar redirect URI de prod: `https://<vercel-url>/api/auth/callback/google`.
7. **Stripe Dashboard** → Webhooks → agregar endpoint `https://<render-url>/api/v1/payments/webhook` → copiar el signing secret nuevo a `STRIPE_WEBHOOK_SECRET` en Render. Usar claves **live** solo cuando se valide todo en modo test.

### CI (GitHub Actions)

- `backend-ci.yml`: lint + build + `test` + `test:e2e` contra una Neon branch de test dedicada (`TEST_DATABASE_URL`, nunca producción) y un **Redis efímero** (`redis:7-alpine` como `services:` del job de GitHub Actions — container propio por run, no la Redis Cloud real de dev/prod; evita necesitar una segunda database en cuentas con plan free de una sola instancia). Secrets requeridos en el repo (Settings → Secrets → Actions): `TEST_DATABASE_URL`, `CI_JWT_SECRET`, `CI_STRIPE_SECRET_KEY`, `CI_STRIPE_WEBHOOK_SECRET`, `CI_R2_ACCOUNT_ID`, `CI_R2_ACCESS_KEY_ID`, `CI_R2_SECRET_ACCESS_KEY`, `CI_R2_BUCKET` (Stripe/R2 en CI pueden ser valores dummy — solo necesitan pasar la validación Zod de arranque, no se usan de verdad en los e2e specs actuales).
- `frontend-ci.yml`: lint + test (Vitest) + build, sin secrets reales (usa placeholders).
- Ambos workflows corren solo si cambió algo dentro de `backend/` o `frontend/` respectivamente (`paths` filter).

## Scripts

| Comando | Dónde | Qué hace |
|---|---|---|
| `npm run start:dev` | backend | Nest en modo watch |
| `npm run test` / `test:e2e` | backend, frontend (`test` solo) | Tests (frontend usa Vitest) |
| `npm run migration:generate` / `migration:create` | backend | Genera/crea una migration TypeORM |
| `npm run migration:run` / `migration:revert` | backend | Corre/revierte migraciones contra Neon |
| `npm run seed` | backend | Carga datos semilla |
| `npm run lint` | backend, frontend | Lint |
| `npm run build` | backend, frontend | Build de producción |
| `npm run dev` | frontend | Next dev server |
