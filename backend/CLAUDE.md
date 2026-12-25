# Backend (NestJS) — guía para Claude Code

Reglas generales de git/convenciones/testing en [../CLAUDE.md](../CLAUDE.md). Esto es detalle específico de este módulo.

## Estructura de módulo

Cada dominio vive en `src/<domain>/` con:
- `entities/` — entidades TypeORM
- `dto/` — DTOs con `class-validator`
- `<domain>.controller.ts`, `<domain>.service.ts`, `<domain>.module.ts`

Seguir un módulo existente (ej. `cart/`, `orders/`) como referencia antes de crear uno nuevo.

## Base de datos

- `synchronize` siempre `false` — todo cambio de schema va por migration TypeORM, nunca a mano.
- `migration:generate` (a partir de cambios en entities) o `migration:create` (vacía) → revisar el SQL generado → `migration:run`.
- Validación de env con Zod en `src/config/env.validation.ts` — cualquier variable nueva se agrega ahí, no solo al `.env`.

## Testing (detalle)

- `database.module.ts` usa `TEST_DATABASE_URL` cuando `NODE_ENV=test` (lo fija Jest), si no hace fallback a `DATABASE_URL` — por eso `TEST_DATABASE_URL` tiene que estar seteado en el entorno local antes de correr `test:e2e`, si no los e2e pegan contra la DB de desarrollo.
- `test/global-teardown.ts` limpia usando la misma lógica — confirmar que apunte a `TEST_DATABASE_URL` si se agregan fixtures nuevas de limpieza.
- Specs e2e en `test/*.e2e-spec.ts`, usar helper `unique()` para nombres de fixtures y borrar lo creado al final del spec.
