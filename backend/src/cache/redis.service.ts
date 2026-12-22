import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, RedisClientType } from 'redis';

// Wrapper delgado sobre el cliente oficial de Redis (conexión TCP persistente,
// ej. Redis Cloud). A diferencia del cliente REST de Upstash, este cliente solo
// guarda strings — set()/get() serializan/deserializan JSON a mano.
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  readonly client: RedisClientType;

  constructor(private readonly config: ConfigService) {
    this.client = createClient({
      url: this.config.get<string>('REDIS_URL'),
    });
    this.client.on('error', (err: Error) =>
      this.logger.error(`Redis client error: ${err.message}`),
    );
  }

  async onModuleInit(): Promise<void> {
    await this.client.connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }

  // Lee un valor; null si no existe la key.
  async get<T>(key: string): Promise<T | null> {
    const value = await this.client.get(key);
    return value === null ? null : (JSON.parse(value) as T);
  }

  // Escribe un valor, con expiración opcional en segundos.
  async set(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
    const serialized = JSON.stringify(value);
    if (ttlSeconds) {
      await this.client.set(key, serialized, { EX: ttlSeconds });
    } else {
      await this.client.set(key, serialized);
    }
  }

  // Invalida/borra una key del cache.
  async del(key: string): Promise<void> {
    await this.client.del(key);
  }

  /**
   * Cache-aside: retorna el valor cacheado si existe, si no ejecuta `fn`,
   * cachea el resultado con el TTL dado y lo retorna.
   *
   * Fail-open: a diferencia de get()/set() (que sí lanzan — el carrito de
   * invitado VIVE en Redis, sin eso no hay fallback posible), esto solo
   * cachea una consulta que igual tiene fuente de verdad en Postgres. Si
   * Redis falla a mitad de sesión, el catálogo no se tiene por qué caer con
   * él — se loguea y se sirve directo de la DB, como si no hubiera cache.
   */
  async getOrSet<T>(
    key: string,
    ttlSeconds: number,
    fn: () => Promise<T>,
  ): Promise<T> {
    let cached: T | null = null;
    try {
      cached = await this.get<T>(key);
    } catch (err) {
      this.logger.warn(
        `Cache read falló para "${key}", sirviendo directo de la fuente: ${(err as Error).message}`,
      );
    }
    if (cached !== null) return cached;

    const fresh = await fn();
    try {
      await this.set(key, fresh, ttlSeconds);
    } catch (err) {
      this.logger.warn(
        `Cache write falló para "${key}": ${(err as Error).message}`,
      );
    }
    return fresh;
  }

  // Cache de catálogo (products/categories/promotions, research.md §13): un
  // único contador compartido en vez de borrar keys una por una — cualquier
  // mutación que afecte el catálogo llama bumpCatalogVersion() y listo, todas
  // las keys viejas (ya tienen el número de versión adentro) quedan huérfanas.
  // El TTL de cada key cubre el único caso sin evento de invalidación: un
  // StockHold que vence solo por tiempo (research.md §3, sin cron) — research
  // descartó cachear catálogo por esto mismo; acá se acepta el stale window
  // acotado al TTL a propósito, para poder usar Redis como cache real.
  // Fail-open igual que getOrSet — ver comentario arriba.
  async getCatalogVersion(): Promise<number> {
    try {
      const value = await this.client.get('catalog:version');
      return value ? Number(value) : 0;
    } catch (err) {
      this.logger.warn(
        `No se pudo leer catalog:version, se usa 0: ${(err as Error).message}`,
      );
      return 0;
    }
  }

  async bumpCatalogVersion(): Promise<void> {
    try {
      await this.client.incr('catalog:version');
    } catch (err) {
      this.logger.warn(
        `No se pudo incrementar catalog:version: ${(err as Error).message}`,
      );
    }
  }
}
