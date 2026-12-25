const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

export interface Category {
  id: string;
  name: string;
  slug: string;
}

export interface ProductImage {
  id: string;
  url: string;
  position: number;
}

export interface ProductVariant {
  id: string;
  attributes: Record<string, string>;
  priceCents: number;
  stockQuantity: number;
  // Completado por ProductsService.attachEffectiveStock desde
  // v_product_effective_stock (stockQuantity - holds activos) —
  // undefined solo si el backend no lo calculó (no debería pasar en
  // findAll/findById, que siempre lo adjuntan).
  effectiveStock?: number;
  // Completado por ProductsService.attachEffectivePrice desde
  // v_product_effective_price (precedencia PRODUCT > BRAND > CATEGORY de
  // Promotion, research.md §13) — igual a priceCents si no hay ninguna
  // promoción vigente aplicable. undefined solo si el backend no lo calculó.
  effectivePriceCents?: number;
}

export interface Product {
  id: string;
  name: string;
  description: string | null;
  brand: string | null;
  category: Category;
  variants: ProductVariant[];
  images: ProductImage[];
}

export interface PaginatedProducts {
  data: Product[];
  page: number;
  pageSize: number;
  total: number;
}

export interface FindProductsParams {
  category?: string;
  q?: string;
  page?: number;
}

export async function getCategories(): Promise<Category[]> {
  const res = await fetch(`${API_URL}/categories`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`No se pudo cargar las categorías (${res.status})`);
  }
  return res.json() as Promise<Category[]>;
}

// T075 — panel admin de categorías (US4). Shape confirmado contra
// backend/src/categories/categories.controller.ts (CreateCategoryDto /
// UpdateCategoryDto): { name, slug }, ambos requeridos en creación,
// opcionales en update. DELETE responde 200 con void (categories.service.ts
// remove()), no hay body que parsear.
export interface CreateCategoryInput {
  name: string;
  slug: string;
}

export type UpdateCategoryInput = Partial<CreateCategoryInput>;

export async function createCategory(
  accessToken: string,
  input: CreateCategoryInput,
): Promise<Category> {
  const res = await fetch(`${API_URL}/categories`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `No se pudo crear la categoría (${res.status})`);
  }
  return res.json() as Promise<Category>;
}

export async function updateCategory(
  accessToken: string,
  id: string,
  input: UpdateCategoryInput,
): Promise<Category> {
  const res = await fetch(`${API_URL}/categories/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `No se pudo actualizar la categoría (${res.status})`);
  }
  return res.json() as Promise<Category>;
}

export async function deleteCategory(accessToken: string, id: string): Promise<void> {
  const res = await fetch(`${API_URL}/categories/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `No se pudo eliminar la categoría (${res.status})`);
  }
}

export async function getProducts(
  params: FindProductsParams = {},
): Promise<PaginatedProducts> {
  const search = new URLSearchParams();
  if (params.category) search.set("category", params.category);
  if (params.q) search.set("q", params.q);
  if (params.page) search.set("page", String(params.page));
  const qs = search.toString();

  const res = await fetch(`${API_URL}/products${qs ? `?${qs}` : ""}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`No se pudo cargar el catálogo (${res.status})`);
  }
  return res.json() as Promise<PaginatedProducts>;
}

export async function getProduct(id: string): Promise<Product | null> {
  const res = await fetch(`${API_URL}/products/${id}`, { cache: "no-store" });
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`No se pudo cargar el producto (${res.status})`);
  }
  return res.json() as Promise<Product>;
}

// T074/T074A — gestión de inventario (ADMIN, INVENTORY_MANAGER): CRUD de
// productos/variantes + galería de imágenes. Shape verificado contra
// backend/src/products/products.controller.ts + products.service.ts +
// dto/create-product.dto.ts + dto/update-product.dto.ts +
// dto/create-product-variant.dto.ts + dto/update-product-variant.dto.ts +
// product-images.controller.ts + product-images.service.ts + remote-storage.service.ts
// (no se asume el shape, ese backend ya está terminado y estable).

export interface CreateProductInput {
  name: string;
  description?: string;
  brand?: string;
  categoryId: string;
}

export interface UpdateProductInput {
  name?: string;
  description?: string;
  brand?: string;
  categoryId?: string;
}

export interface CreateVariantInput {
  attributes?: Record<string, string>;
  priceCents: number;
  stockQuantity: number;
}

export interface UpdateVariantInput {
  attributes?: Record<string, string>;
  priceCents?: number;
  stockQuantity?: number;
}

// Respuesta de POST /products/:id/images/presign (remote-storage.service.ts
// PresignedUpload) — distinta del ProductImage embebido en Product.images.
export interface PresignedImageUpload {
  uploadUrl: string;
  publicUrl: string;
  key: string;
}

// Respuesta de POST /products/:id/images (confirmación) y de
// DELETE /products/:id/images/:imageId — usa `imageId`, NO `id`, a propósito
// (ver comentario en product-images.service.ts sobre el AuditInterceptor
// resolviendo entityId contra el Product padre). Distinta del ProductImage
// embebido en Product.images.
export interface ConfirmedProductImage {
  imageId: string;
  productId: string;
  url: string;
  position: number;
  createdAt: string;
}

export interface ReorderImageResult {
  imageId: string;
  position: number;
}

async function parseAdminJson<T>(res: Response, fallbackMessage: string): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `${fallbackMessage} (${res.status})`);
  }
  return res.json() as Promise<T>;
}

async function parseAdminVoid(res: Response, fallbackMessage: string): Promise<void> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `${fallbackMessage} (${res.status})`);
  }
}

export async function createProduct(
  accessToken: string,
  input: CreateProductInput,
): Promise<Product> {
  const res = await fetch(`${API_URL}/products`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });
  return parseAdminJson<Product>(res, "No se pudo crear el producto");
}

export async function updateProduct(
  accessToken: string,
  productId: string,
  input: UpdateProductInput,
): Promise<Product> {
  const res = await fetch(`${API_URL}/products/${productId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });
  return parseAdminJson<Product>(res, "No se pudo actualizar el producto");
}

export async function deleteProduct(accessToken: string, productId: string): Promise<void> {
  const res = await fetch(`${API_URL}/products/${productId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return parseAdminVoid(res, "No se pudo eliminar el producto");
}

export async function createVariant(
  accessToken: string,
  productId: string,
  input: CreateVariantInput,
): Promise<ProductVariant> {
  const res = await fetch(`${API_URL}/products/${productId}/variants`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });
  return parseAdminJson<ProductVariant>(res, "No se pudo crear la variante");
}

export async function updateVariant(
  accessToken: string,
  productId: string,
  variantId: string,
  input: UpdateVariantInput,
): Promise<ProductVariant> {
  const res = await fetch(`${API_URL}/products/${productId}/variants/${variantId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });
  return parseAdminJson<ProductVariant>(res, "No se pudo actualizar la variante");
}

export async function deleteVariant(
  accessToken: string,
  productId: string,
  variantId: string,
): Promise<void> {
  const res = await fetch(`${API_URL}/products/${productId}/variants/${variantId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return parseAdminVoid(res, "No se pudo eliminar la variante");
}

export async function presignProductImage(
  accessToken: string,
  productId: string,
  fileName: string,
  contentType: string,
): Promise<PresignedImageUpload> {
  const res = await fetch(`${API_URL}/products/${productId}/images/presign`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ fileName, contentType }),
  });
  return parseAdminJson<PresignedImageUpload>(
    res,
    "No se pudo iniciar la subida de la imagen",
  );
}

// El binario nunca pasa por nuestro backend — PUT directo a la URL firmada
// contra R2 (contracts/api.md §Imágenes de producto).
export async function uploadImageToR2(uploadUrl: string, file: File): Promise<void> {
  const res = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
  });
  if (!res.ok) {
    throw new Error(`No se pudo subir el archivo a R2 (${res.status})`);
  }
}

export async function confirmProductImage(
  accessToken: string,
  productId: string,
  url: string,
  position?: number,
): Promise<ConfirmedProductImage> {
  const res = await fetch(`${API_URL}/products/${productId}/images`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ url, position }),
  });
  return parseAdminJson<ConfirmedProductImage>(res, "No se pudo confirmar la imagen");
}

export async function deleteProductImage(
  accessToken: string,
  productId: string,
  imageId: string,
): Promise<void> {
  const res = await fetch(`${API_URL}/products/${productId}/images/${imageId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return parseAdminVoid(res, "No se pudo eliminar la imagen");
}

export async function reorderProductImages(
  accessToken: string,
  productId: string,
  items: ReorderImageResult[],
): Promise<ReorderImageResult[]> {
  const res = await fetch(`${API_URL}/products/${productId}/images/reorder`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(items),
  });
  return parseAdminJson<ReorderImageResult[]>(res, "No se pudo reordenar las imágenes");
}

// T066 — historial de pedidos propio (data-model.md §Order/§OrderItem;
// contracts/api.md §Pedidos: GET /orders filtra por rol, USER recibe solo
// los suyos). Tienda 100% delivery — no existe más la opción de retiro.
export type OrderStatus =
  | "PENDING_PAYMENT"
  | "PAID"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface OrderItemView {
  id: string;
  productVariantId: string;
  productName: string;
  quantity: number;
  unitPriceCents: number;
}

export interface OrderView {
  id: string;
  userId: string;
  customerName: string;
  customerPhone: string | null;
  assignedDeliveryUserId: string | null;
  assignedDeliveryUserName: string | null;
  assignedDeliveryUserPhone: string | null;
  status: OrderStatus;
  deliveryFormattedAddress: string | null;
  deliveryFeeCents: number;
  couponCode: string | null;
  discountCents: number;
  totalCents: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItemView[];
}

export async function getOrders(accessToken: string): Promise<OrderView[]> {
  const res = await fetch(`${API_URL}/orders`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!res.ok) {
    if (res.status === 401) {
      throw new Error("SESSION_EXPIRED");
    }
    const body = await res.json().catch(() => null);
    throw new Error(
      body?.message ?? `No se pudo cargar el historial de pedidos (${res.status})`,
    );
  }
  return res.json() as Promise<OrderView[]>;
}

// Detalle de un pedido (GET /orders/:id) — mismo OrderView que la lista,
// usado por la página dedicada app/(account)/orders/[id].
export async function getOrder(accessToken: string, id: string): Promise<OrderView> {
  const res = await fetch(`${API_URL}/orders/${id}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `No se pudo cargar el pedido (${res.status})`);
  }
  return res.json() as Promise<OrderView>;
}

// T078 — ADMIN asigna repartidor a un pedido delivery (FR-022).
export async function assignOrderDelivery(
  accessToken: string,
  orderId: string,
  assignedDeliveryUserId: string,
): Promise<OrderView> {
  const res = await fetch(`${API_URL}/orders/${orderId}/assign`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ assignedDeliveryUserId }),
  });
  return parseAdminJson<OrderView>(res, "No se pudo asignar el repartidor");
}

// T079 — ADMIN (cualquier transición válida) o DELIVERY (solo
// OUT_FOR_DELIVERY→DELIVERED en propios) actualiza el estado de un pedido.
export async function updateOrderStatus(
  accessToken: string,
  orderId: string,
  status: OrderStatus,
): Promise<OrderView> {
  const res = await fetch(`${API_URL}/orders/${orderId}/status`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ status }),
  });
  return parseAdminJson<OrderView>(res, "No se pudo actualizar el estado del pedido");
}

// Wishlist (favoritos) — CRUD simple sobre WishlistItem (backend
// src/wishlist), autenticado, cualquier rol. Identificado por
// productVariantId (no por el id propio del WishlistItem): la card de
// producto conoce la variante, no el id del registro de wishlist.
export interface WishlistItemView {
  id: string;
  productVariantId: string;
  productId: string;
  productName: string;
  productImageUrl: string | null;
  unitPriceCents: number;
  effectiveStock: number;
  createdAt: string;
}

export async function getWishlist(accessToken: string): Promise<WishlistItemView[]> {
  const res = await fetch(`${API_URL}/wishlist`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!res.ok) {
    if (res.status === 401) {
      throw new Error("SESSION_EXPIRED");
    }
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `No se pudo cargar tu lista de favoritos (${res.status})`);
  }
  return res.json() as Promise<WishlistItemView[]>;
}

export async function addToWishlist(
  accessToken: string,
  productVariantId: string,
): Promise<WishlistItemView> {
  const res = await fetch(`${API_URL}/wishlist`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ productVariantId }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `No se pudo agregar a favoritos (${res.status})`);
  }
  return res.json() as Promise<WishlistItemView>;
}

export async function removeFromWishlist(
  accessToken: string,
  productVariantId: string,
): Promise<void> {
  const res = await fetch(`${API_URL}/wishlist/${productVariantId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `No se pudo quitar de favoritos (${res.status})`);
  }
}

// T071 — GET /users?role= (ADMIN), usado para listar candidatos DELIVERY al
// asignar un pedido.
export interface PublicUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: string;
  createdAt: string;
  updatedAt: string;
}

export async function getUsers(
  accessToken: string,
  role?: string,
): Promise<PublicUser[]> {
  const qs = role ? `?role=${encodeURIComponent(role)}` : "";
  const res = await fetch(`${API_URL}/users${qs}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  return parseAdminJson<PublicUser[]>(res, "No se pudo cargar la lista de usuarios");
}

// Perfil propio del usuario autenticado (GET/PATCH /users/me, cualquier rol).
export interface UpdateProfileInput {
  name?: string;
  phone?: string;
}

export async function getMe(accessToken: string): Promise<PublicUser> {
  const res = await fetch(`${API_URL}/users/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!res.ok) {
    if (res.status === 401) {
      throw new Error("SESSION_EXPIRED");
    }
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `No se pudo cargar tu perfil (${res.status})`);
  }
  return res.json() as Promise<PublicUser>;
}

export async function updateMyProfile(
  accessToken: string,
  input: UpdateProfileInput,
): Promise<PublicUser> {
  const res = await fetch(`${API_URL}/users/me`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `No se pudo actualizar tu perfil (${res.status})`);
  }
  return res.json() as Promise<PublicUser>;
}

// T089 — CRUD de cupones (ADMIN, US6). `code` único case-insensitive;
// duplicado → 409 DUPLICATE_RESOURCE (mismo patrón que categorías/productos).
export type CouponDiscountType = "PERCENTAGE" | "FIXED_AMOUNT";

export interface Coupon {
  id: string;
  code: string;
  discountType: CouponDiscountType;
  discountValue: number;
  minOrderAmountCents: number | null;
  maxTotalUses: number | null;
  maxUsesPerUser: number | null;
  usedCount: number;
  validFrom: string;
  validUntil: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCouponInput {
  code: string;
  discountType: CouponDiscountType;
  discountValue: number;
  minOrderAmountCents?: number | null;
  maxTotalUses?: number | null;
  maxUsesPerUser?: number | null;
  validFrom: string;
  validUntil: string;
  active?: boolean;
}

export type UpdateCouponInput = Partial<CreateCouponInput>;

export async function getCoupons(accessToken: string): Promise<Coupon[]> {
  const res = await fetch(`${API_URL}/coupons`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  return parseAdminJson<Coupon[]>(res, "No se pudo cargar la lista de cupones");
}

export async function createCoupon(
  accessToken: string,
  input: CreateCouponInput,
): Promise<Coupon> {
  const res = await fetch(`${API_URL}/coupons`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });
  return parseAdminJson<Coupon>(res, "No se pudo crear el cupón");
}

export async function updateCoupon(
  accessToken: string,
  id: string,
  input: UpdateCouponInput,
): Promise<Coupon> {
  const res = await fetch(`${API_URL}/coupons/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });
  return parseAdminJson<Coupon>(res, "No se pudo actualizar el cupón");
}

// T098 — CRUD de promociones (ADMIN, US7). Sin DELETE por diseño (se
// desactiva con `active: false`, igual que Coupon).
export type PromotionDiscountType = "PERCENTAGE" | "FIXED_AMOUNT";
export type PromotionScopeType = "PRODUCT" | "BRAND" | "CATEGORY";

export interface Promotion {
  id: string;
  name: string;
  discountType: PromotionDiscountType;
  discountValue: number;
  scopeType: PromotionScopeType;
  productId: string | null;
  brand: string | null;
  categoryId: string | null;
  validFrom: string;
  validUntil: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePromotionInput {
  name: string;
  discountType: PromotionDiscountType;
  discountValue: number;
  scopeType: PromotionScopeType;
  productId?: string;
  brand?: string;
  categoryId?: string;
  validFrom: string;
  validUntil: string;
  active?: boolean;
}

export type UpdatePromotionInput = Partial<CreatePromotionInput>;

export async function getPromotions(accessToken: string): Promise<Promotion[]> {
  const res = await fetch(`${API_URL}/promotions`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  return parseAdminJson<Promotion[]>(res, "No se pudo cargar la lista de promociones");
}

export async function createPromotion(
  accessToken: string,
  input: CreatePromotionInput,
): Promise<Promotion> {
  const res = await fetch(`${API_URL}/promotions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });
  return parseAdminJson<Promotion>(res, "No se pudo crear la promoción");
}

export async function updatePromotion(
  accessToken: string,
  id: string,
  input: UpdatePromotionInput,
): Promise<Promotion> {
  const res = await fetch(`${API_URL}/promotions/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });
  return parseAdminJson<Promotion>(res, "No se pudo actualizar la promoción");
}

// T076 — audit log de acciones con privilegio elevado (solo ADMIN, FR-036).
// Shape verificado contra backend/src/audit/audit.controller.ts +
// audit.service.ts + entities/audit-log.entity.ts (no data-model.md, que usa
// nombres ligeramente distintos como "action" en vez de "operation"): la
// respuesta real es `{ items, total }`, paginado de a 20 (limit fijo en el
// service), y cada item trae `operation` (CREATE/UPDATE/DELETE) + `metadata`
// (diff `{ campo: { from, to } }` o null), no "action"/"diff".
export type AuditEntityType =
  | "Order"
  | "Product"
  | "ProductVariant"
  | "Category"
  | "Coupon"
  | "Promotion";

export type AuditOperation = "CREATE" | "UPDATE" | "DELETE";

// Un cambio de campo ya resuelto por el backend (AuditService.findAll):
// `label` es la etiqueta en español del campo (ej. "Stock" para
// stockQuantity), `from`/`to` son los valores crudos tal cual quedaron en la
// fila — formatearlos (fechas, centavos, booleanos) queda del lado visual.
export interface AuditChange {
  field: string;
  label: string;
  from: unknown;
  to: unknown;
}

export interface AuditLogEntry {
  id: string;
  actorUserId: string;
  // Quién hizo la acción — null solo si el usuario autor fue borrado
  // (debería ser raro: actorUserId es RESTRICT en la FK).
  actor: { id: string; name: string; email: string } | null;
  entityType: AuditEntityType;
  entityId: string;
  // Nombre/código/referencia legible de la entidad (ej. "iPhone 15 (Color:
  // Azul)", "Cupón VERANO10", "Pedido #1e2d2e4c") — ya resuelto por el
  // backend contra la tabla correspondiente; no requiere otro fetch.
  entityLabel: string;
  operation: AuditOperation;
  // Diff crudo campo→{from,to}, se mantiene por compatibilidad — preferir
  // `changes` (misma info, ya con `label` en español).
  metadata: Record<string, { from: unknown; to: unknown }> | null;
  changes: AuditChange[] | null;
  createdAt: string;
}

export interface PaginatedAuditLog {
  items: AuditLogEntry[];
  total: number;
}

export interface FindAuditLogParams {
  entityType?: string;
  entityId?: string;
  actorUserId?: string;
  page?: number;
}

export async function getAuditLog(
  accessToken: string,
  params: FindAuditLogParams = {},
): Promise<PaginatedAuditLog> {
  const search = new URLSearchParams();
  if (params.entityType) search.set("entityType", params.entityType);
  if (params.entityId) search.set("entityId", params.entityId);
  if (params.actorUserId) search.set("actorUserId", params.actorUserId);
  if (params.page) search.set("page", String(params.page));
  const qs = search.toString();

  const res = await fetch(`${API_URL}/audit-log${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `No se pudo cargar el audit log (${res.status})`);
  }
  return res.json() as Promise<PaginatedAuditLog>;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  phone: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

// T065 — el registro NO pasa por NextAuth (no hay provider para esto), es un
// POST directo al backend. El login automático post-registro sí usa
// signIn('credentials', ...) desde la página, no este cliente.
export async function register(input: RegisterInput): Promise<AuthTokens> {
  const res = await fetch(`${API_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `No se pudo completar el registro (${res.status}).`);
  }
  return res.json() as Promise<AuthTokens>;
}

// Siempre 200, exista o no el email (AuthService.forgotPassword, enumeration-safe
// por diseño) — nunca tratar un 200 acá como confirmación de que el correo existe.
export async function forgotPassword(email: string): Promise<void> {
  const res = await fetch(`${API_URL}/auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `No se pudo procesar la solicitud (${res.status}).`);
  }
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const res = await fetch(`${API_URL}/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, newPassword }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(
      body?.message ?? `El enlace es inválido o expiró (${res.status}).`,
    );
  }
}
