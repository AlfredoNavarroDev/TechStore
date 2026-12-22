import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        // Jest fija NODE_ENV=test; si hay TEST_DATABASE_URL, los e2e corren
        // contra esa DB en vez de la de desarrollo (evita basura de test ahí).
        url:
          config.get<string>('NODE_ENV') === 'test'
            ? (config.get<string>('TEST_DATABASE_URL') ??
              config.get<string>('DATABASE_URL'))
            : config.get<string>('DATABASE_URL'),
        ssl: { rejectUnauthorized: false }, // requerido por Neon
        autoLoadEntities: true,
        synchronize: false, // siempre false — todo cambio de schema vía migrations (ver ADR 0001)
      }),
    }),
  ],
})
export class DatabaseModule {}
