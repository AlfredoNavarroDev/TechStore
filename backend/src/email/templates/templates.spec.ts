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

  it('orderConfirmationEmail renders Subtotal, Envío and Descuento rows so the numbers visibly add up', () => {
    const { html } = orderConfirmationEmail({
      customerName: 'Carlos Mendoza',
      orderId: 'a1b2c3d4-0000-0000-0000-000000000000',
      items: [{ name: 'Mouse Pro', quantity: 2, unitPriceCents: 12900 }],
      deliveryFeeCents: 1500,
      discountCents: 500,
      totalCents: 26800, // 258.00 subtotal + 15.00 envío - 5.00 descuento
      deliveryAddress: 'Av. Larco 1045, Miraflores',
      orderUrl: 'https://techstore.test/orders',
    });

    expect(html).toContain('Subtotal');
    expect(html).toContain('S/ 258.00'); // subtotal (12900 * 2 / 100)
    expect(html).toContain('Envío');
    expect(html).toContain('S/ 15.00'); // deliveryFeeCents
    expect(html).toContain('Descuento');
    expect(html).toContain('-S/ 5.00'); // discountCents, shown as a deduction
    expect(html).toContain('S/ 268.00'); // total: 258 + 15 - 5 = 268, visibly consistent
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
    expect(html).toContain(
      'https://techstore.test/reset-password?token=raw-token',
    );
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
