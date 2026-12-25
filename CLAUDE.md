# TechStore — guía para Claude Code

Stack, comandos y variables de entorno están en [README.md](README.md) — no los repitas acá. Este archivo cubre workflow, convenciones y reglas de testing. Detalle específico de backend en [backend/CLAUDE.md](backend/CLAUDE.md); de frontend en [frontend/CLAUDE.md](frontend/CLAUDE.md).

## Git / commits

- Conventional Commits: `feat(scope): ...`, `fix(scope): ...`, `test(scope): ...`, `chore: ...` (ver `git log` para el patrón ya usado).
- Nunca agregar trailer `Co-Authored-By` en los commits.
- Confirmar con el usuario antes de `git push` o crear PR — nunca hacerlo de forma autónoma.

## Convenciones de código

- Backend: módulo por dominio en `backend/src/<domain>/` (`entities/`, `dto/`, `*.controller.ts`, `*.service.ts`, `*.module.ts`). Seguir el patrón de un módulo existente antes de inventar uno nuevo.
- Frontend: Next.js App Router, rutas agrupadas en `frontend/app/(grupo)/...`.
- Antes de escribir código nuevo, mirar cómo está resuelto algo similar en el repo y mantener consistencia.

## Testing

- Los tests e2e del backend SIEMPRE deben correr con `TEST_DATABASE_URL` seteado (Neon endpoint separado de `DATABASE_URL`). Nunca correr e2e contra la base de desarrollo/producción — hubo un incidente real de fuga de datos de test (categorías/productos basura) por esto.
- Fixtures de test: usar el helper `unique()` para nombres y limpiar explícitamente lo creado al final de cada spec (`*.e2e-spec.ts`).
- Antes de dar por buena una feature, correr los tests relevantes (unit + e2e) y, si es UI, probarla manualmente (ver sección de frontend).

## Skills a usar

- Cualquier cambio en backend NestJS → invocar `/nestjs-stack` antes de tocar código.
- Cualquier cambio en frontend Next.js → invocar `/nextjs-stack` antes de tocar código.
- Para generar o actualizar documentación de referencia (`docs/<area>/`) → usar `/document`.
- Contexto de la feature en curso (MVP core store) → ver `specs/001-core-store-mvp/` (spec, plan, data-model, tasks).
