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
   * Uso principal: cache de catálogo (products/categories), ver ADR 0002.
   */
  async getOrSet<T>(
    key: string,
    ttlSeconds: number,
    fn: () => Promise<T>,
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;

    const fresh = await fn();
    await this.set(key, fresh, ttlSeconds);
    return fresh;
  }
}
