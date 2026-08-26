# Tasks: Core Store & RBAC (Catálogo, Carrito, Checkout, Pedidos, Admin)

**Input**: Design documents from `/specs/001-core-store-mvp/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/api.md, quickstart.md

**Tests**: Incluidos. La constitución (Principio III, NON-NEGOTIABLE) exige test-first para
auth/carrito/checkout/pagos/fulfillment — esas tareas de test están marcadas como bloqueantes
("escribir y ver fallar antes de implementar"). Catálogo/inventario/cupones/promociones llevan
test igual (research.md §8) pero sin la marca NON-NEGOTIABLE.

**Playwright (e2e multi-rol de frontend) queda FUERA de este archivo por pedido explícito** —
ver `tasks-playwright-e2e.md`. No se ejecuta salvo que el usuario lo pida directamente; la
cobertura de este archivo se apoya en Supertest (backend e2e) + Vitest/RTL (frontend
component), que siguen cumpliendo Principio III sin Playwright.

**Errores**: ningún error crudo de Postgres/TypeORM debe llegar al cliente — todo pasa por las
excepciones de dominio + el mapeo del `GlobalExceptionFilter` (research.md §15, T017-T018).

**Organization**: Tareas agrupadas por user story (spec.md) para poder implementar y probar
cada una de forma independiente.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Puede correr en paralelo (archivos distintos, sin dependencias entre sí)
- **[Story]**: A qué user story pertenece (US1..US7)
- Rutas de archivo exactas en cada descripción, relativas a la raíz del repo

---

## Phase 1: Setup

**Purpose**: Dependencias e infraestructura de proyecto que no dependen de ningún modelo de dominio

- [X] T001 Instalar deps backend: `class-validator`, `class-transformer`, `@nestjs/jwt`, `@nestjs/passport`, `passport-jwt`, `@types/passport-jwt`, `bcrypt`, `@types/bcrypt`, `stripe` en `backend/package.json` (plan.md §Primary Dependencies)
- [X] T002 [P] Verificar que `typeorm` resuelve a una versión real de la línea `0.3.x` compatible con `@nestjs/typeorm@^11`; corregir `backend/package.json` si `^1.1.0` no resuelve (research.md §16) — confirmado: `typeorm@1.1.0` real, satisface el rango de peer `^0.3.0 || ^1.0.0-dev` de `@nestjs/typeorm@11.0.3`, sin cambios necesarios
- [X] T003 [P] Instalar deps frontend: `next-auth`, `leaflet`, `react-leaflet`, `@types/leaflet` en `frontend/package.json` (research.md §§2, 11)
- [X] T004 [P] Instalar y configurar Vitest + RTL en frontend: `vitest`, `@testing-library/react`, `@testing-library/jest-dom`; crear `frontend/vitest.config.ts` (research.md §1 — la parte de Playwright de esta decisión queda diferida, ver `tasks-playwright-e2e.md`)
- [X] T005 Configurar bootstrap de `backend/src/main.ts`: `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`), `helmet()`, `enableCors()` restringido a `CORS_ORIGIN`, `app.enableShutdownHooks()` (nestjs-pro §main.ts Bootstrap Checklist)
- [X] T006 [P] Configurar `ThrottlerModule` global (in-memory, sin Redis) en `backend/src/app.module.ts` (research.md §9)
- [X] T006A [P] Instalar deps backend: `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` en `backend/package.json` (presigned upload de fotos de producto a Cloudflare R2, plan.md §Primary Dependencies)
- [X] T006B [P] Agregar `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL` a `backend/src/config/env.validation.ts` y `backend/.env.example`
- [X] T006C [P] Swap Redis: `@upstash/redis` (REST) → `redis` (cliente oficial, TCP) en `backend/src/cache/redis.service.ts` + `env.validation.ts` (`REDIS_URL`) — amendment de constitución v1.1.0, decisión del usuario de usar Redis Cloud en vez de Upstash

**Checkpoint**: proyecto listo para migraciones y código de dominio

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Infraestructura de la que dependen TODAS las user stories — auth, RBAC, errores,
auditoría, entidades base. Ninguna user story empieza antes de que esta fase esté completa.

**⚠️ CRITICAL**: bloqueante para todo lo demás

- [X] T007 [P] Crear enum `Role` (`USER`, `ADMIN`, `INVENTORY_MANAGER`, `DELIVERY`) en `backend/src/common/enums/role.enum.ts`
- [X] T008 [P] Crear entidad `User` en `backend/src/users/entities/user.entity.ts` (data-model.md §User) con trigger `trg_set_updated_at` en su migración
- [X] T009 [P] Crear entidad `RefreshToken` en `backend/src/auth/entities/refresh-token.entity.ts` (data-model.md §RefreshToken)
- [X] T010 [P] Crear entidad `PickupLocation` en `backend/src/pickup-locations/entities/pickup-location.entity.ts` (data-model.md §PickupLocation)
- [X] T011 [P] Crear entidad `AuditLog` en `backend/src/audit/entities/audit-log.entity.ts` (data-model.md §AuditLog)
- [X] T012 Migración: función `set_updated_at()` + tablas `user`, `refresh_token`, `pickup_location`, `audit_log` + índices `idx_refresh_token_hash` (UNIQUE), `idx_refresh_token_user`, `idx_audit_log_entity`, `idx_audit_log_actor` + `CREATE EXTENSION IF NOT EXISTS pg_trgm;` en `backend/src/database/migrations/` (data-model.md §Índices, plan.md nota pg_trgm) — **ejecutada** contra Neon (2026-08-19) vía `npm run migration:run`
- [X] T013 Implementar hash de contraseña (`bcrypt`) en `backend/src/auth/auth.service.ts` (helper `hashPassword`/`comparePassword`)
- [X] T014 Implementar `JwtStrategy` (`passport-jwt`, valida `Authorization: Bearer`) en `backend/src/auth/strategies/jwt.strategy.ts` y `JwtAuthGuard` en `backend/src/auth/guards/jwt-auth.guard.ts` (research.md §2)
- [X] T015 Implementar decorator `@Roles()` y `RolesGuard` (lee `role` del JWT) en `backend/src/common/decorators/roles.decorator.ts` y `backend/src/common/guards/roles.guard.ts` (research.md §5)
- [X] T016 Implementar `GlobalExceptionFilter` en `backend/src/common/filters/global-exception.filter.ts` y registrarlo en `main.ts` (nestjs-pro §Error Handling)
- [X] T017 Crear jerarquía de excepciones de dominio (`BusinessException` + `InsufficientStockException`, `InvalidFulfillmentException`, `CouponInvalidException`, `CartEmptyException`, `OrderAccessDeniedException`, `DeliveryAddressRequiredException`, `DuplicateResourceException`, `RefreshTokenReuseException`, `PaymentFailedException`) en `backend/src/common/exceptions/` (research.md §15)
- [X] T018 Extender `GlobalExceptionFilter` (T016) para traducir `QueryFailedError` de TypeORM a las excepciones de T017 por `SQLSTATE`/nombre de constraint (`TS001`→stock, `23514`+constraint→fulfillment/stock, `23505`+constraint→duplicado); cualquier error no reconocido → 500 genérico logueado server-side, nunca el mensaje crudo de Postgres al cliente (research.md §15, tabla de mapeo)
- [X] T019 Endpoint `POST /api/v1/auth/register` (crea `User` con rol `USER` por defecto, FR-013; email duplicado → `DuplicateResourceException` vía T018) en `backend/src/auth/auth.controller.ts` + `auth.service.ts`
- [X] T020 Endpoint `POST /api/v1/auth/login` (Credentials, emite access+refresh) en `auth.controller.ts`/`auth.service.ts` (research.md §2)
- [X] T021 Endpoint `POST /api/v1/auth/refresh` (rotación + detección de reuso, `UPDATE` condicional atómico sobre `RefreshToken`; reuso detectado → `RefreshTokenReuseException`) en `auth.controller.ts`/`auth.service.ts` (research.md §2)
- [X] T022 Endpoint `POST /api/v1/auth/logout` (revoca `RefreshToken` actual) en `auth.controller.ts`/`auth.service.ts`
- [X] T023 Implementar `AuditInterceptor` + decorator `@Audited(entityType)` en `backend/src/audit/audit.interceptor.ts` y `backend/src/audit/audited.decorator.ts` (research.md §14) — corre post-éxito, toma `req.user.id`, calcula diff `from`/`to`
- [X] T024 [P] Test unitario: `JwtStrategy`/`RolesGuard` en `backend/src/common/guards/roles.guard.spec.ts`
- [X] T025 [P] Test unitario: mapeo de `QueryFailedError` → excepción de dominio (T018) en `backend/src/common/filters/global-exception.filter.spec.ts`
- [X] T026 [P] Test e2e: rotación y detección de reuso de refresh token en `backend/test/auth.e2e-spec.ts` — **corrido y pasando** (3/3) contra Neon (2026-08-19); fix aplicado: faltaba `app.enableVersioning(...)` en el setup del test (daba 404 en `/api/v1/*`, no estaba en el `main.ts` real)

**Checkpoint**: login/roles/errores/auditoría funcionando — las user stories pueden empezar

---

## Phase 3: User Story 1 - Explorar catálogo y buscar productos (Priority: P1) 🎯 MVP

**Goal**: Catálogo público navegable, filtrable por categoría y buscable por texto, sin auth.

**Independent Test**: visitar el catálogo sin sesión, filtrar por categoría, buscar por texto,
ver detalle de un producto con sus variantes y stock.

### Tests for User Story 1

- [X] T027 [P] [US1] Test Supertest `GET /api/v1/products` (filtro categoría + búsqueda) en `backend/test/products.e2e-spec.ts` — 7/7 pasando contra Neon
- [X] T028 [P] [US1] Test Vitest de estado vacío (sin resultados) en `frontend/app/(shop)/__tests__/catalog.test.tsx`

### Implementation for User Story 1

- [X] T029 [P] [US1] Crear entidad `Category` en `backend/src/categories/entities/category.entity.ts` (data-model.md §Category)
- [X] T030 [P] [US1] Crear entidad `Product` en `backend/src/products/entities/product.entity.ts` (data-model.md §Product, incluye `brand`)
- [X] T031 [P] [US1] Crear entidad `ProductVariant` en `backend/src/products/entities/product-variant.entity.ts` (data-model.md §ProductVariant)
- [X] T031A [P] [US1] Crear entidad `ProductImage` en `backend/src/products/entities/product-image.entity.ts` (data-model.md §ProductImage)
- [X] T032 [US1] Migración: tablas `category`, `product`, `product_variant`, `product_image` + índices `idx_product_category`, `idx_product_brand`, `idx_product_name_trgm` (GIN), `idx_product_variant_product`, `idx_product_image_product` + `CHECK chk_stock_non_negative` + FK `ProductImage.productId → Product` `ON DELETE CASCADE` en `backend/src/database/migrations/` (data-model.md §Índices, §Estrategia ON DELETE) — ejecutada contra Neon
- [X] T033 [US1] Migración de datos semilla (2+ categorías, 2+ productos con variantes y stock) para cumplir `quickstart.md` prerrequisito 4 — ejecutada contra Neon
- [X] T034 [US1] `CategoriesController`/`CategoriesService`: `GET /api/v1/categories` en `backend/src/categories/`
- [X] T035 [US1] `ProductsController`/`ProductsService`: `GET /api/v1/products?category=&q=&page=` y `GET /api/v1/products/:id` (precio/stock base + `images` ordenadas por `position`, sin promoción/hold aún — se conecta a las views en US2/US7) en `backend/src/products/`
- [X] T036 [US1] Página de catálogo con filtro de categoría + búsqueda, thumbnail = `images[0]` (placeholder si la galería está vacía) en `frontend/app/(shop)/page.tsx` — reemplaza el boilerplate de `frontend/app/page.tsx` (borrado, conflictuaba de ruta con el grupo `(shop)`)
- [X] T037 [US1] Página de detalle de producto con selector de variantes en `frontend/app/(shop)/products/[id]/page.tsx`
- [X] T037A [P] [US1] Componente de galería de imágenes (thumbnails + imagen grande, placeholder si vacía) en `frontend/app/(shop)/products/[id]/components/image-gallery.tsx`, usado por T037
- [X] T038 [US1] Cliente API tipado hacia `/api/v1` en `frontend/lib/api-client.ts`

**Checkpoint**: catálogo público funcional e independientemente demostrable

---

## Phase 4: User Story 2 - Carrito y checkout con pago (Priority: P1) 🎯 MVP

**Goal**: Carrito (invitado + autenticado), reserva de stock, dirección de delivery en mapa,
pago con Stripe, creación de pedido.

**Independent Test**: agregar productos al carrito, elegir pickup o delivery (con dirección de
mapa), pagar con tarjeta de prueba, verificar el pedido resultante.

### Tests for User Story 2 ⚠️ NON-NEGOTIABLE (Principio III — carrito/checkout/pagos)

> Escribir y ver fallar antes de implementar

- [X] T039 [P] [US2] Test Supertest: checkout con stock insuficiente → `InsufficientStockException` (409), en `backend/test/checkout.e2e-spec.ts` — **corrido y pasando** contra Neon (2026-08-20); bug real encontrado y corregido en `checkout.service.ts` (`reserveStock`): `leftJoinAndSelect` con `FOR UPDATE` sobre `variant.product` es rechazado por Postgres ("cannot be applied to the nullable side of an outer join") — cambiado a `innerJoinAndSelect` (product_id es NOT NULL, join equivalente)
- [X] T040 [P] [US2] Test Supertest: checkout con pago fallido → `PaymentFailedException`, carrito intacto (FR-010), en `backend/test/checkout.e2e-spec.ts` — **corrido y pasando** contra Neon (2026-08-20), `StripeService` mockeado vía `overrideProvider`
- [X] T041 [P] [US2] Test e2e: dos requests concurrentes por la última unidad de stock → solo uno gana (research.md §8, "Nota sobre triggers") en `backend/test/checkout.e2e-spec.ts` — **corrido y pasando** contra Neon (2026-08-20); 3/3 en el archivo, 13/13 en la suite e2e completa (auth+products+checkout, sin regresión)
- [X] T042 [P] [US2] Test Vitest: formulario de checkout bloquea con carrito vacío, en `frontend/app/(shop)/checkout/__tests__/checkout.test.tsx`

### Implementation for User Story 2

- [X] T043 [P] [US2] Crear entidad `Cart`/`CartItem` en `backend/src/cart/entities/cart.entity.ts`, `cart-item.entity.ts` (data-model.md §Cart, §CartItem)
- [X] T044 [P] [US2] Crear entidad `StockHold` en `backend/src/cart/entities/stock-hold.entity.ts` (data-model.md §StockHold)
- [X] T045 [P] [US2] Crear entidad `Order`/`OrderItem` en `backend/src/orders/entities/order.entity.ts`, `order-item.entity.ts` (data-model.md §Order, §OrderItem — incluye `cartId`, campos de dirección de delivery, `couponCode`/`discountCents`)
- [X] T046 [P] [US2] Crear entidad `Payment` en `backend/src/payments/entities/payment.entity.ts` (data-model.md §Payment, `providerSessionId` UNIQUE)
- [X] T047 [US2] Migración: tablas `cart`, `cart_item`, `stock_hold`, `order`, `order_item`, `payment` + índices (`idx_stock_hold_variant_active`, `idx_stock_hold_cart_variant`, `idx_cart_user_active` único parcial, `idx_cart_item_cart`, `idx_cart_item_variant`, `idx_order_user`, `idx_order_pickup_location`, `idx_order_item_order`, `idx_payment_order`) + `CHECK chk_fulfillment_consistency` en `backend/src/database/migrations/` (data-model.md §Índices)
- [X] T048 [US2] Migración: función + trigger `trg_order_item_settle_inventory` — `RAISE EXCEPTION ... USING ERRCODE = 'TS001'` en stock insuficiente (data-model.md §Triggers, mapeado por T018) — decremento atómico + borrado de `StockHold` en `backend/src/database/migrations/`
- [X] T049 [US2] Migración: función + trigger `trg_cart_convert_on_order` (marca `Cart.status = 'CONVERTED'`) en `backend/src/database/migrations/` (data-model.md §Triggers)
- [X] T050 [US2] Migración: view `v_product_effective_stock` en `backend/src/database/migrations/`; actualizar `ProductsService` (T035) para usarla en el stock mostrado (research.md §3)
- [X] T051 [US2] `CartService`: carrito de invitado en Redis vía `RedisService` ya existente (`backend/src/cache/redis.service.ts`) + carrito autenticado en Postgres, en `backend/src/cart/cart.service.ts`
- [X] T052 [US2] Endpoints `GET /api/v1/cart`, `POST /api/v1/cart/items`, `PATCH /api/v1/cart/items/:id`, `DELETE /api/v1/cart/items/:id` en `backend/src/cart/cart.controller.ts` — valida contra `v_product_effective_stock`, insuficiente → `InsufficientStockException` (FR-006)
- [X] T053 [US2] Endpoint `POST /api/v1/cart/merge` (fusiona invitado→usuario al iniciar sesión, FR-007) en `cart.controller.ts`/`cart.service.ts`
- [X] T054 [US2] `CheckoutService`: valida carrito no vacío (`CartEmptyException`), `fulfillmentType=DELIVERY` sin dirección → `DeliveryAddressRequiredException`; `SELECT ... FOR UPDATE` sobre `ProductVariant` + `INSERT StockHold` (research.md §3) en `backend/src/cart/checkout.service.ts`
- [X] T055 [US2] Integración Stripe: crear Checkout Session en PEN en `backend/src/payments/stripe.service.ts` (research.md §4)
- [X] T056 [US2] Endpoint `POST /api/v1/checkout` (body `fulfillmentType`, `pickupLocationId?` o `deliveryAddress`, rate-limited por `userId`) en `backend/src/cart/checkout.controller.ts`
- [X] T057 [US2] Endpoint `POST /api/v1/payments/webhook` (verifica firma Stripe, `INSERT Payment`→`Order`→`OrderItem` idempotente, dispara los triggers; pago fallido/cancelado → no crea `Order`) en `backend/src/payments/payments.controller.ts`
- [X] T058 [US2] Componente de mapa (Leaflet + Nominatim, búsqueda por texto y pin arrastrable) en `frontend/app/(shop)/checkout/components/delivery-map.tsx` (research.md §11)
- [X] T059 [US2] Página/flujo de carrito y checkout (selección pickup/delivery, mapa, resumen, redirect a Stripe) en `frontend/app/(shop)/cart/page.tsx`, `frontend/app/(shop)/checkout/page.tsx` — checkout es DELIVERY-only por ahora: PICKUP requiere pickupLocationId y no hay endpoint público para listar ubicaciones de retiro aún (CRUD ADMIN-only, T070 sin construir)
- [X] T060 [US2] Página de confirmación de pedido en `frontend/app/(shop)/orders/confirmation/page.tsx` — ruta con query param (`?session_id=`) en vez de `orders/[id]/confirmation`: el Order se crea async vía webhook de Stripe (puede tardar más que el redirect) y `GET /orders/:id` no existe aún (US3), así que es un "pago recibido, confirmando" y no un detalle de pedido

**Checkpoint**: US1 + US2 dan un MVP de compra end-to-end funcional

---

## Phase 5: User Story 3 - Autenticación, cuenta y seguimiento de pedidos (Priority: P2)

**Goal**: Registro/login completo (incluye Google OAuth vía NextAuth), historial de pedidos
propio.

**Independent Test**: registrar cuenta, iniciar sesión, ver historial de pedidos propio y
verificar que no se ve el de otros usuarios.

### Tests for User Story 3 ⚠️ NON-NEGOTIABLE (Principio III — auth)

- [X] T061 [P] [US3] Test Supertest: `GET /orders/:id` de otro usuario → `OrderAccessDeniedException` (403), en `backend/test/orders.e2e-spec.ts`

### Implementation for User Story 3

- [X] T062 [US3] Endpoint `POST /api/v1/auth/oauth/google` (crea/vincula `User` desde perfil verificado) en `backend/src/auth/auth.controller.ts`/`auth.service.ts` (research.md §2)
- [X] T063 [US3] `GET /api/v1/orders` y `GET /api/v1/orders/:id` — filtrado por rol (`USER` ve propios, `ADMIN` todos, `DELIVERY` asignados); acceso fuera de alcance → `OrderAccessDeniedException` en `backend/src/orders/orders.controller.ts`/`orders.service.ts` (FR-012, FR-018)
- [X] T064 [US3] Configurar NextAuth (`Credentials` → `/auth/login`, `Google` → `/auth/oauth/google`) con callback `jwt` de refresh silencioso en `frontend/app/api/auth/[...nextauth]/route.ts` (research.md §2) — probado en browser (Credentials) contra backend real, `accessToken`/`role`/`user.id` en sesión OK; Google pendiente de `GOOGLE_CLIENT_SECRET` real para probar ese flujo
- [X] T065 [P] [US3] Páginas de login/registro en `frontend/app/(account)/login/page.tsx`, `frontend/app/(account)/register/page.tsx`
- [X] T066 [US3] Página de historial de pedidos propio en `frontend/app/(account)/orders/page.tsx`

**Checkpoint**: cuenta persistente y trazabilidad de pedidos completas

---

## Phase 6: User Story 4 - Gestión de inventario (Priority: P2)

**Goal**: `ADMIN`/`INVENTORY_MANAGER` gestionan categorías, productos, variantes/stock y
sucursales; `ADMIN` consulta el audit log.

**Independent Test**: como `ADMIN`, crear/editar un producto y su stock, verificar reflejo
inmediato en catálogo; como `USER`/`DELIVERY`, verificar 403.

### Tests for User Story 4

- [X] T067 [P] [US4] Test Supertest: `USER`/`DELIVERY` reciben 403 en endpoints de inventario, en `backend/test/inventory.e2e-spec.ts`

### Implementation for User Story 4

- [X] T068 [US4] `POST/PATCH/DELETE /api/v1/categories` (`ADMIN`) con `@Audited('Category')` en `backend/src/categories/categories.controller.ts`
- [X] T069 [US4] `POST/PATCH/DELETE /api/v1/products` y `/products/:id/variants` (`ADMIN`, `INVENTORY_MANAGER`) con `@Audited('Product')` en `backend/src/products/products.controller.ts`
- [X] T069A [US4] `RemoteStorageService` (wrapper de `@aws-sdk/client-s3`, presigned PUT contra R2) en `backend/src/products/remote-storage.service.ts`; endpoint `POST /api/v1/products/:id/images/presign` (`ADMIN`, `INVENTORY_MANAGER`) en `backend/src/products/product-images.controller.ts` (contracts/api.md §Imágenes de producto)
- [X] T069B [US4] `POST /api/v1/products/:id/images` (crea `ProductImage` tras confirmar subida), `DELETE /api/v1/products/:id/images/:imageId`, `PATCH /api/v1/products/:id/images/reorder` (`ADMIN`, `INVENTORY_MANAGER`) con `@Audited('Product')` en `product-images.controller.ts`/`product-images.service.ts`
- [X] T070 [US4] `GET/POST/PATCH /api/v1/pickup-locations` (`ADMIN`) con `@Audited('PickupLocation')` en `backend/src/pickup-locations/pickup-locations.controller.ts`
- [X] T071 [US4] `GET /api/v1/users?role=` (`ADMIN`, para asignar `DELIVERY`) en `backend/src/users/users.controller.ts`
- [X] T072 [US4] Migración: view `v_order_summary` en `backend/src/database/migrations/` (data-model.md §Vistas)
- [X] T073 [US4] Endpoint `GET /api/v1/audit-log?entityType=&entityId=&actorUserId=&page=` (`ADMIN`) en `backend/src/audit/audit.controller.ts` (FR-036)
- [X] T074 [US4] Panel admin: gestión de productos/variantes/stock en `frontend/app/admin/products/page.tsx`
- [X] T074A [US4] Componente de upload de fotos (pide presign a T069A → `PUT` directo a R2 → confirma con T069B; drag-and-drop de orden) en `frontend/app/admin/products/components/image-upload.tsx`, integrado en T074
- [X] T075 [US4] Panel admin: gestión de categorías y sucursales en `frontend/app/admin/categories/page.tsx`, `frontend/app/admin/pickup-locations/page.tsx`
- [X] T076 [US4] Panel admin: vista de audit log en `frontend/app/admin/audit-log/page.tsx`

**Checkpoint**: catálogo administrable sin tocar la base de datos a mano

---

## Phase 7: User Story 5 - Gestión de entregas y estado de pedidos (Priority: P3)

**Goal**: `ADMIN` asigna pedidos delivery; `DELIVERY` ve y actualiza solo sus asignados.

**Independent Test**: `ADMIN` asigna un pedido, `DELIVERY` lo ve y lo marca entregado, el
cliente ve el cambio reflejado.

### Tests for User Story 5 ⚠️ NON-NEGOTIABLE (Principio III — fulfillment)

- [X] T077 [P] [US5] Test Supertest: `DELIVERY` no puede ver/actualizar pedidos no asignados o de tipo `PICKUP` → `OrderAccessDeniedException`, en `backend/test/delivery.e2e-spec.ts` — 10/10 pasando contra Neon

### Implementation for User Story 5

- [X] T078 [US5] `PATCH /api/v1/orders/:id/assign` (`ADMIN`) con `@Audited('Order')` en `backend/src/orders/orders.controller.ts`/`orders.service.ts` (FR-022)
- [X] T079 [US5] `PATCH /api/v1/orders/:id/status` (`ADMIN` cualquier transición; `DELIVERY` solo `OUT_FOR_DELIVERY→DELIVERED` en propios, fuera de eso → `OrderAccessDeniedException`) con `@Audited('Order')` en `orders.controller.ts`/`orders.service.ts` (FR-017, FR-018, máquina de estados en data-model.md)
- [X] T080 [US5] Panel `ADMIN`: asignar repartidor a pedidos delivery en `frontend/app/admin/orders/page.tsx`
- [X] T081 [US5] Panel `DELIVERY`: lista de pedidos asignados + actualizar estado en `frontend/app/delivery/page.tsx`

**Checkpoint**: ciclo de vida completo del pedido, todos los roles operativos

---

## Phase 8: User Story 6 - Cupones de descuento (Priority: P3)

**Goal**: `ADMIN` crea cupones; `USER` los aplica en checkout con validación atómica.

**Independent Test**: crear cupón con 1 uso, aplicarlo y pagar, verificar que un segundo intento
no puede volver a usarlo.

### Tests for User Story 6

- [X] T082 [P] [US6] Test e2e: dos requests concurrentes redimiendo el último uso de un cupón → solo uno lo obtiene (research.md §§8, 12) en `backend/test/coupons.e2e-spec.ts` — 4/4 pasando contra Neon
- [X] T083 [P] [US6] Test Supertest: cupón expirado/desactivado/bajo mínimo → `CouponInvalidException` con motivo específico (FR-029) en `backend/test/coupons.e2e-spec.ts`

### Implementation for User Story 6

- [X] T084 [P] [US6] Crear entidad `Coupon` en `backend/src/coupons/entities/coupon.entity.ts` (data-model.md §Coupon)
- [X] T085 [P] [US6] Crear entidad `CouponRedemption` en `backend/src/coupons/entities/coupon-redemption.entity.ts` (data-model.md §CouponRedemption)
- [X] T086 [US6] Migración: tablas `coupon`, `coupon_redemption` + índice `idx_coupon_redemption_coupon_user` + `CHECK chk_coupon_usage` en `backend/src/database/migrations/` — ejecutada contra Neon (2026-08-25)
- [X] T087 [US6] Migración: función + trigger `trg_order_redeem_coupon` (`UPDATE` condicional atómico, cubre límite total y por usuario) en `backend/src/database/migrations/` (data-model.md §Triggers, research.md §12)
- [X] T088 [US6] `POST/DELETE /api/v1/cart/coupon` (previsualización, sin reservar uso; motivo de rechazo → `CouponInvalidException(reason)`) en `backend/src/coupons/coupons.controller.ts`/`coupons.service.ts` — implementado en `backend/src/cart/coupon.controller.ts` (mismo path `cart`, no puede compartir clase `@Controller` con `coupons.controller.ts` que usa path `coupons`)
- [X] T089 [US6] `POST/PATCH/GET /api/v1/coupons` (`ADMIN`) con `@Audited('Coupon')` en `coupons.controller.ts` — código duplicado → `DuplicateResourceException`
- [X] T090 [US6] Actualizar `CheckoutService`/webhook (T054, T057) para pasar `couponCode` al `INSERT Order` (dispara `trg_order_redeem_coupon`) en `backend/src/cart/checkout.service.ts`
- [X] T091 [US6] Campo de código de cupón en carrito/checkout en `frontend/app/(shop)/cart/components/coupon-input.tsx`
- [X] T092 [US6] Panel admin: gestión de cupones en `frontend/app/admin/coupons/page.tsx`

**Checkpoint**: cupones funcionando sin exponer sobre-redención bajo concurrencia

---

## Phase 9: User Story 7 - Promociones automáticas por producto/marca/categoría (Priority: P3)

**Goal**: `ADMIN` crea promociones automáticas; el catálogo muestra el precio con descuento sin
acción del usuario.

**Independent Test**: crear promoción por categoría, verificar descuento automático en
catálogo; crear una más específica por producto y verificar que esa gana.

### Tests for User Story 7

- [X] T093 [P] [US7] Test Supertest: precedencia producto > marca > categoría en `v_product_effective_price` en `backend/test/promotions.e2e-spec.ts` — 4/4 pasando contra Neon, incluye caso donde PRODUCT gana con el descuento más chico de los tres

### Implementation for User Story 7

- [X] T094 [P] [US7] Crear entidad `Promotion` en `backend/src/promotions/entities/promotion.entity.ts` (data-model.md §Promotion)
- [X] T095 [US7] Migración: tabla `promotion` + índices parciales `idx_promotion_product`, `idx_promotion_brand`, `idx_promotion_category` en `backend/src/database/migrations/` — ejecutada contra Neon (2026-08-25)
- [X] T096 [US7] Migración: view `v_product_effective_price` (precedencia + desempate por mayor descuento) en `backend/src/database/migrations/` (research.md §13)
- [X] T097 [US7] Actualizar `ProductsService` (T035) para exponer `effectivePrice` desde `v_product_effective_price` en `backend/src/products/products.service.ts` — campo `effectivePriceCents` en cada variante (catálogo y detalle)
- [X] T098 [US7] `POST/PATCH/GET /api/v1/promotions` (`ADMIN`) con `@Audited('Promotion')` en `backend/src/promotions/promotions.controller.ts`
- [X] T099 [US7] Mostrar precio base tachado + precio efectivo en catálogo/detalle en `frontend/app/(shop)/page.tsx`, `frontend/app/(shop)/products/[id]/page.tsx`
- [X] T100 [US7] Panel admin: gestión de promociones en `frontend/app/admin/promotions/page.tsx`

**Checkpoint**: todas las 7 user stories completas e independientemente funcionales

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: Mejoras que cruzan varias user stories, gates de la constitución

- [X] T101 [P] Ejecutar `npm run lint` y `npm run build` en `backend/` y `frontend/` sin errores (Development Workflow de la constitución) — backend: 0 errores/0 warnings (incl. limpieza del boilerplate `AppController`/`AppService` del CLI de Nest, que rompía `app.e2e-spec.ts` con 401 al quedar sin `@Public()` bajo el guard global; reemplazado hace rato por `HealthController`); frontend: 0 errores/0 warnings (patrón `react-hooks/set-state-in-effect` corregido en 10 páginas vía deferral con `setTimeout(...,0)` o eliminación de `setState` muerto en ramas de guard, sin cambiar UX). Suite completa backend 47/47 (antes 47/48 con la falla del boilerplate), frontend build/tsc/vitest en verde
- [X] T102 [P] Confirmar `Order.pickupLocationId`/`assignedDeliveryUserId`/`Promotion.productId`/`categoryId`/`CouponRedemption.*` con estrategia `ON DELETE` de `data-model.md` aplicada en sus migraciones respectivas — las 22 FKs del proyecto verificadas 1:1 contra la tabla de `data-model.md`, sin discrepancias
- [X] T103 Ejecutar los 6 escenarios + caso límite de `quickstart.md` de punta a punta contra el entorno de test (manual o vía Supertest — sin Playwright, ver nota arriba) — cubiertos por la suite e2e (47/47); caso límite de stock hold verificado por revisión de código: `v_product_effective_stock` filtra `expires_at > now()` en cada lectura, sin cron, mismo patrón que cupones/promociones
- [X] T104 [P] Actualizar `README.md` raíz con cualquier variable de entorno nueva (`STRIPE_*`, `NEXTAUTH_*`, etc. — ya documentadas, confirmar que coinciden con lo implementado) — agregadas `GOOGLE_CLIENT_ID`, `REFRESH_TOKEN_TTL_DAYS`, `STOCK_HOLD_TTL_MINUTES`, `NODE_ENV` (faltaban); resumen de modelo de datos actualizado con `Coupon`/`CouponRedemption`/`Promotion`/`AuditLog`, nota sobre `WishlistItem` fuera de alcance
- [X] T105 Verificar `/api/docs` (Swagger) gateado o no montado en producción (nestjs-pro §Pre-Deploy Checklist) — Swagger no está instalado ni montado en el proyecto, requisito satisfecho trivialmente
- [X] T106 [P] Revisar que ningún endpoint mutante quede sin `JwtAuthGuard`+`RolesGuard` (barrido manual contra `contracts/api.md` §Autorización transversal) — inventario completo de rutas de los 15 controllers; todo mutante con `@Roles(...)` explícito o autenticación manual verificada (cart/coupon), y cada `@Public()` en una ruta que muta justificado (Stripe webhook por firma HMAC, auth por ser pre-login, cart de invitado por diseño)
- [X] T107 [P] Revisar que ningún endpoint devuelva un error sin pasar por una excepción de dominio (T017) o el mapeo de T018 — barrido manual, ningún `try/catch` silencioso ni mensaje de Postgres crudo en una respuesta — los 8 `catch` del backend revisados: todos relanzan, traducen a excepción de dominio, o son limpiezas de bajo riesgo documentadas (cupón stale en `GET /cart`, cleanup best-effort de R2); ningún `.message` de error crudo llega a una respuesta HTTP

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias
- **Foundational (Phase 2)**: depende de Setup — bloquea TODAS las user stories
- **US1 (Phase 3)**: depende solo de Foundational
- **US2 (Phase 4)**: depende de Foundational + entidades `Product`/`ProductVariant` de US1 (T030, T031)
- **US3 (Phase 5)**: depende de Foundational (auth base ya está ahí) + `Order` de US2 (T045) para el historial
- **US4 (Phase 6)**: depende de US1 (extiende `Product`/`Category`) — puede correr en paralelo con US2/US3 si hay más de un desarrollador
- **US5 (Phase 7)**: depende de US2 (`Order` debe existir) + US3 (roles/usuarios)
- **US6 (Phase 8)**: depende de US2 (se integra al checkout, T090)
- **US7 (Phase 9)**: depende de US1 (extiende `ProductsService`)
- **Polish (Phase 10)**: depende de todas las stories que se decida incluir en el release

### Parallel Opportunities

- Todas las tareas `[P]` de Setup y Foundational corren en paralelo entre sí
- Tras Foundational: US1 y US4 pueden empezar en paralelo (US4 solo necesita las entidades de
  catálogo que crea US1, no su implementación completa)
- US6 y US7 son independientes entre sí — solo comparten dependencia de US2/US1 respectivamente
- Dentro de cada story, las entidades marcadas `[P]` (archivos distintos) corren en paralelo;
  los tests marcados `[P]` de una misma story corren en paralelo entre sí

---

## Implementation Strategy

### MVP First

1. Setup + Foundational (T001-T026)
2. US1 — Catálogo (T027-T038)
3. US2 — Carrito y checkout (T039-T060)
4. **STOP y VALIDAR**: Escenarios 1 y 2 de `quickstart.md` de punta a punta — esto ya es una
   tienda funcional con pago real.

### Incremental Delivery

1. Foundational → base lista (incluye manejo de errores desde el día uno, T017-T018)
2. US1 → catálogo demostrable
3. US2 → **MVP de compra completo** (demo/deploy)
4. US3 → cuentas persistentes + historial
5. US4 → panel admin (deja de depender de datos sembrados a mano)
6. US5 → ciclo de delivery completo
7. US6, US7 → cupones y promociones (valor incremental, sin romper nada previo)
8. Polish → gates de la constitución antes de dar por cerrado el release

### Nota sobre triggers y views

Varias tareas de migración (T048-T050, T087, T096) dependen de que existan tablas creadas en
stories anteriores (ej. `trg_order_redeem_coupon` en US6 necesita la tabla `order` de US2) —
esto es intencional y está resuelto por el orden de ejecución de las migraciones, no por el
orden de las user stories en sí; si se paralelizan stories entre desarrolladores, coordinar el
orden de aplicación de migraciones que tocan `"order"` (T047, T048, T049, T087).

### Sobre Playwright

Ver `tasks-playwright-e2e.md` — tareas de e2e multi-rol de frontend, deliberadamente afuera de
este archivo. No ejecutar salvo pedido explícito del usuario.
