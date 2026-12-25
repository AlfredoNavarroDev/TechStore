# Resend Transactional Email Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Send 4 transactional emails (order confirmation, delivery status, password reset, welcome) via Resend, using inline-styled table HTML that survives Gmail/Outlook, without breaking any existing e2e suite.

**Architecture:** A new `backend/src/email` module wraps the `resend` SDK behind one `EmailService.send()` that never throws (logs and swallows — email is a notification, not a record of truth). Four pure template functions build `{subject, html}`. Each trigger point calls `emailService.send()` after its own work already succeeded, never inside the DB transaction that produced it.

**Tech Stack:** NestJS, TypeORM (Postgres/Neon), `resend` npm package, Jest + Supertest for e2e.

**Spec:** `docs/superpowers/specs/2026-12-23-resend-email-design.md`

## Global Constraints

- No React Email — plain HTML template functions (`backend/src/email/templates/*.ts`).
- `EmailService.send()` must never throw — callers never wrap it in try/catch.
- In `NODE_ENV=test`, `EmailService.send()` must not make a real network call (every existing e2e suite boots the full `AppModule`, including the new `EmailModule` — a real Resend call per checkout/registration in every test run is unacceptable).
- Password reset must never reveal whether an email exists (`forgotPassword` always resolves the same way regardless).
- Resetting a password revokes all of that user's refresh tokens (reuse the exact bulk-update idiom already in `AuthService.refresh`).
- Reuse the brand mark already approved in the Mailroom artifact mockup (`#155DFC` badge, nested tables, no SVG/image).

---

### Task 1: Email module — `EmailService` wrapping Resend

**Files:**
- Modify: `backend/package.json` (add `resend` dependency)
- Modify: `backend/src/config/env.validation.ts`
- Modify: `backend/.env.example`
- Create: `backend/src/email/email.service.ts`
- Create: `backend/src/email/email.module.ts`
- Test: `backend/src/email/email.service.spec.ts`

**Interfaces:**
- Produces: `EmailService.send(input: SendEmailInput): Promise<void>` where `SendEmailInput = { to: string; subject: string; html: string }`. Never rejects.
- Produces: `EmailModule` (exports `EmailService`).

- [ ] **Step 1: Install the dependency**

Run: `cd backend && npm install resend`

- [ ] **Step 2: Add the 3 new env vars to the Zod schema**

In `backend/src/config/env.validation.ts`, add right before the closing `});` of `envSchema`:

```ts
  // Resend (email transaccional)
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('TechStore <onboarding@resend.dev>'),
  FRONTEND_URL: z.string().url().default('http://localhost:3000'),
```

- [ ] **Step 3: Document the new env vars**

Append to `backend/.env.example`:

```
# --- Resend (email transaccional) ---
# https://resend.com/api-keys — sin dominio verificado, el sandbox
# onboarding@resend.dev solo entrega al correo dueño de la cuenta Resend.
RESEND_API_KEY=
EMAIL_FROM=TechStore <onboarding@resend.dev>
FRONTEND_URL=http://localhost:3000
```

- [ ] **Step 4: Write the failing test**

Create `backend/src/email/email.service.spec.ts`:

```ts
import { ConfigService } from '@nestjs/config';
import { EmailService } from './email.service';

const mockSend = jest.fn();

jest.mock('resend', () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: { send: mockSend },
  })),
}));

function buildConfig(values: Record<string, string>): ConfigService {
  return {
    get: (key: string) => values[key],
  } as unknown as ConfigService;
}

describe('EmailService', () => {
  beforeEach(() => {
    mockSend.mockReset();
  });

  it('sends through Resend with the configured from address', async () => {
    mockSend.mockResolvedValue({ data: { id: 'abc' }, error: null });
    const config = buildConfig({
      NODE_ENV: 'development',
      RESEND_API_KEY: 're_test',
      EMAIL_FROM: 'TechStore <onboarding@resend.dev>',
    });
    const service = new EmailService(config);

    await service.send({
      to: 'cliente@correo.pe',
      subject: 'Asunto',
      html: '<p>hola</p>',
    });

    expect(mockSend).toHaveBeenCalledWith({
      from: 'TechStore <onboarding@resend.dev>',
      to: 'cliente@correo.pe',
      subject: 'Asunto',
      html: '<p>hola</p>',
    });
  });

  it('swallows errors instead of throwing', async () => {
    mockSend.mockRejectedValue(new Error('network down'));
    const config = buildConfig({
      NODE_ENV: 'development',
      RESEND_API_KEY: 're_test',
      EMAIL_FROM: 'TechStore <onboarding@resend.dev>',
    });
    const service = new EmailService(config);

    await expect(
      service.send({ to: 'a@b.com', subject: 's', html: '<p>x</p>' }),
    ).resolves.toBeUndefined();
  });

  it('does not call Resend at all when NODE_ENV=test', async () => {
    const config = buildConfig({
      NODE_ENV: 'test',
      RESEND_API_KEY: 're_test',
      EMAIL_FROM: 'TechStore <onboarding@resend.dev>',
    });
    const service = new EmailService(config);

    await service.send({ to: 'a@b.com', subject: 's', html: '<p>x</p>' });

    expect(mockSend).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 5: Run it to verify it fails**

Run: `cd backend && npx jest email.service.spec --no-coverage`
Expected: FAIL — `Cannot find module './email.service'`

- [ ] **Step 6: Implement `EmailService`**

Create `backend/src/email/email.service.ts`:

```ts
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
}

// EmailService nunca rechaza — un correo transaccional es una notificación,
// no un registro de verdad (a diferencia del audit log). Una falla de Resend
// nunca debe tumbar el checkout/registro/cambio de estado que lo dispara.
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly resend: Resend;
  private readonly from: string;
  private readonly isTestEnv: boolean;

  constructor(private readonly config: ConfigService) {
    this.isTestEnv = this.config.get<string>('NODE_ENV') === 'test';
    this.from =
      this.config.get<string>('EMAIL_FROM') ??
      'TechStore <onboarding@resend.dev>';
    this.resend = new Resend(
      this.config.get<string>('RESEND_API_KEY') ?? 're_not_configured',
    );
  }

  async send(input: SendEmailInput): Promise<void> {
    if (this.isTestEnv) {
      this.logger.debug(`[test] Email suprimido: ${input.subject} -> ${input.to}`);
      return;
    }
    try {
      await this.resend.emails.send({
        from: this.from,
        to: input.to,
        subject: input.subject,
        html: input.html,
      });
    } catch (error) {
      this.logger.error(
        `Fallo al enviar email a ${input.to} (${input.subject})`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
```

- [ ] **Step 7: Create the module**

Create `backend/src/email/email.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { EmailService } from './email.service';

@Module({
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {}
```

- [ ] **Step 8: Run the test to verify it passes**

Run: `cd backend && npx jest email.service.spec --no-coverage`
Expected: PASS, 3/3

- [ ] **Step 9: Commit**

```bash
cd backend && git add package.json package-lock.json src/config/env.validation.ts .env.example src/email/email.service.ts src/email/email.module.ts src/email/email.service.spec.ts
git commit -m "feat(email): add EmailService wrapping Resend"
```

---

### Task 2: Email templates (4 pure functions + shared helpers)

**Files:**
- Create: `backend/src/email/templates/shared.ts`
- Create: `backend/src/email/templates/order-confirmation.ts`
- Create: `backend/src/email/templates/delivery-status.ts`
- Create: `backend/src/email/templates/password-reset.ts`
- Create: `backend/src/email/templates/welcome.ts`
- Test: `backend/src/email/templates/templates.spec.ts`

**Interfaces:**
- Produces: `emailShell(bodyRows: string): string`, `ctaButton(label, href): string`, `formatOrderCode(orderId): string`, `formatPEN(cents): string`, `escapeHtml(value): string` — all from `shared.ts`, consumed by the 4 template files and later by Tasks 4/6/7.
- Produces: `orderConfirmationEmail(data: OrderConfirmationData): { subject: string; html: string }`
- Produces: `deliveryStatusEmail(data: DeliveryStatusData): { subject: string; html: string }` where `DeliveryStatusData.variant` is `'OUT_FOR_DELIVERY' | 'DELIVERED'`
- Produces: `passwordResetEmail(data: PasswordResetData): { subject: string; html: string }`
- Produces: `welcomeEmail(data: WelcomeData): { subject: string; html: string }`

- [ ] **Step 1: Write the failing tests**

Create `backend/src/email/templates/templates.spec.ts`:

```ts
import { orderConfirmationEmail } from './order-confirmation';
import { deliveryStatusEmail } from './delivery-status';
import { passwordResetEmail } from './password-reset';
import { welcomeEmail } from './welcome';

describe('email templates', () => {
  it('orderConfirmationEmail includes items, total and order code', () => {
    const { subject, html } = orderConfirmationEmail({
      customerName: 'Carlos Mendoza',
      orderId: 'a1b2c3d4-0000-0000-0000-000000000000',
      items: [{ name: 'Mouse Pro', quantity: 2, unitPriceCents: 12900 }],
      deliveryFeeCents: 1500,
      discountCents: 0,
      totalCents: 27300,
      deliveryAddress: 'Av. Larco 1045, Miraflores',
      orderUrl: 'https://techstore.test/orders',
    });

    expect(subject).toContain('#TS-A1B2C3');
    expect(html).toContain('Carlos');
    expect(html).toContain('Mouse Pro');
    expect(html).toContain('S/ 258.00'); // 12900 * 2 / 100
    expect(html).toContain('S/ 273.00'); // total
    expect(html).toContain('Av. Larco 1045, Miraflores');
    expect(html).toContain('https://techstore.test/orders');
  });

  it('orderConfirmationEmail escapes HTML in customer-controlled fields', () => {
    const { html } = orderConfirmationEmail({
      customerName: '<script>alert(1)</script>',
      orderId: 'a1b2c3d4-0000-0000-0000-000000000000',
      items: [],
      deliveryFeeCents: 0,
      discountCents: 0,
      totalCents: 0,
      deliveryAddress: null,
      orderUrl: 'https://techstore.test/orders',
    });

    expect(html).not.toContain('<script>');
  });

  it('deliveryStatusEmail renders the OUT_FOR_DELIVERY copy', () => {
    const { subject, html } = deliveryStatusEmail({
      orderId: 'a1b2c3d4-0000-0000-0000-000000000000',
      variant: 'OUT_FOR_DELIVERY',
      trackingUrl: 'https://techstore.test/orders',
    });

    expect(subject).toContain('En camino');
    expect(html).toContain('en camino');
    expect(html).toContain('#TS-A1B2C3');
  });

  it('deliveryStatusEmail renders the DELIVERED copy', () => {
    const { subject, html } = deliveryStatusEmail({
      orderId: 'a1b2c3d4-0000-0000-0000-000000000000',
      variant: 'DELIVERED',
      trackingUrl: 'https://techstore.test/orders',
    });

    expect(subject).toContain('Entregado');
    expect(html).toContain('llegó');
  });

  it('passwordResetEmail includes the reset link', () => {
    const { subject, html } = passwordResetEmail({
      resetUrl: 'https://techstore.test/reset-password?token=raw-token',
    });

    expect(subject).toContain('Restablece');
    expect(html).toContain('https://techstore.test/reset-password?token=raw-token');
    expect(html).toContain('30 minutos');
  });

  it('welcomeEmail greets the user by first name', () => {
    const { subject, html } = welcomeEmail({
      customerName: 'Carlos Mendoza',
      catalogUrl: 'https://techstore.test/',
    });

    expect(subject).toContain('Bienvenido');
    expect(html).toContain('Carlos');
    expect(html).not.toContain('Mendoza');
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd backend && npx jest templates.spec --no-coverage`
Expected: FAIL — cannot find modules `./order-confirmation`, etc.

- [ ] **Step 3: Implement `shared.ts`**

Create `backend/src/email/templates/shared.ts`:

```ts
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatOrderCode(orderId: string): string {
  return `#TS-${orderId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

export function formatPEN(cents: number): string {
  return `S/ ${(cents / 100).toFixed(2)}`;
}

// Caja azul + visor negro + 2 ojos blancos, igual a frontend/app/icon.svg,
// recreada con celdas de tabla (cero SVG, cero imagen hosteada — no se
// bloquea ni rompe en Gmail/Outlook). Mismo azul #155DFC del ícono real,
// distinto del indigo #4F46E5 de los botones (la mascota tiene su propio
// color de marca).
const BRAND_MARK = `
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="width:34px;height:34px;background-color:#155DFC;border-radius:9px;text-align:center;vertical-align:middle;">
      <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto;"><tr>
        <td style="width:22px;height:9px;background-color:#18181B;border-radius:5px;text-align:center;vertical-align:middle;">
          <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto;"><tr>
            <td style="width:6px;height:3px;background-color:#FFFFFF;border-radius:1.5px;font-size:0;line-height:0;">&nbsp;</td>
            <td style="width:3px;font-size:0;line-height:0;">&nbsp;</td>
            <td style="width:6px;height:3px;background-color:#FFFFFF;border-radius:1.5px;font-size:0;line-height:0;">&nbsp;</td>
          </tr></table>
        </td>
      </tr></table>
    </td>
    <td style="padding-left:10px;font-size:16px;font-weight:600;color:#09090B;">TechStore</td>
  </tr></table>`;

export function emailShell(bodyRows: string): string {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F4F4F6;">
    <tr><td style="padding:32px 16px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" align="center" style="max-width:600px;margin:0 auto;background-color:#FFFFFF;border-radius:16px;overflow:hidden;font-family:Geist,Arial,sans-serif;">
        <tr><td style="padding:28px 40px;border-bottom:1px solid #E4E4E7;">${BRAND_MARK}</td></tr>
        ${bodyRows}
      </table>
    </td></tr>
  </table>`;
}

export function ctaButton(label: string, href: string): string {
  return `
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="border-radius:999px;background-color:#4F46E5;">
      <a href="${href}" style="display:inline-block;padding:12px 26px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;">${label}</a>
    </td>
  </tr></table>`;
}
```

- [ ] **Step 4: Implement `order-confirmation.ts`**

Create `backend/src/email/templates/order-confirmation.ts`:

```ts
import { emailShell, ctaButton, formatOrderCode, formatPEN, escapeHtml } from './shared';

export interface OrderConfirmationItem {
  name: string;
  quantity: number;
  unitPriceCents: number;
}

export interface OrderConfirmationData {
  customerName: string;
  orderId: string;
  items: OrderConfirmationItem[];
  deliveryFeeCents: number;
  discountCents: number;
  totalCents: number;
  deliveryAddress: string | null;
  orderUrl: string;
}

export function orderConfirmationEmail(
  data: OrderConfirmationData,
): { subject: string; html: string } {
  const firstName = escapeHtml(data.customerName.split(' ')[0] || data.customerName);
  const code = formatOrderCode(data.orderId);

  const itemRows = data.items
    .map(
      (item) => `
      <tr>
        <td style="padding:14px 20px 4px;font-size:13px;color:#09090B;">${escapeHtml(item.name)}${item.quantity > 1 ? ` x${item.quantity}` : ''}</td>
        <td style="padding:14px 20px 4px;text-align:right;font-family:'Geist Mono',monospace;font-size:13px;color:#09090B;">${formatPEN(item.unitPriceCents * item.quantity)}</td>
      </tr>`,
    )
    .join('');

  const addressRow = data.deliveryAddress
    ? `<tr><td style="padding:20px 40px 0;font-size:12px;color:#71717A;">Entrega en ${escapeHtml(data.deliveryAddress)}</td></tr>`
    : '';

  const bodyRows = `
    <tr>
      <td style="padding:40px 40px 8px;">
        <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#DCFCE7;color:#14532D;font-size:12px;font-weight:600;">Pago confirmado</span>
      </td>
    </tr>
    <tr>
      <td style="padding:8px 40px 0;font-size:21px;font-weight:600;color:#09090B;letter-spacing:-0.2px;">Gracias por tu compra, ${firstName}</td>
    </tr>
    <tr>
      <td style="padding:10px 40px 0;font-size:14px;line-height:22px;color:#52525B;">Tu pedido quedó registrado y ya estamos preparándolo. Te avisaremos apenas salga a reparto.</td>
    </tr>
    <tr>
      <td style="padding:24px 40px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F8FAFC;border-radius:12px;">
          <tr>
            <td style="padding:16px 20px;font-family:'Geist Mono',monospace;font-size:12px;color:#71717A;">PEDIDO</td>
            <td style="padding:16px 20px;text-align:right;font-family:'Geist Mono',monospace;font-size:12px;color:#09090B;font-weight:600;">${code}</td>
          </tr>
          <tr><td colspan="2" style="border-top:1px solid #E4E4E7;"></td></tr>
          ${itemRows}
          <tr><td colspan="2" style="border-top:1px solid #E4E4E7;"></td></tr>
          <tr>
            <td style="padding:14px 20px 16px;font-size:14px;font-weight:600;color:#09090B;">Total</td>
            <td style="padding:14px 20px 16px;text-align:right;font-family:'Geist Mono',monospace;font-size:15px;font-weight:700;color:#4F46E5;">${formatPEN(data.totalCents)}</td>
          </tr>
        </table>
      </td>
    </tr>
    ${addressRow}
    <tr>
      <td style="padding:28px 40px 40px;">${ctaButton('Ver mi pedido', data.orderUrl)}</td>
    </tr>`;

  return {
    subject: `Pago confirmado — Pedido ${code}`,
    html: emailShell(bodyRows),
  };
}
```

- [ ] **Step 5: Implement `delivery-status.ts`**

Create `backend/src/email/templates/delivery-status.ts`:

```ts
import { emailShell, ctaButton, formatOrderCode } from './shared';

export type DeliveryStatusVariant = 'OUT_FOR_DELIVERY' | 'DELIVERED';

export interface DeliveryStatusData {
  orderId: string;
  variant: DeliveryStatusVariant;
  trackingUrl: string;
}

interface VariantCopy {
  badge: string;
  badgeBg: string;
  badgeColor: string;
  title: string;
  body: string;
  cta: string;
  subjectWord: string;
}

const COPY: Record<DeliveryStatusVariant, VariantCopy> = {
  OUT_FOR_DELIVERY: {
    badge: 'En camino',
    badgeBg: '#EEF2FF',
    badgeColor: '#312E81',
    title: 'Tu pedido va en camino',
    body: 'salió de nuestro centro de despacho. Llega hoy, en las próximas horas.',
    cta: 'Rastrear pedido',
    subjectWord: 'En camino',
  },
  DELIVERED: {
    badge: 'Entregado',
    badgeBg: '#DCFCE7',
    badgeColor: '#14532D',
    title: '¡Tu pedido llegó!',
    body: 'fue entregado. Esperamos que lo disfrutes.',
    cta: 'Ver mi pedido',
    subjectWord: 'Entregado',
  },
};

export function deliveryStatusEmail(
  data: DeliveryStatusData,
): { subject: string; html: string } {
  const copy = COPY[data.variant];
  const code = formatOrderCode(data.orderId);

  const bodyRows = `
    <tr>
      <td style="padding:40px 40px 8px;">
        <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:${copy.badgeBg};color:${copy.badgeColor};font-size:12px;font-weight:600;">${copy.badge}</span>
      </td>
    </tr>
    <tr>
      <td style="padding:8px 40px 0;font-size:21px;font-weight:600;color:#09090B;letter-spacing:-0.2px;">${copy.title}</td>
    </tr>
    <tr>
      <td style="padding:10px 40px 0;font-size:14px;line-height:22px;color:#52525B;">El pedido <strong style="color:#09090B;font-family:'Geist Mono',monospace;font-weight:600;">${code}</strong> ${copy.body}</td>
    </tr>
    <tr>
      <td style="padding:28px 40px 40px;">${ctaButton(copy.cta, data.trackingUrl)}</td>
    </tr>`;

  return {
    subject: `${copy.subjectWord} — Pedido ${code}`,
    html: emailShell(bodyRows),
  };
}
```

- [ ] **Step 6: Implement `password-reset.ts`**

Create `backend/src/email/templates/password-reset.ts`:

```ts
import { emailShell, ctaButton } from './shared';

export interface PasswordResetData {
  resetUrl: string;
}

export function passwordResetEmail(
  data: PasswordResetData,
): { subject: string; html: string } {
  const bodyRows = `
    <tr>
      <td style="padding:40px 40px 0;font-size:21px;font-weight:600;color:#09090B;letter-spacing:-0.2px;">Restablece tu contraseña</td>
    </tr>
    <tr>
      <td style="padding:10px 40px 0;font-size:14px;line-height:22px;color:#52525B;">Recibimos una solicitud para cambiar la contraseña de tu cuenta. Este enlace vence en <strong style="color:#09090B;">30 minutos</strong>.</td>
    </tr>
    <tr>
      <td style="padding:28px 40px 20px;">${ctaButton('Restablecer contraseña', data.resetUrl)}</td>
    </tr>
    <tr>
      <td style="padding:0 40px 40px;font-size:12px;line-height:19px;color:#71717A;border-top:1px solid #E4E4E7;padding-top:20px;">Si no solicitaste esto, ignora este correo — tu cuenta sigue segura y tu contraseña no cambió.</td>
    </tr>`;

  return {
    subject: 'Restablece tu contraseña — TechStore',
    html: emailShell(bodyRows),
  };
}
```

- [ ] **Step 7: Implement `welcome.ts`**

Create `backend/src/email/templates/welcome.ts`:

```ts
import { emailShell, ctaButton, escapeHtml } from './shared';

export interface WelcomeData {
  customerName: string;
  catalogUrl: string;
}

export function welcomeEmail(data: WelcomeData): { subject: string; html: string } {
  const firstName = escapeHtml(data.customerName.split(' ')[0] || data.customerName);
  const bodyRows = `
    <tr>
      <td style="padding:40px 40px 0;font-size:21px;font-weight:600;color:#09090B;letter-spacing:-0.2px;">Bienvenido a TechStore, ${firstName}</td>
    </tr>
    <tr>
      <td style="padding:10px 40px 0;font-size:14px;line-height:22px;color:#52525B;">Tu cuenta ya está lista. Explora laptops, componentes y accesorios con despacho a todo Lima.</td>
    </tr>
    <tr>
      <td style="padding:28px 40px 40px;">${ctaButton('Explorar catálogo', data.catalogUrl)}</td>
    </tr>`;

  return {
    subject: 'Bienvenido a TechStore',
    html: emailShell(bodyRows),
  };
}
```

- [ ] **Step 8: Run the tests to verify they pass**

Run: `cd backend && npx jest templates.spec --no-coverage`
Expected: PASS, 6/6

- [ ] **Step 9: Commit**

```bash
cd backend && git add src/email/templates/
git commit -m "feat(email): add order/delivery/reset/welcome templates"
```

---

### Task 3: `PasswordResetToken` entity + migration

**Files:**
- Create: `backend/src/auth/entities/password-reset-token.entity.ts`
- Create: `backend/src/database/migrations/1787199370000-PasswordResetTokens.ts`

**Interfaces:**
- Produces: `PasswordResetToken` entity (`id`, `userId`, `tokenHash`, `expiresAt`, `usedAt`, `createdAt`) — consumed by Task 4.

- [ ] **Step 1: Create the entity**

Create `backend/src/auth/entities/password-reset-token.entity.ts`:

```ts
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

// Mismo patrón que RefreshToken: solo se guarda el hash del token de alta
// entropía, nunca el valor crudo; se marca usado en vez de borrarse.
@Entity('password_reset_token')
export class PasswordResetToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index('idx_password_reset_token_user')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'varchar', length: 255, name: 'token_hash' })
  @Index('idx_password_reset_token_hash', { unique: true })
  tokenHash: string;

  @Column({ type: 'timestamptz', name: 'expires_at' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', name: 'used_at', nullable: true })
  usedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
```

- [ ] **Step 2: Create the migration**

Create `backend/src/database/migrations/1787199370000-PasswordResetTokens.ts`:

```ts
import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Soporte para POST /auth/forgot-password + /auth/reset-password. Mismo
 * patrón que refresh_token (Foundational): solo se guarda el hash del
 * token, expira, se marca usado en vez de borrarse.
 */
export class PasswordResetTokens1787199370000 implements MigrationInterface {
  name = 'PasswordResetTokens1787199370000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE password_reset_token (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        token_hash varchar(255) NOT NULL,
        expires_at timestamptz NOT NULL,
        used_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX idx_password_reset_token_hash ON password_reset_token (token_hash);`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_password_reset_token_user ON password_reset_token (user_id);`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE password_reset_token;`);
  }
}
```

- [ ] **Step 3: Run the migration against the dev database**

Run: `cd backend && npm run migration:run`
Expected: output lists `PasswordResetTokens1787199370000` as executed.

- [ ] **Step 4: Commit**

```bash
cd backend && git add src/auth/entities/password-reset-token.entity.ts src/database/migrations/1787199370000-PasswordResetTokens.ts
git commit -m "feat(auth): add password_reset_token table"
```

---

### Task 4: Forgot/reset password endpoints + welcome email on registration

**Files:**
- Modify: `backend/src/auth/auth.service.ts`
- Modify: `backend/src/auth/auth.controller.ts`
- Modify: `backend/src/auth/auth.module.ts`
- Modify: `backend/src/users/users.service.ts`
- Create: `backend/src/auth/dto/forgot-password.dto.ts`
- Create: `backend/src/auth/dto/reset-password.dto.ts`
- Test: `backend/test/password-reset.e2e-spec.ts`

**Interfaces:**
- Consumes: `EmailService.send` (Task 1), `passwordResetEmail`/`welcomeEmail` (Task 2), `PasswordResetToken` entity (Task 3).
- Produces: `AuthService.forgotPassword(email: string): Promise<void>`, `AuthService.resetPassword(token: string, newPassword: string): Promise<void>`, `UsersService.updatePasswordHash(userId: string, passwordHash: string): Promise<void>`.
- Produces: `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password`.

- [ ] **Step 1: Write the failing e2e test**

Create `backend/test/password-reset.e2e-spec.ts`:

```ts
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { EmailService } from '../src/email/email.service';

interface TokenPairBody {
  accessToken: string;
  refreshToken: string;
}

const PASSWORD = 'Str0ngPass!';
const NEW_PASSWORD = 'EvenStr0nger!';
const uniqueEmail = () =>
  `test-pwreset-${Date.now()}-${Math.random().toString(36).slice(2)}@techstore.test`;

jest.setTimeout(30_000);

describe('Password reset (e2e)', () => {
  let app: INestApplication<App>;
  const fakeEmailService = { send: jest.fn().mockResolvedValue(undefined) };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(EmailService)
      .useValue(fakeEmailService)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['health'] });
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  function extractResetUrl(): string {
    const call = fakeEmailService.send.mock.calls.at(-1);
    const html = (call?.[0] as { html: string }).html;
    const match = html.match(/href="([^"]+reset-password\?token=[^"]+)"/);
    if (!match) throw new Error('No se encontró el link de reset en el email.');
    return match[1];
  }

  it('forgot-password always returns 200, even for an email that does not exist', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'no-existe@techstore.test' })
      .expect(200);

    expect(fakeEmailService.send).not.toHaveBeenCalled();
  });

  it('full flow: register -> forgot-password -> reset-password -> old password rejected, new one works, old refresh token revoked', async () => {
    const email = uniqueEmail();
    const registerRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password: PASSWORD, name: 'Reset Flow', phone: '+51999999999' })
      .expect(201);
    const { refreshToken: oldRefreshToken } = registerRes.body as TokenPairBody;

    fakeEmailService.send.mockClear();
    await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email })
      .expect(200);

    expect(fakeEmailService.send).toHaveBeenCalledTimes(1);
    const resetUrl = extractResetUrl();
    const token = new URL(resetUrl).searchParams.get('token');

    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token, newPassword: NEW_PASSWORD })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: PASSWORD })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: NEW_PASSWORD })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldRefreshToken })
      .expect(401);
  });

  it('reset-password rejects an already-used token', async () => {
    const email = uniqueEmail();
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password: PASSWORD, name: 'Reset Reuse', phone: '+51999999999' })
      .expect(201);

    fakeEmailService.send.mockClear();
    await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email })
      .expect(200);
    const token = new URL(extractResetUrl()).searchParams.get('token');

    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token, newPassword: NEW_PASSWORD })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token, newPassword: 'AnotherOne1!' })
      .expect(401);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd backend && npx jest --config ./test/jest-e2e.json password-reset.e2e-spec`
Expected: FAIL — 404 on `/auth/forgot-password` (route doesn't exist yet).

- [ ] **Step 3: Add the DTOs**

Create `backend/src/auth/dto/forgot-password.dto.ts`:

```ts
import { IsEmail } from 'class-validator';

export class ForgotPasswordDto {
  @IsEmail()
  email: string;
}
```

Create `backend/src/auth/dto/reset-password.dto.ts`:

```ts
import { IsNotEmpty, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @IsNotEmpty()
  token: string;

  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres.' })
  newPassword: string;
}
```

- [ ] **Step 4: Add `updatePasswordHash` to `UsersService`**

In `backend/src/users/users.service.ts`, add this method inside the class (after `findById`):

```ts
  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    await this.userRepository.update(userId, { passwordHash });
  }
```

- [ ] **Step 5: Rewrite `auth.service.ts`**

Replace the full contents of `backend/src/auth/auth.service.ts` with:

```ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { IsNull, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { RefreshToken } from './entities/refresh-token.entity';
import { PasswordResetToken } from './entities/password-reset-token.entity';
import { UsersService } from '../users/users.service';
import { User } from '../users/entities/user.entity';
import { Role } from '../common/enums/role.enum';
import { EmailService } from '../email/email.service';
import { passwordResetEmail } from '../email/templates/password-reset';
import { welcomeEmail } from '../email/templates/welcome';
import {
  DuplicateResourceException,
  RefreshTokenReuseException,
} from '../common/exceptions/domain-exceptions';

const BCRYPT_ROUNDS = 10;
const PASSWORD_RESET_TTL_MINUTES = 30;

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  private readonly googleClient: OAuth2Client;

  constructor(
    @InjectRepository(RefreshToken)
    private readonly refreshTokenRepository: Repository<RefreshToken>,
    @InjectRepository(PasswordResetToken)
    private readonly passwordResetTokenRepository: Repository<PasswordResetToken>,
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly emailService: EmailService,
  ) {
    this.googleClient = new OAuth2Client(
      this.config.get<string>('GOOGLE_CLIENT_ID'),
    );
  }

  hashPassword(plain: string): Promise<string> {
    return bcrypt.hash(plain, BCRYPT_ROUNDS);
  }

  comparePassword(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }

  async register(input: {
    email: string;
    password: string;
    name: string;
    phone: string;
  }): Promise<TokenPair> {
    const existing = await this.usersService.findByEmail(input.email);
    if (existing) {
      throw new DuplicateResourceException('usuario con ese email');
    }
    const passwordHash = await this.hashPassword(input.password);
    // role default USER — no auto-asignable por el propio usuario (FR-013).
    const user = await this.usersService.create({
      email: input.email,
      name: input.name,
      passwordHash,
      phone: input.phone,
      role: Role.USER,
    });
    await this.sendWelcomeEmail(user);
    return this.issueTokenPair(user);
  }

  async login(email: string, password: string): Promise<TokenPair> {
    const user = await this.usersService.findByEmail(email);
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Credenciales inválidas.');
    }
    const valid = await this.comparePassword(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Credenciales inválidas.');
    }
    return this.issueTokenPair(user);
  }

  /**
   * Verifica el id_token de Google (firma + audiencia = GOOGLE_CLIENT_ID) antes de
   * confiar en el email — nunca se acepta un email/nombre sin verificar (research.md §2).
   */
  async loginWithGoogleProfile(idToken: string): Promise<TokenPair> {
    const ticket = await this.googleClient.verifyIdToken({
      idToken,
      audience: this.config.get<string>('GOOGLE_CLIENT_ID'),
    });
    const payload = ticket.getPayload();
    if (!payload?.email || !payload.email_verified) {
      throw new UnauthorizedException(
        'No se pudo verificar la cuenta de Google.',
      );
    }

    let user = await this.usersService.findByEmail(payload.email);
    if (!user) {
      // Cuenta creada solo por OAuth: sin passwordHash (data-model.md §User).
      user = await this.usersService.create({
        email: payload.email,
        name: payload.name ?? payload.email,
        passwordHash: null,
        role: Role.USER,
      });
      await this.sendWelcomeEmail(user);
    }
    return this.issueTokenPair(user);
  }

  /** research.md §2 — rotación en cada uso + detección de reuso. */
  async refresh(rawRefreshToken: string): Promise<TokenPair> {
    const tokenHash = this.hashToken(rawRefreshToken);
    const existing = await this.refreshTokenRepository.findOne({
      where: { tokenHash },
    });

    if (!existing || existing.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token inválido o expirado.');
    }

    if (existing.revokedAt) {
      // Reuso de un token ya rotado: señal de robo — revoca TODAS las sesiones del usuario.
      await this.refreshTokenRepository.update(
        { userId: existing.userId, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
      throw new RefreshTokenReuseException();
    }

    const user = await this.usersService.findById(existing.userId);
    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado.');
    }

    await this.refreshTokenRepository.update(existing.id, {
      revokedAt: new Date(),
    });
    return this.issueTokenPair(user);
  }

  async logout(rawRefreshToken: string): Promise<void> {
    const tokenHash = this.hashToken(rawRefreshToken);
    await this.refreshTokenRepository.update(
      { tokenHash },
      { revokedAt: new Date() },
    );
  }

  /**
   * Nunca revela si el email existe — siempre resuelve igual (sin importar
   * el resultado interno), para no habilitar enumeración de cuentas.
   */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.usersService.findByEmail(email);
    if (!user) {
      return;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(
      Date.now() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000,
    );
    await this.passwordResetTokenRepository.save(
      this.passwordResetTokenRepository.create({
        userId: user.id,
        tokenHash,
        expiresAt,
        usedAt: null,
      }),
    );

    const frontendUrl =
      this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000';
    const resetUrl = `${frontendUrl}/reset-password?token=${rawToken}`;
    await this.emailService.send({
      to: user.email,
      ...passwordResetEmail({ resetUrl }),
    });
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const tokenHash = this.hashToken(token);
    const record = await this.passwordResetTokenRepository.findOne({
      where: { tokenHash },
    });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new UnauthorizedException('Enlace inválido o expirado.');
    }

    const passwordHash = await this.hashPassword(newPassword);
    await this.usersService.updatePasswordHash(record.userId, passwordHash);
    await this.passwordResetTokenRepository.update(record.id, {
      usedAt: new Date(),
    });
    // Mismo criterio que la detección de reuso en refresh(): un cambio de
    // contraseña cierra todas las sesiones existentes.
    await this.refreshTokenRepository.update(
      { userId: record.userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  private async sendWelcomeEmail(user: User): Promise<void> {
    const frontendUrl =
      this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000';
    await this.emailService.send({
      to: user.email,
      ...welcomeEmail({ customerName: user.name, catalogUrl: `${frontendUrl}/` }),
    });
  }

  private async issueTokenPair(user: User): Promise<TokenPair> {
    const accessToken = this.jwtService.sign({ sub: user.id, role: user.role });

    const rawRefreshToken = crypto.randomBytes(48).toString('hex');
    const tokenHash = this.hashToken(rawRefreshToken);
    const ttlDays = this.config.get<number>('REFRESH_TOKEN_TTL_DAYS') ?? 7;
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

    const refreshTokenEntity = this.refreshTokenRepository.create({
      userId: user.id,
      tokenHash,
      expiresAt,
      revokedAt: null,
    });
    await this.refreshTokenRepository.save(refreshTokenEntity);

    return { accessToken, refreshToken: rawRefreshToken };
  }

  /**
   * sha256 (determinístico), no bcrypt: el token ya es alta entropía
   * (crypto.randomBytes), no hay riesgo de fuerza bruta offline como con
   * contraseñas — y necesitamos poder buscarlo por hash con un WHERE directo.
   * Reutilizado por refresh tokens y por password-reset tokens.
   */
  private hashToken(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex');
  }
}
```

- [ ] **Step 6: Add the two endpoints to `auth.controller.ts`**

In `backend/src/auth/auth.controller.ts`, add these imports:

```ts
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
```

And add these two methods inside `AuthController`, after `logout`:

```ts
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<void> {
    await this.authService.forgotPassword(dto.email);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    await this.authService.resetPassword(dto.token, dto.newPassword);
  }
```

- [ ] **Step 7: Wire `AuthModule`**

Replace `backend/src/auth/auth.module.ts` with:

```ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RefreshToken } from './entities/refresh-token.entity';
import { PasswordResetToken } from './entities/password-reset-token.entity';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { UsersModule } from '../users/users.module';
import { CommonModule } from '../common/common.module';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([RefreshToken, PasswordResetToken]),
    UsersModule,
    CommonModule,
    EmailModule,
  ],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
```

- [ ] **Step 8: Run the e2e test to verify it passes**

Run: `cd backend && npx jest --config ./test/jest-e2e.json password-reset.e2e-spec`
Expected: PASS, 3/3

- [ ] **Step 9: Run the full backend test suite (unit + e2e) to check for regressions**

Run: `cd backend && npx jest --no-coverage && npx jest --config ./test/jest-e2e.json`
Expected: all suites PASS — in particular `auth.e2e-spec.ts`, which registers users the same way, must be unaffected by the new `sendWelcomeEmail` call (it goes through the real `EmailService`, which no-ops under `NODE_ENV=test`).

- [ ] **Step 10: Commit**

```bash
cd backend && git add src/auth/ src/users/users.service.ts test/password-reset.e2e-spec.ts
git commit -m "feat(auth): add forgot/reset password + welcome email on registration"
```

---

### Task 5: Order confirmation email

**Files:**
- Modify: `backend/src/payments/payments.service.ts`
- Modify: `backend/src/payments/payments.module.ts`

**Interfaces:**
- Consumes: `EmailService.send` (Task 1), `orderConfirmationEmail` (Task 2), `UsersService.findById` (existing).
- Produces: nothing new consumed elsewhere — this is a leaf trigger.

- [ ] **Step 1: Add the email send after a successful, non-duplicate confirmation**

In `backend/src/payments/payments.service.ts`:

Add these imports at the top:

```ts
import { UsersService } from '../users/users.service';
import { EmailService } from '../email/email.service';
import { orderConfirmationEmail } from '../email/templates/order-confirmation';
```

Change the constructor to:

```ts
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly redis: RedisService,
    private readonly recommendations: RecommendationsService,
    private readonly usersService: UsersService,
    private readonly emailService: EmailService,
    private readonly config: ConfigService,
  ) {}
```

(Add `import { ConfigService } from '@nestjs/config';` to the imports too.)

Leave the transaction body (including the `orderItemRepo` loop) exactly as it is today — don't touch it. The email needs product names, which requires a join (`productVariant.product`) that the transaction's plain inserts don't have in memory, so re-query after commit instead of threading data out of the transaction.

Immediately after the whole `try { ... } catch (error) { ... } finally { ... }` block (i.e. after its closing `}`, still inside `confirmCheckoutSession`, before the method's own closing `}`), add:

```ts

    const user = await this.usersService.findById(userId);
    if (user) {
      const itemsWithNames = await this.dataSource.getRepository(OrderItem).find({
        where: { orderId: order.id },
        relations: { productVariant: { product: true } },
      });
      const frontendUrl =
        this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000';
      await this.emailService.send({
        to: user.email,
        ...orderConfirmationEmail({
          customerName: user.name,
          orderId: order.id,
          items: itemsWithNames.map((item) => ({
            name: item.productVariant.product.name,
            quantity: item.quantity,
            unitPriceCents: item.unitPriceCents,
          })),
          deliveryFeeCents: order.deliveryFeeCents,
          discountCents: order.discountCents,
          totalCents: order.totalCents,
          deliveryAddress: order.deliveryFormattedAddress,
          orderUrl: `${frontendUrl}/orders`,
        }),
      });
    }
```

This reads `order` and `userId`, which are already in scope from earlier in the method (`const order = await queryRunner.manager.getRepository(Order).save({...})` and `const userId = metadata.userId;`). Because this code sits after the `try/catch/finally`, it only runs on the happy path — the early `return` inside `catch` for a duplicate webhook replay skips it, and a rethrown non-duplicate error also skips it (the error propagates out of the method first, so the lines below never execute).

- [ ] **Step 2: Wire `PaymentsModule`**

In `backend/src/payments/payments.module.ts`, add:

```ts
import { UsersModule } from '../users/users.module';
import { EmailModule } from '../email/email.module';
```

and add `UsersModule, EmailModule` to the `imports` array (alongside the existing `TypeOrmModule.forFeature(...)` and `RecommendationsModule`).

- [ ] **Step 3: Run the existing checkout e2e suite to verify no regressions**

Run: `cd backend && npx jest --config ./test/jest-e2e.json checkout.e2e-spec`
Expected: PASS — unaffected, since `EmailService.send` no-ops under `NODE_ENV=test`.

- [ ] **Step 4: Commit**

```bash
cd backend && git add src/payments/payments.service.ts src/payments/payments.module.ts
git commit -m "feat(payments): send order confirmation email on checkout"
```

---

### Task 6: Delivery status emails

**Files:**
- Modify: `backend/src/orders/orders.service.ts`
- Modify: `backend/src/orders/orders.module.ts`

**Interfaces:**
- Consumes: `EmailService.send` (Task 1), `deliveryStatusEmail` (Task 2).

- [ ] **Step 1: Add the email send to `updateStatus`**

In `backend/src/orders/orders.service.ts`, add these imports:

```ts
import { EmailService } from '../email/email.service';
import { deliveryStatusEmail } from '../email/templates/delivery-status';
import { ConfigService } from '@nestjs/config';
```

The current constructor (do not remove any of this — only add the two new parameters at the end) is:

```ts
  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepository: Repository<OrderItem>,
    private readonly usersService: UsersService,
  ) {}
```

Change it to:

```ts
  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepository: Repository<OrderItem>,
    private readonly usersService: UsersService,
    private readonly emailService: EmailService,
    private readonly config: ConfigService,
  ) {}
```

Then, in `updateStatus`, right after `await this.orderRepository.save(order);` (the line that persists `order.status = dto.status;`) and before `const items = await this.orderItemRepository.find(...)`, add:

```ts
    if (
      dto.status === OrderStatus.OUT_FOR_DELIVERY ||
      dto.status === OrderStatus.DELIVERED
    ) {
      const customer = order.user;
      if (customer) {
        const frontendUrl =
          this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000';
        await this.emailService.send({
          to: customer.email,
          ...deliveryStatusEmail({
            orderId: order.id,
            variant: dto.status,
            trackingUrl: `${frontendUrl}/orders`,
          }),
        });
      }
    }
```

`order.user` is already populated — `updateStatus` loads the order with `relations: { pickupLocation: true, user: true }` a few lines above.

- [ ] **Step 2: Wire `OrdersModule`**

In `backend/src/orders/orders.module.ts`, add:

```ts
import { EmailModule } from '../email/email.module';
```

and add `EmailModule` to the `imports` array.

- [ ] **Step 3: Run the existing delivery e2e suite to verify no regressions**

Run: `cd backend && npx jest --config ./test/jest-e2e.json delivery.e2e-spec`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
cd backend && git add src/orders/orders.service.ts src/orders/orders.module.ts
git commit -m "feat(orders): send delivery-status email on OUT_FOR_DELIVERY/DELIVERED"
```

---

### Task 7: Full regression pass + manual sandbox smoke test

**Files:** none (verification only).

- [ ] **Step 1: Run the full backend suite**

Run: `cd backend && npx jest --no-coverage && npx jest --config ./test/jest-e2e.json`
Expected: every suite PASS (unit + all 10 e2e files, including the new `password-reset.e2e-spec.ts`).

- [ ] **Step 2: Type-check**

Run: `cd backend && npx tsc --noEmit -p tsconfig.json`
Expected: no errors.

- [ ] **Step 3: Manual sandbox send (requires a real Resend API key)**

1. Get a free API key at https://resend.com/api-keys.
2. Set `RESEND_API_KEY=re_...` in `backend/.env` (`NODE_ENV=development`, not `test`, so the real send path runs).
3. Note Resend's sandbox restriction: with the default `onboarding@resend.dev` sender and no verified domain, delivery only works to the email address of the Resend account owner. Log in to the dashboard and confirm that's the address being used for this manual test.
4. Start the backend (`npm run start:dev`) and trigger one flow end-to-end, e.g. `POST /api/v1/auth/forgot-password` with that address, then check the inbox.
5. Revert or leave `RESEND_API_KEY` set per the user's preference — it's optional/soft-defaulted, so leaving it unset is safe too.

- [ ] **Step 4: Update root CLAUDE.md or backend README if either documents required env vars**

Search: `grep -rn "RESEND\|STRIPE_SECRET_KEY" --include=*.md .` from the repo root. If a docs file enumerates backend env vars, add the 3 new ones there with a one-line note matching `.env.example`. If no such file exists, skip this step.
