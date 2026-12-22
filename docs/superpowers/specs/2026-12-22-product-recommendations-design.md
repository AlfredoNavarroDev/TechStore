# Productos relacionados y recomendaciones — diseño

**Fecha**: 2026-12-22
**Estado**: Aprobado por usuario, pendiente de plan de implementación

## Motivación

TechStore hoy no tiene ninguna noción de "productos relacionados" ni de
recomendaciones personalizadas. La búsqueda actual (`ILIKE` sobre
`product.name`, cacheada en Redis por versión de catálogo) resuelve "encontrar
un producto por nombre", pero no resuelve "qué más le podría interesar a este
usuario" — la pieza que un e-commerce "hecho y derecho" (referencia del
usuario: Amazon/Temu) sí tiene.

Esta feature agrega esa pieza en cuatro superficies del frontend:

1. Página de producto → **"Relacionados"**
2. Home → **"Recomendado para ti"**
3. Carrito → **"Te puede interesar"**
4. Confirmación de pedido (post-compra) → reusa "Relacionados" con los
   productos recién comprados

## Alcance

**Incluye**: todo lo de arriba, basado en reglas + contadores (sin ML, sin
embeddings/vector search — decisión explícita, ver "Alternativas
descartadas").

**No incluye** (fuera de alcance de este diseño, posible trabajo futuro):

- Vector/semantic search (RediSearch con embeddings) — el catálogo es chico y
  reglas+contadores ya cubren el caso de uso; se deja la puerta abierta si el
  catálogo crece mucho o se pide búsqueda por significado.
- Explicación visible al usuario de "por qué te recomendamos esto" (no
  pedido).
- Panel de administración para ver/ajustar manualmente las recomendaciones.

## Decisiones ya tomadas (resumen de la sesión de brainstorming)

| Pregunta | Decisión |
|---|---|
| ¿Relacionados, recomendaciones, o ambos? | Ambos, un solo diseño |
| ¿Qué señales? | Compras + vistas + carrito |
| ¿Aplica a invitados? | Sí — reusa `guestCartId` ya existente |
| ¿Dónde se muestra? | Las 4 superficies listadas arriba |
| ¿Qué tan sofisticado el algoritmo? | Reglas + contadores (Redis sorted sets), no ML |

## Arquitectura

Módulo nuevo `backend/src/recommendations/`, hermano de `cart/`, `products/`,
`payments/`. Sin dependencias externas nuevas: usa `RedisService.client`
(`RedisClientType`, ya público) directo para sorted sets, y los repos TypeORM
que ya existen (`ProductVariant`, `Product`, `OrderItem`) para los fallbacks
por categoría/popularidad.

No se modifica `RedisService` — ya expone `client` públicamente y el patrón
establecido (`getCatalogVersion`/`bumpCatalogVersion`) es que cada consumidor
hace su propio try/catch inline en vez de que `RedisService` tenga un wrapper
genérico por tipo de operación. `RecommendationsService` sigue el mismo
patrón.

### Identidad del actor

Reusa `CartActor` (`{ userId?: string; guestCartId?: string }`, definido en
`cart.service.ts`) — no se crea un tipo nuevo. La clave Redis derivada es
`actorKey = user:{userId}` o `guest:{guestCartId}`.

### Puntos de enganche (una línea en código existente, sin reestructurar)

- `payments.service.ts`, mismo bloque donde ya se llama
  `this.redis.bumpCatalogVersion()` (línea 130, dentro de la transacción ya
  commiteada) → `await this.recommendations.recordPurchase(cartItems.map(i => i.productVariantId))`.
  `RecommendationsService.recordPurchase` resuelve internamente
  `productVariantId → productId` (una query a `ProductVariant`) — el caller no
  necesita saber ese detalle.
- `cart.service.ts`, `addItem()`, después de persistir el item (ambas ramas,
  user y guest) → `await this.recommendations.recordCartAdd(actor, productVariantId)`.
- Endpoint nuevo `POST /recommendations/view` → `recordView(actor, productId)`,
  llamado por el frontend al montar la página de producto.

### Endpoints de lectura

Mismo patrón que `CartController`: `@Public()` + `OptionalJwtAuthGuard` +
header `X-Guest-Cart-Id`, `@CurrentUser()` para `JwtPayload | undefined`.

- `GET /recommendations/related/:productId?limit=8` — relacionados. Se usa
  tanto en la página de producto como en la confirmación de pedido (el
  frontend la llama una vez por cada producto recién comprado).
- `GET /recommendations/for-you?limit=12` — home, requiere actor (user o
  guest).
- `GET /recommendations/cart-suggestions?limit=8` — carrito, requiere actor
  con carrito activo.

## Modelo de datos (Redis)

Tres sorted sets, sin tabla nueva en Postgres (los contadores son
reconstruibles desde tráfico nuevo — no son fuente de verdad crítica).

- **`related:{productId}`** — member = otro `productId`, score = peso
  acumulado. Compra confirmada suma `+3` al par (todas las combinaciones de
  productos distintos dentro de la misma orden), agregar-al-carrito suma `+1`.
  Un solo set cubre "comprados juntos" y "agregados juntos al carrito" sin
  mantener dos estructuras separadas. Sin TTL — ver "Riesgos" sobre
  crecimiento.
- **`user:{actorKey}:recent`** — member = `productId`, score = timestamp
  (epoch ms). Toda vista/agregado-a-carrito/compra hace `ZADD` (refresca
  recencia si ya estaba), se capa a los últimos 30 miembros vía
  `ZREMRANGEBYRANK`, TTL 30 días que se refresca (`EXPIRE`) en cada escritura.
- **`popular:global`** — member = `productId`, score = total de compras.
  Fallback de cold-start cuando el actor no tiene historial (invitado nuevo) y
  relleno cuando `related:{id}` no tiene suficientes pares.

## Composición en lectura

- **Relacionados(productId, limit)**: `ZREVRANGE related:{id} 0 limit-1
  WITHSCORES`. Si hay menos de `limit`, se completa con una query a Postgres
  (misma `categoryId`, excluye el producto mismo y los ya incluidos, orden por
  más reciente) hasta llegar a `limit`.
- **Para-ti(actor, limit)**: `ZREVRANGE user:{actorKey}:recent 0 9` → de esos
  hasta 10 productos se obtienen `categoryId`/`brand` (Postgres) → se buscan
  productos en esas categorías/marcas, excluyendo los que el actor ya compró
  (si `userId`, se chequea contra `OrderItem`; si `guestCartId`, se excluyen
  los que ya están en `recent`), ordenados por score de `popular:global`. Si
  `recent` está vacío (actor sin historial) se cae directo a `ZREVRANGE
  popular:global 0 limit-1`.
- **Carrito-sugerencias(actor, limit)**: se obtiene el carrito actual vía
  `CartService.getCart(actor)` (ya existe, no se toca su contrato); para cada
  `productVariantId` distinto se resuelve su `productId` (query propia de
  `RecommendationsService`, no se modifica `CartItemView` para no tocar un
  contrato ya estable) y se hace `ZREVRANGE related:{id}` por cada uno,
  mergeando y excluyendo productos que ya están en el carrito, hasta `limit`.

## Manejo de errores (fail-open, igual que el resto de la cache)

- **Escritura** (`recordView`/`recordCartAdd`/`recordPurchase`): try/catch
  inline; si Redis falla, se loguea warning y se sigue. Nunca bloquea ver un
  producto, agregar al carrito, ni confirmar un pago — son side-effects, no
  parte del camino crítico.
- **Lectura** (`related`/`for-you`/`cart-suggestions`): si Redis falla, se cae
  directo a la query Postgres pura (misma categoría / más vendido global). La
  sección nunca desaparece de la UI; en el peor caso pierde personalización y
  muestra "mismo rubro" o "populares" en su lugar.

## Riesgos / deuda aceptada conscientemente

- `related:{id}` no tiene TTL — crece con cada compra/carrito nuevo. Acotado
  en la práctica por el tamaño del catálogo (pocos productos → pocos pares
  posibles), pero si el catálogo crece mucho se puede acotar con
  `ZREMRANGEBYRANK` a los top ~50 pares por producto. No se implementa ahora
  porque no hay evidencia de que haga falta.
- Los contadores no persisten en Postgres (no hay snapshot/backup). Se acepta
  porque no son datos transaccionales — una pérdida de Redis los reconstruye
  con tráfico nuevo, al igual que el cache de catálogo ya existente.

## Alternativas descartadas

- **Job batch nocturno** (tabla `product_recommendation` en Postgres,
  recalculada por cron): más barato en lectura, pero agrega staleness de hasta
  24h, requiere un scheduler que hoy no existe en el proyecto, y de todas
  formas hay que trackear vistas/carrito en algún lado antes de que el batch
  corra — no evita el tracking, solo lo pospone.
- **Embeddings/vector search** (RediSearch): over-engineering para el tamaño
  actual del catálogo; agrega un pipeline de embeddings (API externa o modelo
  local) sin beneficio claro sobre reglas+contadores en este estadio.
- **Snapshot periódico de los sorted sets a Postgres**: complejidad
  operacional (job de backup/restore) sin beneficio claro — los contadores no
  son críticos y se autoreconstruyen.

## Testing

- **Unit** (`recommendations.service.spec.ts`): fail-open en cada método
  (Redis caído → fallback válido, no lanza), pesos correctos (compra `+3` >
  carrito `+1`), capeo de `recent` a ~30 miembros, cold-start (`recent` vacío
  → `popular:global`).
- **E2E**: confirmar un pago → `related` del par de productos refleja el
  nuevo peso; vista de invitado → `for-you` cambia; agregar al carrito →
  `cart-suggestions` lo refleja.
- **Frontend**: tests de render para las 4 secciones nuevas (lista, estado
  vacío, loading) — mismo patrón que los tests de guest cart ya existentes.

## Próximo paso

Invocar `writing-plans` para desglosar esto en un plan de implementación
ejecutable.
