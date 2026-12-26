import 'dotenv/config';
import { DataSource, QueryRunner } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { dataSourceOptions } from './data-source';

/**
 * Seed de desarrollo: BORRA todo el contenido de las tablas de negocio y
 * vuelve a poblarlas con datos realistas que cubren los 4 roles (ADMIN,
 * INVENTORY_MANAGER, DELIVERY, USER), los 6 estados de Order (delivery-only),
 * cupones/promociones vigentes y vencidos, y variantes con stock normal/bajo/
 * agotado. Pensado para correr contra DATABASE_URL de desarrollo — nunca
 * contra una base con datos reales.
 *
 * Uso: npm run seed
 */

const BCRYPT_ROUNDS = 10;
const SEED_PASSWORD = 'Password123';

const nowMs = Date.now();
const daysAgo = (n: number) => new Date(nowMs - n * 86_400_000);
const daysFromNow = (n: number) => new Date(nowMs + n * 86_400_000);

async function wipe(qr: QueryRunner): Promise<void> {
  await qr.query(`
    TRUNCATE TABLE
      "user", "category", "product", "product_variant", "product_image",
      "cart", "cart_item", "stock_hold", "order", "order_item", "payment",
      "coupon", "coupon_redemption", "promotion",
      "audit_log", "password_reset_token", "refresh_token"
    RESTART IDENTITY CASCADE;
  `);
}

type VariantSpec = {
  id: string;
  attributes: Record<string, string>;
  priceCents: number;
  stockQuantity: number;
};

type ProductSpec = {
  id: string;
  name: string;
  description: string;
  brand: string;
  categoryId: string;
  images: string[];
  variants: VariantSpec[];
};

async function seed(qr: QueryRunner): Promise<void> {
  const passwordHash = await bcrypt.hash(SEED_PASSWORD, BCRYPT_ROUNDS);

  // ---------------------------------------------------------------------
  // Usuarios — uno por rol, más clientes variados para probar historial.
  // ---------------------------------------------------------------------
  const users = {
    admin: {
      id: randomUUID(),
      email: 'admin@techstore.com',
      name: 'Admin Principal',
      phone: '+51987654321',
      role: 'ADMIN',
    },
    inventory: {
      id: randomUUID(),
      email: 'inventario@techstore.com',
      name: 'Gestora de Inventario',
      phone: '+51987654322',
      role: 'INVENTORY_MANAGER',
    },
    delivery1: {
      id: randomUUID(),
      email: 'repartidor1@techstore.com',
      name: 'Carlos Mendoza',
      phone: '+51987654323',
      role: 'DELIVERY',
    },
    delivery2: {
      id: randomUUID(),
      email: 'repartidor2@techstore.com',
      name: 'Lucía Fernández',
      phone: '+51987654324',
      role: 'DELIVERY',
    },
    cliente1: {
      id: randomUUID(),
      email: 'juan.perez@gmail.com',
      name: 'Juan Pérez',
      phone: '+51912345678',
      role: 'USER',
    },
    cliente2: {
      id: randomUUID(),
      email: 'maria.garcia@gmail.com',
      name: 'María García',
      phone: '+51912345679',
      role: 'USER',
    },
    cliente3: {
      id: randomUUID(),
      email: 'pedro.rodriguez@gmail.com',
      name: 'Pedro Rodríguez',
      phone: '+51912345680',
      role: 'USER',
    },
  } as const;

  for (const u of Object.values(users)) {
    await qr.query(
      `INSERT INTO "user" (id, email, password_hash, name, phone, role) VALUES ($1,$2,$3,$4,$5,$6)`,
      [u.id, u.email, passwordHash, u.name, u.phone, u.role],
    );
  }

  // ---------------------------------------------------------------------
  // Categorías
  // ---------------------------------------------------------------------
  const categories = {
    laptops: { id: randomUUID(), name: 'Laptops', slug: 'laptops' },
    smartphones: { id: randomUUID(), name: 'Smartphones', slug: 'smartphones' },
    perifericos: { id: randomUUID(), name: 'Periféricos', slug: 'perifericos' },
    monitores: { id: randomUUID(), name: 'Monitores', slug: 'monitores' },
    audio: { id: randomUUID(), name: 'Audio', slug: 'audio' },
    componentes: { id: randomUUID(), name: 'Componentes', slug: 'componentes' },
    gaming: { id: randomUUID(), name: 'Gaming', slug: 'gaming' },
    almacenamiento: {
      id: randomUUID(),
      name: 'Almacenamiento',
      slug: 'almacenamiento',
    },
  } as const;

  for (const c of Object.values(categories)) {
    await qr.query(`INSERT INTO category (id, name, slug) VALUES ($1,$2,$3)`, [
      c.id,
      c.name,
      c.slug,
    ]);
  }

  // ---------------------------------------------------------------------
  // Productos + variantes + imágenes.
  // Variantes que luego se referencian en pedidos/carritos tienen su id
  // guardado en una constante; el resto usa randomUUID() inline.
  // stockQuantity acá YA es el stock final deseado para mostrar en catálogo
  // (normal / bajo / agotado) — se ajusta más abajo sumando lo que los
  // pedidos seed van a consumir vía el trigger settle_inventory_on_order_item,
  // de forma que el stock final visible coincida con lo planeado.
  // ---------------------------------------------------------------------
  const variantIphone15Negro128 = randomUUID();
  const variantMouseLogitechGrafito = randomUUID();
  const variantMonitorLG27QHD = randomUUID();
  const variantUsbSandisk128 = randomUUID();
  const variantTecladoRazerVerde = randomUUID();
  const variantParlanteJblAzul = randomUUID();
  const variantSillaGamerRazer = randomUUID();
  const variantSsdCorsair1TB = randomUUID();
  const variantControlPs5Blanco = randomUUID();
  const variantAudifonosSonyNegro = randomUUID();
  const variantMemoriaRamKingston32 = randomUUID();
  const variantDiscoSeagate2TB = randomUUID();
  const variantLenovoE14Base = randomUUID();

  // Consumo que los pedidos seed van a restar vía trigger, variante → unidades.
  const consumedByOrders = new Map<string, number>([
    [variantIphone15Negro128, 1],
    [variantMouseLogitechGrafito, 1],
    [variantMonitorLG27QHD, 1],
    [variantUsbSandisk128, 2],
    [variantTecladoRazerVerde, 1],
    [variantParlanteJblAzul, 1],
    [variantSillaGamerRazer, 1],
    [variantSsdCorsair1TB, 1],
    [variantControlPs5Blanco, 1],
    [variantAudifonosSonyNegro, 1],
    [variantMemoriaRamKingston32, 1],
    [variantDiscoSeagate2TB, 1],
    [variantLenovoE14Base, 1],
  ]);

  const iphoneProductId = randomUUID();
  const razerKeyboardProductId = randomUUID();
  const razerChairProductId = randomUUID();

  const products: ProductSpec[] = [
    {
      id: randomUUID(),
      name: 'Laptop Dell XPS 13',
      description:
        'Ultrabook premium de 13 pulgadas, pantalla InfinityEdge y chasis de aluminio.',
      brand: 'Dell',
      categoryId: categories.laptops.id,
      images: [
        'https://picsum.photos/seed/dell-xps-13-a/800/600',
        'https://picsum.photos/seed/dell-xps-13-b/800/600',
      ],
      variants: [
        {
          id: randomUUID(),
          attributes: {
            color: 'Plata',
            ram: '16GB',
            almacenamiento: '512GB SSD',
          },
          priceCents: 459900,
          stockQuantity: 8,
        },
        {
          id: randomUUID(),
          attributes: {
            color: 'Negro',
            ram: '32GB',
            almacenamiento: '1TB SSD',
          },
          priceCents: 589900,
          stockQuantity: 3,
        },
      ],
    },
    {
      id: randomUUID(),
      name: 'Laptop Lenovo ThinkPad E14',
      description:
        'Laptop corporativa robusta, ideal para oficina y trabajo remoto.',
      brand: 'Lenovo',
      categoryId: categories.laptops.id,
      images: [
        'https://picsum.photos/seed/lenovo-e14-a/800/600',
        'https://picsum.photos/seed/lenovo-e14-b/800/600',
      ],
      variants: [
        {
          id: variantLenovoE14Base,
          attributes: {
            color: 'Negro',
            ram: '8GB',
            almacenamiento: '256GB SSD',
          },
          priceCents: 219900,
          stockQuantity: 15,
        },
        {
          id: randomUUID(),
          attributes: {
            color: 'Negro',
            ram: '16GB',
            almacenamiento: '512GB SSD',
          },
          priceCents: 279900,
          stockQuantity: 0, // agotado — a propósito, para probar el estado "sin stock"
        },
      ],
    },
    {
      id: randomUUID(),
      name: 'MacBook Air M2',
      description: 'Chip M2, diseño ultradelgado y hasta 18 horas de batería.',
      brand: 'Apple',
      categoryId: categories.laptops.id,
      images: [
        'https://picsum.photos/seed/macbook-air-m2-a/800/600',
        'https://picsum.photos/seed/macbook-air-m2-b/800/600',
      ],
      variants: [
        {
          id: randomUUID(),
          attributes: {
            color: 'Gris espacial',
            ram: '8GB',
            almacenamiento: '256GB SSD',
          },
          priceCents: 549900,
          stockQuantity: 5,
        },
        {
          id: randomUUID(),
          attributes: {
            color: 'Medianoche',
            ram: '16GB',
            almacenamiento: '512GB SSD',
          },
          priceCents: 729900,
          stockQuantity: 2, // stock bajo — a propósito
        },
      ],
    },
    {
      id: iphoneProductId,
      name: 'iPhone 15',
      description:
        'Pantalla Super Retina XDR, chip A16 Bionic y cámara dual de 48MP.',
      brand: 'Apple',
      categoryId: categories.smartphones.id,
      images: [
        'https://picsum.photos/seed/iphone-15-a/800/600',
        'https://picsum.photos/seed/iphone-15-b/800/600',
      ],
      variants: [
        {
          id: variantIphone15Negro128,
          attributes: { color: 'Negro', almacenamiento: '128GB' },
          priceCents: 399900,
          stockQuantity: 20,
        },
        {
          id: randomUUID(),
          attributes: { color: 'Azul', almacenamiento: '256GB' },
          priceCents: 449900,
          stockQuantity: 10,
        },
      ],
    },
    {
      id: randomUUID(),
      name: 'Samsung Galaxy S24',
      description: 'Pantalla Dynamic AMOLED 2X, Galaxy AI y cámara de 50MP.',
      brand: 'Samsung',
      categoryId: categories.smartphones.id,
      images: [
        'https://picsum.photos/seed/galaxy-s24-a/800/600',
        'https://picsum.photos/seed/galaxy-s24-b/800/600',
      ],
      variants: [
        {
          id: randomUUID(),
          attributes: { color: 'Violeta', almacenamiento: '128GB' },
          priceCents: 349900,
          stockQuantity: 12,
        },
        {
          id: randomUUID(),
          attributes: { color: 'Negro', almacenamiento: '256GB' },
          priceCents: 399900,
          stockQuantity: 6,
        },
      ],
    },
    {
      id: randomUUID(),
      name: 'Xiaomi Redmi Note 13',
      description:
        'Gama media con excelente relación precio-calidad, pantalla AMOLED 120Hz.',
      brand: 'Xiaomi',
      categoryId: categories.smartphones.id,
      images: [
        'https://picsum.photos/seed/redmi-note-13-a/800/600',
        'https://picsum.photos/seed/redmi-note-13-b/800/600',
      ],
      variants: [
        {
          id: randomUUID(),
          attributes: { color: 'Verde', almacenamiento: '128GB' },
          priceCents: 99900,
          stockQuantity: 40,
        },
        {
          id: randomUUID(),
          attributes: { color: 'Negro', almacenamiento: '256GB' },
          priceCents: 119900,
          stockQuantity: 25,
        },
      ],
    },
    {
      id: randomUUID(),
      name: 'Mouse Logitech MX Master 3S',
      description:
        'Mouse ergonómico inalámbrico con sensor de 8000 DPI y clic silencioso.',
      brand: 'Logitech',
      categoryId: categories.perifericos.id,
      images: [
        'https://picsum.photos/seed/mx-master-3s-a/800/600',
        'https://picsum.photos/seed/mx-master-3s-b/800/600',
      ],
      variants: [
        {
          id: variantMouseLogitechGrafito,
          attributes: { color: 'Grafito' },
          priceCents: 35900,
          stockQuantity: 50,
        },
        {
          id: randomUUID(),
          attributes: { color: 'Blanco' },
          priceCents: 35900,
          stockQuantity: 18,
        },
      ],
    },
    {
      id: razerKeyboardProductId,
      name: 'Teclado Mecánico Razer BlackWidow V4',
      description:
        'Teclado mecánico retroiluminado con switches intercambiables en caliente.',
      brand: 'Razer',
      categoryId: categories.perifericos.id,
      images: [
        'https://picsum.photos/seed/blackwidow-v4-a/800/600',
        'https://picsum.photos/seed/blackwidow-v4-b/800/600',
      ],
      variants: [
        {
          id: variantTecladoRazerVerde,
          attributes: { switch: 'Verde (clicky)' },
          priceCents: 59900,
          stockQuantity: 14,
        },
        {
          id: randomUUID(),
          attributes: { switch: 'Amarillo (lineal)' },
          priceCents: 64900,
          stockQuantity: 9,
        },
      ],
    },
    {
      id: randomUUID(),
      name: 'Monitor LG UltraGear 27" 144Hz',
      description: 'Panel IPS QHD, 144Hz y compatibilidad NVIDIA G-SYNC.',
      brand: 'LG',
      categoryId: categories.monitores.id,
      images: [
        'https://picsum.photos/seed/lg-ultragear-a/800/600',
        'https://picsum.photos/seed/lg-ultragear-b/800/600',
      ],
      variants: [
        {
          id: variantMonitorLG27QHD,
          attributes: { tamaño: '27"', resolucion: 'QHD', hz: '144Hz' },
          priceCents: 129900,
          stockQuantity: 10,
        },
        {
          id: randomUUID(),
          attributes: { tamaño: '34"', resolucion: 'UWQHD curvo', hz: '144Hz' },
          priceCents: 219900,
          stockQuantity: 4,
        },
      ],
    },
    {
      id: randomUUID(),
      name: 'Monitor Samsung Odyssey G5',
      description: 'Monitor gamer curvo de 27 pulgadas con 165Hz de refresco.',
      brand: 'Samsung',
      categoryId: categories.monitores.id,
      images: ['https://picsum.photos/seed/odyssey-g5-a/800/600'],
      variants: [
        {
          id: randomUUID(),
          attributes: { tamaño: '27"', resolucion: 'QHD curvo', hz: '165Hz' },
          priceCents: 109900,
          stockQuantity: 7,
        },
      ],
    },
    {
      id: randomUUID(),
      name: 'Audífonos Sony WH-1000XM5',
      description:
        'Cancelación de ruido líder en la industria y hasta 30 horas de batería.',
      brand: 'Sony',
      categoryId: categories.audio.id,
      images: [
        'https://picsum.photos/seed/sony-xm5-a/800/600',
        'https://picsum.photos/seed/sony-xm5-b/800/600',
      ],
      variants: [
        {
          id: variantAudifonosSonyNegro,
          attributes: { color: 'Negro' },
          priceCents: 149900,
          stockQuantity: 11,
        },
        {
          id: randomUUID(),
          attributes: { color: 'Plata' },
          priceCents: 149900,
          stockQuantity: 0, // agotado — a propósito
        },
      ],
    },
    {
      id: randomUUID(),
      name: 'Parlante JBL Flip 6',
      description:
        'Parlante portátil resistente al agua (IP67) con sonido potente.',
      brand: 'JBL',
      categoryId: categories.audio.id,
      images: ['https://picsum.photos/seed/jbl-flip-6-a/800/600'],
      variants: [
        {
          id: variantParlanteJblAzul,
          attributes: { color: 'Azul' },
          priceCents: 49900,
          stockQuantity: 22,
        },
        {
          id: randomUUID(),
          attributes: { color: 'Negro' },
          priceCents: 49900,
          stockQuantity: 30,
        },
      ],
    },
    {
      id: randomUUID(),
      name: 'Memoria RAM Kingston Fury 32GB DDR5',
      description:
        'Kit de 2x16GB DDR5, disipador bajo perfil, alto rendimiento gaming.',
      brand: 'Kingston',
      categoryId: categories.componentes.id,
      images: ['https://picsum.photos/seed/kingston-fury-a/800/600'],
      variants: [
        {
          id: variantMemoriaRamKingston32,
          attributes: { capacidad: '32GB (2x16GB)', tipo: 'DDR5' },
          priceCents: 54900,
          stockQuantity: 16,
        },
      ],
    },
    {
      id: randomUUID(),
      name: 'SSD Corsair MP600 1TB NVMe',
      description:
        'SSD NVMe PCIe Gen4 de alta velocidad para gaming y edición de video.',
      brand: 'Corsair',
      categoryId: categories.componentes.id,
      images: ['https://picsum.photos/seed/corsair-mp600-a/800/600'],
      variants: [
        {
          id: variantSsdCorsair1TB,
          attributes: { capacidad: '1TB' },
          priceCents: 39900,
          stockQuantity: 25,
        },
        {
          id: randomUUID(),
          attributes: { capacidad: '2TB' },
          priceCents: 69900,
          stockQuantity: 8,
        },
      ],
    },
    {
      id: razerChairProductId,
      name: 'Silla Gamer Razer Iskur',
      description:
        'Soporte lumbar integrado, reclinación de 152° y tapizado premium.',
      brand: 'Razer',
      categoryId: categories.gaming.id,
      images: [
        'https://picsum.photos/seed/razer-iskur-a/800/600',
        'https://picsum.photos/seed/razer-iskur-b/800/600',
      ],
      variants: [
        {
          id: variantSillaGamerRazer,
          attributes: { color: 'Negro/Verde' },
          priceCents: 189900,
          stockQuantity: 5,
        },
      ],
    },
    {
      id: randomUUID(),
      name: 'Control PlayStation 5 DualSense',
      description: 'Retroalimentación háptica y gatillos adaptativos.',
      brand: 'Sony',
      categoryId: categories.gaming.id,
      images: ['https://picsum.photos/seed/dualsense-a/800/600'],
      variants: [
        {
          id: variantControlPs5Blanco,
          attributes: { color: 'Blanco' },
          priceCents: 24900,
          stockQuantity: 35,
        },
        {
          id: randomUUID(),
          attributes: { color: 'Negro Medianoche' },
          priceCents: 26900,
          stockQuantity: 20,
        },
      ],
    },
    {
      id: randomUUID(),
      name: 'Disco Duro Externo Seagate 2TB',
      description: 'Disco portátil USB 3.0, compatible con PC, Mac y consolas.',
      brand: 'Seagate',
      categoryId: categories.almacenamiento.id,
      images: ['https://picsum.photos/seed/seagate-2tb-a/800/600'],
      variants: [
        {
          id: variantDiscoSeagate2TB,
          attributes: { capacidad: '2TB', interfaz: 'USB 3.0' },
          priceCents: 29900,
          stockQuantity: 28,
        },
      ],
    },
    {
      id: randomUUID(),
      name: 'USB SanDisk Ultra',
      description:
        'Memoria USB 3.2 compacta de alta velocidad de transferencia.',
      brand: 'SanDisk',
      categoryId: categories.almacenamiento.id,
      images: ['https://picsum.photos/seed/sandisk-ultra-a/800/600'],
      variants: [
        {
          id: variantUsbSandisk128,
          attributes: { capacidad: '128GB' },
          priceCents: 6900,
          stockQuantity: 60,
        },
        {
          id: randomUUID(),
          attributes: { capacidad: '256GB' },
          priceCents: 11900,
          stockQuantity: 45,
        },
      ],
    },
  ];

  // ---------------------------------------------------------------------
  // Relleno de catálogo: bastantes productos extra por categoría, 4-6 fotos
  // placeholder (picsum.photos, seed determinístico por slug) cada uno, para
  // que el catálogo no se vea vacío. No los referencian pedidos/cupones —
  // solo catálogo + variantes con precio/stock variado.
  // ---------------------------------------------------------------------
  const bulkCatalog: Record<
    keyof typeof categories,
    Array<{ brand: string; model: string; attrKey: string; attrValues: string[] }>
  > = {
    laptops: [
      { brand: 'HP', model: 'Pavilion 15', attrKey: 'ram', attrValues: ['8GB', '16GB'] },
      { brand: 'Asus', model: 'Vivobook 14', attrKey: 'ram', attrValues: ['8GB', '16GB'] },
      { brand: 'Acer', model: 'Aspire 5', attrKey: 'ram', attrValues: ['8GB', '16GB'] },
      { brand: 'MSI', model: 'Katana 15', attrKey: 'ram', attrValues: ['16GB', '32GB'] },
      { brand: 'Microsoft', model: 'Surface Laptop 6', attrKey: 'ram', attrValues: ['8GB', '16GB'] },
      { brand: 'Dell', model: 'Inspiron 15', attrKey: 'ram', attrValues: ['8GB', '16GB'] },
      { brand: 'Samsung', model: 'Galaxy Book4', attrKey: 'ram', attrValues: ['8GB', '16GB'] },
      { brand: 'Razer', model: 'Blade 14', attrKey: 'ram', attrValues: ['16GB', '32GB'] },
      { brand: 'Lenovo', model: 'Legion 5', attrKey: 'ram', attrValues: ['16GB', '32GB'] },
      { brand: 'Apple', model: 'MacBook Pro 14 M3', attrKey: 'ram', attrValues: ['16GB', '32GB'] },
    ],
    smartphones: [
      { brand: 'Motorola', model: 'Edge 50', attrKey: 'almacenamiento', attrValues: ['128GB', '256GB'] },
      { brand: 'OnePlus', model: '12R', attrKey: 'almacenamiento', attrValues: ['128GB', '256GB'] },
      { brand: 'Google', model: 'Pixel 8', attrKey: 'almacenamiento', attrValues: ['128GB', '256GB'] },
      { brand: 'Huawei', model: 'Nova 12', attrKey: 'almacenamiento', attrValues: ['128GB', '256GB'] },
      { brand: 'Oppo', model: 'Reno 11', attrKey: 'almacenamiento', attrValues: ['128GB', '256GB'] },
      { brand: 'Apple', model: 'iPhone 14', attrKey: 'almacenamiento', attrValues: ['128GB', '256GB'] },
      { brand: 'Samsung', model: 'Galaxy A55', attrKey: 'almacenamiento', attrValues: ['128GB', '256GB'] },
      { brand: 'Xiaomi', model: 'Poco X6', attrKey: 'almacenamiento', attrValues: ['128GB', '256GB'] },
      { brand: 'Realme', model: '12 Pro', attrKey: 'almacenamiento', attrValues: ['128GB', '256GB'] },
      { brand: 'Nothing', model: 'Phone 2a', attrKey: 'almacenamiento', attrValues: ['128GB', '256GB'] },
    ],
    perifericos: [
      { brand: 'Logitech', model: 'MX Keys', attrKey: 'tipo', attrValues: ['Teclado'] },
      { brand: 'HyperX', model: 'Alloy Origins', attrKey: 'tipo', attrValues: ['Teclado'] },
      { brand: 'Corsair', model: 'K70 RGB', attrKey: 'tipo', attrValues: ['Teclado'] },
      { brand: 'Razer', model: 'DeathAdder V3', attrKey: 'tipo', attrValues: ['Mouse'] },
      { brand: 'SteelSeries', model: 'Rival 5', attrKey: 'tipo', attrValues: ['Mouse'] },
      { brand: 'Logitech', model: 'G Pro X Superlight', attrKey: 'tipo', attrValues: ['Mouse'] },
      { brand: 'Epomaker', model: 'TH80', attrKey: 'tipo', attrValues: ['Teclado'] },
      { brand: 'Anker', model: 'PowerExpand', attrKey: 'tipo', attrValues: ['Hub USB-C'] },
      { brand: 'Elgato', model: 'Stream Deck', attrKey: 'tipo', attrValues: ['Controlador'] },
      { brand: 'Logitech', model: 'C920', attrKey: 'tipo', attrValues: ['Webcam'] },
    ],
    monitores: [
      { brand: 'Dell', model: 'UltraSharp U2723QE', attrKey: 'resolucion', attrValues: ['4K'] },
      { brand: 'ASUS', model: 'TUF Gaming VG27AQ', attrKey: 'resolucion', attrValues: ['QHD'] },
      { brand: 'BenQ', model: 'PD2705U', attrKey: 'resolucion', attrValues: ['4K'] },
      { brand: 'AOC', model: 'C24G2', attrKey: 'resolucion', attrValues: ['FHD'] },
      { brand: 'ViewSonic', model: 'VX2480', attrKey: 'resolucion', attrValues: ['FHD'] },
      { brand: 'MSI', model: 'Optix G271', attrKey: 'resolucion', attrValues: ['FHD'] },
      { brand: 'Gigabyte', model: 'M27Q', attrKey: 'resolucion', attrValues: ['QHD'] },
      { brand: 'LG', model: '34WN80C', attrKey: 'resolucion', attrValues: ['UWQHD'] },
      { brand: 'Samsung', model: 'Smart Monitor M7', attrKey: 'resolucion', attrValues: ['4K'] },
      { brand: 'Philips', model: 'Momentum 328', attrKey: 'resolucion', attrValues: ['4K'] },
    ],
    audio: [
      { brand: 'Bose', model: 'QuietComfort Ultra', attrKey: 'color', attrValues: ['Negro', 'Blanco'] },
      { brand: 'Apple', model: 'AirPods Pro 2', attrKey: 'color', attrValues: ['Blanco'] },
      { brand: 'Sennheiser', model: 'Momentum 4', attrKey: 'color', attrValues: ['Negro'] },
      { brand: 'JBL', model: 'Tune 760NC', attrKey: 'color', attrValues: ['Negro', 'Azul'] },
      { brand: 'Anker Soundcore', model: 'Life Q35', attrKey: 'color', attrValues: ['Negro'] },
      { brand: 'Marshall', model: 'Major V', attrKey: 'color', attrValues: ['Negro'] },
      { brand: 'Logitech', model: 'Zone Vibe 100', attrKey: 'color', attrValues: ['Grafito'] },
      { brand: 'Sony', model: 'SRS-XB13', attrKey: 'color', attrValues: ['Negro', 'Rojo'] },
      { brand: 'Ultimate Ears', model: 'Boom 3', attrKey: 'color', attrValues: ['Negro'] },
      { brand: 'Bang & Olufsen', model: 'Beoplay EX', attrKey: 'color', attrValues: ['Negro'] },
    ],
    componentes: [
      { brand: 'NVIDIA', model: 'RTX 4070 Super', attrKey: 'tipo', attrValues: ['GPU'] },
      { brand: 'AMD', model: 'Ryzen 7 7800X3D', attrKey: 'tipo', attrValues: ['CPU'] },
      { brand: 'Intel', model: 'Core i7-14700K', attrKey: 'tipo', attrValues: ['CPU'] },
      { brand: 'ASUS', model: 'ROG Strix B650', attrKey: 'tipo', attrValues: ['Motherboard'] },
      { brand: 'Corsair', model: 'RM850x', attrKey: 'tipo', attrValues: ['Fuente de poder'] },
      { brand: 'NZXT', model: 'Kraken 280', attrKey: 'tipo', attrValues: ['Refrigeración líquida'] },
      { brand: 'G.Skill', model: 'Trident Z5', attrKey: 'tipo', attrValues: ['RAM'] },
      { brand: 'Western Digital', model: 'Black SN850X', attrKey: 'tipo', attrValues: ['SSD NVMe'] },
      { brand: 'Gigabyte', model: 'AORUS Elite', attrKey: 'tipo', attrValues: ['Motherboard'] },
      { brand: 'be quiet!', model: 'Dark Base 701', attrKey: 'tipo', attrValues: ['Gabinete'] },
    ],
    gaming: [
      { brand: 'Secretlab', model: 'Titan Evo', attrKey: 'color', attrValues: ['Negro', 'Gris'] },
      { brand: 'Logitech', model: 'G29', attrKey: 'color', attrValues: ['Negro'] },
      { brand: 'Microsoft', model: 'Xbox Wireless Controller', attrKey: 'color', attrValues: ['Negro', 'Blanco'] },
      { brand: 'Nintendo', model: 'Switch Pro Controller', attrKey: 'color', attrValues: ['Negro'] },
      { brand: 'HyperX', model: 'ChargePlay Duo', attrKey: 'color', attrValues: ['Negro'] },
      { brand: 'Razer', model: 'Kishi V2', attrKey: 'color', attrValues: ['Negro'] },
      { brand: 'Corsair', model: 'Scimitar RGB', attrKey: 'color', attrValues: ['Negro'] },
      { brand: 'Elgato', model: 'Facecam', attrKey: 'color', attrValues: ['Negro'] },
      { brand: '8BitDo', model: 'Ultimate Controller', attrKey: 'color', attrValues: ['Negro'] },
      { brand: 'Thrustmaster', model: 'T248', attrKey: 'color', attrValues: ['Negro'] },
    ],
    almacenamiento: [
      { brand: 'Kingston', model: 'NV2', attrKey: 'capacidad', attrValues: ['500GB', '1TB'] },
      { brand: 'Crucial', model: 'MX500', attrKey: 'capacidad', attrValues: ['500GB', '1TB'] },
      { brand: 'Western Digital', model: 'My Passport', attrKey: 'capacidad', attrValues: ['1TB', '2TB'] },
      { brand: 'Samsung', model: 'T7 Shield', attrKey: 'capacidad', attrValues: ['1TB', '2TB'] },
      { brand: 'Seagate', model: 'Barracuda', attrKey: 'capacidad', attrValues: ['1TB', '2TB'] },
      { brand: 'SanDisk', model: 'Extreme Pro', attrKey: 'capacidad', attrValues: ['1TB'] },
      { brand: 'PNY', model: 'CS3030', attrKey: 'capacidad', attrValues: ['500GB', '1TB'] },
      { brand: 'Toshiba', model: 'Canvio Basics', attrKey: 'capacidad', attrValues: ['1TB', '2TB'] },
      { brand: 'Lexar', model: 'NM790', attrKey: 'capacidad', attrValues: ['1TB', '2TB'] },
      { brand: 'ADATA', model: 'Legend 850', attrKey: 'capacidad', attrValues: ['1TB', '2TB'] },
    ],
  };

  const slugify = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

  const randomInt = (min: number, max: number) =>
    Math.floor(Math.random() * (max - min + 1)) + min;

  const bulkProducts: ProductSpec[] = [];
  for (const [categoryKey, entries] of Object.entries(bulkCatalog) as Array<
    [keyof typeof categories, (typeof bulkCatalog)[keyof typeof bulkCatalog]]
  >) {
    const category = categories[categoryKey];
    entries.forEach((entry, idx) => {
      const name = `${entry.brand} ${entry.model}`;
      const slug = `${slugify(name)}-${categoryKey}-${idx}`;
      const imageCount = randomInt(4, 6); // énfasis en varias fotos por producto
      const images = Array.from(
        { length: imageCount },
        (_, i) => `https://picsum.photos/seed/${slug}-${i}/800/600`,
      );
      const basePriceCents = randomInt(8000, 350000);

      bulkProducts.push({
        id: randomUUID(),
        name,
        description: `${name} — producto de catálogo (${category.name}).`,
        brand: entry.brand,
        categoryId: category.id,
        images,
        variants: entry.attrValues.map((val) => ({
          id: randomUUID(),
          attributes: { [entry.attrKey]: val },
          priceCents: basePriceCents + randomInt(-2000, 5000),
          stockQuantity: randomInt(0, 60),
        })),
      });
    });
  }

  const allProducts = [...products, ...bulkProducts];

  for (const p of allProducts) {
    await qr.query(
      `INSERT INTO product (id, name, description, brand, category_id) VALUES ($1,$2,$3,$4,$5)`,
      [p.id, p.name, p.description, p.brand, p.categoryId],
    );

    for (const [position, url] of p.images.entries()) {
      await qr.query(
        `INSERT INTO product_image (id, product_id, url, position) VALUES ($1,$2,$3,$4)`,
        [randomUUID(), p.id, url, position],
      );
    }

    for (const variant of p.variants) {
      const consumed = consumedByOrders.get(variant.id) ?? 0;
      const initialStock = variant.stockQuantity + consumed;
      await qr.query(
        `INSERT INTO product_variant (id, product_id, attributes, price_cents, stock_quantity) VALUES ($1,$2,$3::jsonb,$4,$5)`,
        [
          variant.id,
          p.id,
          JSON.stringify(variant.attributes),
          variant.priceCents,
          initialStock,
        ],
      );
    }
  }

  // ---------------------------------------------------------------------
  // Cupones — vigente de bienvenida, vigente con monto mínimo, vencido y
  // agotado (para probar los 4 caminos de validación en /cart/coupon).
  // ---------------------------------------------------------------------
  await qr.query(
    `INSERT INTO coupon
      (id, code, discount_type, discount_value, min_order_amount_cents, max_total_uses, max_uses_per_user, used_count, valid_from, valid_until, active)
     VALUES
      ($1,'BIENVENIDO10','PERCENTAGE',10,NULL,NULL,1,0,$2,$3,true),
      ($4,'VERANO50','FIXED_AMOUNT',5000,20000,100,NULL,0,$5,$6,true),
      ($7,'EXPIRADO20','PERCENTAGE',20,NULL,NULL,NULL,0,$8,$9,true),
      ($10,'AGOTADO','FIXED_AMOUNT',10000,NULL,1,NULL,1,$11,$12,true)`,
    [
      randomUUID(),
      daysAgo(30),
      daysFromNow(60),
      randomUUID(),
      daysAgo(10),
      daysFromNow(20),
      randomUUID(),
      daysAgo(60),
      daysAgo(30),
      randomUUID(),
      daysAgo(5),
      daysFromNow(30),
    ],
  );

  // ---------------------------------------------------------------------
  // Promociones — producto, marca, categoría, y una ya vencida.
  // ---------------------------------------------------------------------
  await qr.query(
    `INSERT INTO promotion
      (id, name, discount_type, discount_value, scope_type, product_id, brand, category_id, valid_from, valid_until, active)
     VALUES
      ($1,'Lanzamiento iPhone 15','PERCENTAGE',15,'PRODUCT',$2,NULL,NULL,$3,$4,true),
      ($5,'Razer -S/100','FIXED_AMOUNT',10000,'BRAND',NULL,'Razer',NULL,$6,$7,true),
      ($8,'Audio en oferta','PERCENTAGE',10,'CATEGORY',NULL,NULL,$9,$10,$11,true),
      ($12,'Componentes (vencida)','PERCENTAGE',20,'CATEGORY',NULL,NULL,$13,$14,$15,true)`,
    [
      randomUUID(),
      iphoneProductId,
      daysAgo(10),
      daysFromNow(20),
      randomUUID(),
      daysAgo(5),
      daysFromNow(30),
      randomUUID(),
      categories.audio.id,
      daysAgo(1),
      daysFromNow(15),
      randomUUID(),
      categories.componentes.id,
      daysAgo(60),
      daysAgo(30),
    ],
  );

  // ---------------------------------------------------------------------
  // Pedidos: cubren los 6 OrderStatus (delivery-only), asignación a
  // ambos repartidores, pagos SUCCEEDED/PENDING/FAILED y redención real de
  // cupón vía el trigger trg_order_redeem_coupon (BIENVENIDO10 y VERANO50).
  //
  // Cada pedido necesita su propio Cart (una sola fila ACTIVE por usuario a
  // la vez) — se crea, se usa en el Order, y el trigger trg_cart_convert_on_order
  // lo pasa a CONVERTED antes de crear el siguiente para el mismo usuario.
  // ---------------------------------------------------------------------
  type OrderItemSpec = {
    productVariantId: string;
    quantity: number;
    unitPriceCents: number;
  };
  type OrderSpec = {
    userId: string;
    deliveryFormattedAddress: string;
    deliveryLatitude?: string;
    deliveryLongitude?: string;
    assignedDeliveryUserId?: string;
    couponCode?: string;
    deliveryFeeCents: number;
    discountCents: number;
    status: string;
    items: OrderItemSpec[];
    createdAt: Date;
    payment?: {
      providerSessionId: string;
      status: 'PENDING' | 'SUCCEEDED' | 'FAILED';
      amountCents: number;
    };
  };

  const orders: OrderSpec[] = [
    {
      // Juan — delivery entregado hace tiempo.
      userId: users.cliente1.id,
      deliveryFormattedAddress: 'Av. Javier Prado Este 123, San Isidro, Lima',
      deliveryLatitude: '-12.0931000',
      deliveryLongitude: '-77.0231000',
      assignedDeliveryUserId: users.delivery1.id,
      deliveryFeeCents: 1500,
      discountCents: 0,
      status: 'DELIVERED',
      items: [
        {
          productVariantId: variantIphone15Negro128,
          quantity: 1,
          unitPriceCents: 399900,
        },
        {
          productVariantId: variantMouseLogitechGrafito,
          quantity: 1,
          unitPriceCents: 35900,
        },
      ],
      createdAt: daysAgo(20),
      payment: {
        providerSessionId: 'cs_test_seed_order_a',
        status: 'SUCCEEDED',
        amountCents: 437200,
      },
    },
    {
      // Juan — delivery entregado, con cupón de bienvenida redimido de verdad.
      userId: users.cliente1.id,
      deliveryFormattedAddress: 'Av. Arequipa 1200, Lince, Lima',
      deliveryLatitude: '-12.0831000',
      deliveryLongitude: '-77.0282000',
      assignedDeliveryUserId: users.delivery1.id,
      couponCode: 'BIENVENIDO10',
      deliveryFeeCents: 1500,
      discountCents: 14370,
      status: 'DELIVERED',
      items: [
        {
          productVariantId: variantMonitorLG27QHD,
          quantity: 1,
          unitPriceCents: 129900,
        },
        {
          productVariantId: variantUsbSandisk128,
          quantity: 2,
          unitPriceCents: 6900,
        },
      ],
      createdAt: daysAgo(10),
      payment: {
        providerSessionId: 'cs_test_seed_order_b',
        status: 'SUCCEEDED',
        amountCents: 130830,
      },
    },
    {
      // Juan — delivery en camino ahora mismo (para probar vista de repartidor).
      userId: users.cliente1.id,
      deliveryFormattedAddress: 'Av. Arequipa 1200, Lince, Lima',
      deliveryLatitude: '-12.0831000',
      deliveryLongitude: '-77.0282000',
      assignedDeliveryUserId: users.delivery2.id,
      deliveryFeeCents: 1500,
      discountCents: 0,
      status: 'OUT_FOR_DELIVERY',
      items: [
        {
          productVariantId: variantTecladoRazerVerde,
          quantity: 1,
          unitPriceCents: 59900,
        },
      ],
      createdAt: daysAgo(0),
      payment: {
        providerSessionId: 'cs_test_seed_order_c',
        status: 'SUCCEEDED',
        amountCents: 61400,
      },
    },
    {
      // Juan — recién creado, esperando confirmación de pago.
      userId: users.cliente1.id,
      deliveryFormattedAddress: 'Av. Benavides 1555, Miraflores, Lima',
      deliveryLatitude: '-12.1177000',
      deliveryLongitude: '-77.0286000',
      deliveryFeeCents: 1500,
      discountCents: 0,
      status: 'PENDING_PAYMENT',
      items: [
        {
          productVariantId: variantParlanteJblAzul,
          quantity: 1,
          unitPriceCents: 49900,
        },
      ],
      createdAt: daysAgo(0),
      payment: {
        providerSessionId: 'cs_test_seed_order_d',
        status: 'PENDING',
        amountCents: 51400,
      },
    },
    {
      // Juan — pago falló, pedido cancelado.
      userId: users.cliente1.id,
      deliveryFormattedAddress: 'Calle Las Begonias 450, San Isidro, Lima',
      deliveryLatitude: '-12.0953000',
      deliveryLongitude: '-77.0295000',
      deliveryFeeCents: 2000,
      discountCents: 0,
      status: 'CANCELLED',
      items: [
        {
          productVariantId: variantSillaGamerRazer,
          quantity: 1,
          unitPriceCents: 189900,
        },
      ],
      createdAt: daysAgo(5),
      payment: {
        providerSessionId: 'cs_test_seed_order_e',
        status: 'FAILED',
        amountCents: 191900,
      },
    },
    {
      // María — en preparación.
      userId: users.cliente2.id,
      deliveryFormattedAddress: 'Av. Larco 456, Miraflores, Lima',
      deliveryLatitude: '-12.1218000',
      deliveryLongitude: '-77.0297000',
      deliveryFeeCents: 1500,
      discountCents: 0,
      status: 'PREPARING',
      items: [
        {
          productVariantId: variantSsdCorsair1TB,
          quantity: 1,
          unitPriceCents: 39900,
        },
        {
          productVariantId: variantControlPs5Blanco,
          quantity: 1,
          unitPriceCents: 24900,
        },
      ],
      createdAt: daysAgo(2),
      payment: {
        providerSessionId: 'cs_test_seed_order_f',
        status: 'SUCCEEDED',
        amountCents: 66300,
      },
    },
    {
      // María — en camino.
      userId: users.cliente2.id,
      deliveryFormattedAddress: 'Av. Javier Prado Este 123, San Isidro, Lima',
      deliveryLatitude: '-12.0931000',
      deliveryLongitude: '-77.0231000',
      assignedDeliveryUserId: users.delivery2.id,
      deliveryFeeCents: 1500,
      discountCents: 0,
      status: 'OUT_FOR_DELIVERY',
      items: [
        {
          productVariantId: variantAudifonosSonyNegro,
          quantity: 1,
          unitPriceCents: 149900,
        },
      ],
      createdAt: daysAgo(1),
      payment: {
        providerSessionId: 'cs_test_seed_order_g',
        status: 'SUCCEEDED',
        amountCents: 151400,
      },
    },
    {
      // María — delivery entregado, con cupón VERANO50 redimido de verdad.
      userId: users.cliente2.id,
      deliveryFormattedAddress: 'Av. Benavides 3366, Miraflores, Lima',
      deliveryLatitude: '-12.1201000',
      deliveryLongitude: '-77.0273000',
      assignedDeliveryUserId: users.delivery1.id,
      couponCode: 'VERANO50',
      deliveryFeeCents: 1500,
      discountCents: 5000,
      status: 'DELIVERED',
      items: [
        {
          productVariantId: variantMemoriaRamKingston32,
          quantity: 1,
          unitPriceCents: 54900,
        },
        {
          productVariantId: variantDiscoSeagate2TB,
          quantity: 1,
          unitPriceCents: 29900,
        },
      ],
      createdAt: daysAgo(15),
      payment: {
        providerSessionId: 'cs_test_seed_order_h',
        status: 'SUCCEEDED',
        amountCents: 81300,
      },
    },
    {
      // María — pago confirmado, aún no entra a preparación.
      userId: users.cliente2.id,
      deliveryFormattedAddress: 'Av. Larco 456, Miraflores, Lima',
      deliveryLatitude: '-12.1218000',
      deliveryLongitude: '-77.0297000',
      deliveryFeeCents: 1500,
      discountCents: 0,
      status: 'PAID',
      items: [
        {
          productVariantId: variantLenovoE14Base,
          quantity: 1,
          unitPriceCents: 219900,
        },
      ],
      createdAt: daysAgo(3),
      payment: {
        providerSessionId: 'cs_test_seed_order_i',
        status: 'SUCCEEDED',
        amountCents: 221400,
      },
    },
  ];

  for (const o of orders) {
    const cartId = randomUUID();
    await qr.query(
      `INSERT INTO cart (id, user_id, status) VALUES ($1,$2,'ACTIVE')`,
      [cartId, o.userId],
    );

    const subtotal = o.items.reduce(
      (acc, it) => acc + it.unitPriceCents * it.quantity,
      0,
    );
    const totalCents = subtotal + o.deliveryFeeCents - o.discountCents;
    const orderId = randomUUID();

    await qr.query(
      `INSERT INTO "order"
        (id, user_id, cart_id, delivery_fee_cents,
         delivery_formatted_address, delivery_latitude, delivery_longitude,
         assigned_delivery_user_id, coupon_code, discount_cents, status, total_cents,
         currency, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'PEN',$13,$13)`,
      [
        orderId,
        o.userId,
        cartId,
        o.deliveryFeeCents,
        o.deliveryFormattedAddress,
        o.deliveryLatitude ?? null,
        o.deliveryLongitude ?? null,
        o.assignedDeliveryUserId ?? null,
        o.couponCode ?? null,
        o.discountCents,
        o.status,
        totalCents,
        o.createdAt,
      ],
    );

    for (const item of o.items) {
      await qr.query(
        `INSERT INTO order_item (id, order_id, product_variant_id, quantity, unit_price_cents) VALUES ($1,$2,$3,$4,$5)`,
        [
          randomUUID(),
          orderId,
          item.productVariantId,
          item.quantity,
          item.unitPriceCents,
        ],
      );
    }

    if (o.payment) {
      await qr.query(
        `INSERT INTO payment (id, order_id, provider, provider_session_id, status, amount_cents) VALUES ($1,$2,'stripe',$3,$4,$5)`,
        [
          randomUUID(),
          orderId,
          o.payment.providerSessionId,
          o.payment.status,
          o.payment.amountCents,
        ],
      );
    }
  }

  // ---------------------------------------------------------------------
  // Carritos activos "en vivo" — para probar la página de carrito y el
  // checkout con productos reales ya cargados (no consumen stock, igual que
  // en la app real hasta que se confirma el pedido).
  // Pedro (cliente3) se deja sin carrito — usuario nuevo, historial vacío.
  // ---------------------------------------------------------------------
  const juanCartId = randomUUID();
  await qr.query(
    `INSERT INTO cart (id, user_id, status, coupon_code) VALUES ($1,$2,'ACTIVE','VERANO50')`,
    [juanCartId, users.cliente1.id],
  );
  await qr.query(
    `INSERT INTO cart_item (id, cart_id, product_variant_id, quantity) VALUES ($1,$2,$3,1)`,
    [randomUUID(), juanCartId, variantMonitorLG27QHD],
  );
  await qr.query(
    `INSERT INTO cart_item (id, cart_id, product_variant_id, quantity) VALUES ($1,$2,$3,2)`,
    [randomUUID(), juanCartId, variantUsbSandisk128],
  );

  const mariaCartId = randomUUID();
  await qr.query(
    `INSERT INTO cart (id, user_id, status) VALUES ($1,$2,'ACTIVE')`,
    [mariaCartId, users.cliente2.id],
  );
  await qr.query(
    `INSERT INTO cart_item (id, cart_id, product_variant_id, quantity) VALUES ($1,$2,$3,1)`,
    [randomUUID(), mariaCartId, variantSsdCorsair1TB],
  );
  await qr.query(
    `INSERT INTO cart_item (id, cart_id, product_variant_id, quantity) VALUES ($1,$2,$3,1)`,
    [randomUUID(), mariaCartId, variantControlPs5Blanco],
  );

  // ---------------------------------------------------------------------
  // Audit log — unas pocas acciones de ejemplo para probar /audit-log (ADMIN).
  // entity_id no tiene FK real (columna uuid suelta), así que no hace falta
  // que apunte a una fila que siga existiendo.
  // ---------------------------------------------------------------------
  const auditEntries: Array<{
    actorUserId: string;
    entityType: string;
    entityId: string;
    operation: 'CREATE' | 'UPDATE' | 'DELETE';
    metadata: Record<string, { from: unknown; to: unknown }> | null;
    createdAt: Date;
  }> = [
    {
      actorUserId: users.inventory.id,
      entityType: 'Product',
      entityId: iphoneProductId,
      operation: 'CREATE',
      metadata: null,
      createdAt: daysAgo(25),
    },
    {
      actorUserId: users.inventory.id,
      entityType: 'ProductVariant',
      entityId: variantIphone15Negro128,
      operation: 'UPDATE',
      metadata: { stockQuantity: { from: 15, to: 20 } },
      createdAt: daysAgo(12),
    },
    {
      actorUserId: users.admin.id,
      entityType: 'Coupon',
      entityId: randomUUID(),
      operation: 'UPDATE',
      metadata: { discountValue: { from: 5, to: 10 } },
      createdAt: daysAgo(30),
    },
    {
      actorUserId: users.admin.id,
      entityType: 'Promotion',
      entityId: randomUUID(),
      operation: 'CREATE',
      metadata: null,
      createdAt: daysAgo(5),
    },
    {
      actorUserId: users.admin.id,
      entityType: 'Order',
      entityId: randomUUID(),
      operation: 'DELETE',
      metadata: null,
      createdAt: daysAgo(1),
    },
  ];

  for (const a of auditEntries) {
    await qr.query(
      `INSERT INTO audit_log (id, actor_user_id, entity_type, entity_id, operation, metadata, created_at) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7)`,
      [
        randomUUID(),
        a.actorUserId,
        a.entityType,
        a.entityId,
        a.operation,
        a.metadata ? JSON.stringify(a.metadata) : null,
        a.createdAt,
      ],
    );
  }

  console.log('');
  console.log('Usuarios de prueba (contraseña para todos: Password123):');
  for (const u of Object.values(users)) {
    console.log(`  [${u.role}] ${u.email}`);
  }
}

async function main() {
  const dataSource = new DataSource(dataSourceOptions);
  await dataSource.initialize();

  const maskedUrl = (process.env.DATABASE_URL ?? '').replace(
    /:[^:@/]+@/,
    ':***@',
  );
  console.log(`Target DB: ${maskedUrl}`);

  const qr = dataSource.createQueryRunner();
  await qr.connect();
  await qr.startTransaction();

  try {
    console.log('Borrando datos existentes...');
    await wipe(qr);
    console.log('Insertando datos de seed...');
    await seed(qr);
    await qr.commitTransaction();
    console.log('Seed completado con éxito.');
  } catch (err) {
    await qr.rollbackTransaction();
    console.error('Seed falló, rollback aplicado.');
    console.error(err);
    process.exitCode = 1;
  } finally {
    await qr.release();
    await dataSource.destroy();
  }
}

void main();
