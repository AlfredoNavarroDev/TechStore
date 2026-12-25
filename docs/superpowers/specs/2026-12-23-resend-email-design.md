# Resend Transactional Email — Design

**Status:** Approved in chat (brainstorming session 2026-12-23). Written up for the plan to reference.

## Goal

Add transactional email via [Resend](https://resend.com) for 4 triggers, using plain inline-styled HTML (no React Email, no image/font dependencies) so it survives Gmail/Outlook. Visual mockup approved at the published artifact (TechStore Mailroom).

## Scope — 4 triggers, all in

1. **Order confirmation** — fires when a Stripe Checkout Session is confirmed (`PaymentsService.confirmCheckoutSession`).
2. **Delivery status** — fires on `OUT_FOR_DELIVERY` and `DELIVERED` transitions (`OrdersService.updateStatus`), DELIVERY fulfillment only (PICKUP orders never pass through these statuses, so no branching needed).
3. **Password reset** — brand new feature, doesn't exist today. `POST /auth/forgot-password` + `POST /auth/reset-password`.
4. **Welcome** — fires on first account creation only (`AuthService.register`, and the create-branch of `AuthService.loginWithGoogleProfile`). Not on every login.

## Explicitly out of scope

- React Email / JSX templates — plain HTML template functions instead, to keep the dependency footprint small.
- Marketing/newsletter email — transactional only.
- Automating Resend domain verification — dev defaults to the sandbox sender (`onboarding@resend.dev`), which only delivers to the Resend account owner's own verified address. Verifying a real sending domain is a manual dashboard step, out of scope for this plan.
- Retry/outbox durability for email sends — unlike the audit log (an compliance/audit trail where a silent loss is a real problem we already fixed this session), a lost confirmation email is low-stakes and the user can always view the order/status in-app. Send failures are logged and swallowed; they must never fail the triggering operation (payment confirmation, status update, registration).

## Data model change

New entity, modeled directly on the existing `RefreshToken` pattern (`backend/src/auth/entities/refresh-token.entity.ts`) — same hash-not-raw-token storage, same revoke-via-timestamp idiom:

```
password_reset_token
  id            uuid PK
  user_id       uuid FK -> user, ON DELETE CASCADE
  token_hash    varchar(255), unique index (sha256 hex of the raw token)
  expires_at    timestamptz   (createdAt + 30 minutes)
  used_at       timestamptz, nullable (set when consumed)
  created_at    timestamptz
```

## New endpoints

- `POST /auth/forgot-password` — body `{ email }`. **Always returns 200** regardless of whether the email exists (no user enumeration). If it exists, generates a token (same `crypto.randomBytes(48)` + sha256 pattern as refresh tokens), stores the hash, emails the reset link.
- `POST /auth/reset-password` — body `{ token, newPassword }`. Validates token (exists, not expired, not used), updates `User.passwordHash`, marks `used_at`, and **revokes all of that user's refresh tokens** (reuses the exact bulk-update idiom already in `AuthService.refresh` for reuse-detection: `refreshTokenRepository.update({ userId, revokedAt: IsNull() }, { revokedAt: new Date() })`) — forces re-login everywhere, standard practice after a password change.

## Email module shape

```
backend/src/email/
  email.module.ts
  email.service.ts        — thin wrapper over the `resend` SDK, one `send()` method
  templates/
    order-confirmation.ts
    delivery-status.ts
    password-reset.ts
    welcome.ts
```

Each template file exports a pure function `(data) => { subject: string; html: string }`. No shared layout helper for v1 — four templates is not enough duplication to justify an abstraction yet (YAGNI); revisit if a 5th template arrives.

## Config

- `RESEND_API_KEY` — new required env var.
- `EMAIL_FROM` — new env var, defaults to `TechStore <onboarding@resend.dev>` in dev.
- `FRONTEND_URL` — needed to build the reset-password link and order/tracking links in templates. Check first whether this already exists under another name (e.g. used by `CORS_ORIGIN` or Google OAuth redirect config) before adding a new one.

## Brand mark in email

Reuse the nested-table mark already built and approved in the Mailroom mockup artifact (blue `#155DFC` badge, black visor, two white eye pills) — no SVG, no hosted image, pure inline table cells. Copy it verbatim into each template.

## Error handling

`EmailService.send()` catches its own errors, logs via `Logger.error`, and resolves (never rejects) — callers never need a try/catch. This is a deliberate, different choice from the audit log: email is a nice-to-have notification, not a record of truth, so swallow-and-log is the right tradeoff here (unlike the audit table, where we just fixed silent loss because that data *is* the record).
