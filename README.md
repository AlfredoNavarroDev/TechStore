# TechStore

Tienda digital de productos tecnológicos (laptops, PCs, componentes, periféricos), con delivery (tarifa fija) y recojo personal en sucursales.

Proyecto de portafolio — full-stack e-commerce con backend modular, auth, carrito, checkout y pagos.

## Stack

**Backend** (`backend/`)
- NestJS 11 + TypeORM sobre **Neon Postgres**
- **Redis** (cliente oficial, ej. Redis Cloud) — guest cart, cache de catálogo
- **Cloudflare R2** — fotos de producto (S3-compatible, URL guardada en Postgres)
- Auth: JWT + roles, puente con NextAuth para OAuth
- Stripe (Checkout Sessions + webhooks)
- API versionada por URI (`/api/v1`)

**Frontend** (`frontend/`)
- Next.js 16 (App Router) + React 19
- NextAuth (Credentials + Google)
- Tailwind CSS

## Estructura

```
TechStore/
├── backend/     # API NestJS
└── frontend/    # Next.js App Router
```

## Modelo de datos (resumen)

`User`, `Category`, `Product` + `ProductVariant` + `ProductImage`, `PickupLocation`, `Cart`/`CartItem`/`StockHold`, `Order`/`OrderItem` (`fulfillmentType`: DELIVERY | PICKUP), `Payment`, `Coupon`/`CouponRedemption`, `Promotion`, `AuditLog`. (`WishlistItem` está en `data-model.md` pero fuera de alcance de esta implementación — ver Assumptions del spec.)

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

Backend en **Render**, frontend en **Vercel**, dominios por defecto de cada proveedor.

## Scripts

| Comando | Dónde | Qué hace |
|---|---|---|
| `npm run start:dev` | backend | Nest en modo watch |
| `npm run test` / `test:e2e` | backend | Tests |
| `npm run migration:run` | backend | Corre migraciones TypeORM contra Neon |
| `npm run lint` | backend, frontend | Lint |
| `npm run build` | backend, frontend | Build de producción |
| `npm run dev` | frontend | Next dev server |
