import {
  emailShell,
  ctaButton,
  formatOrderCode,
  formatPEN,
  escapeHtml,
} from './shared';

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

export function orderConfirmationEmail(data: OrderConfirmationData): {
  subject: string;
  html: string;
} {
  const firstName = escapeHtml(
    data.customerName.split(' ')[0] || data.customerName,
  );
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

  const subtotalCents = data.items.reduce(
    (sum, item) => sum + item.unitPriceCents * item.quantity,
    0,
  );

  const subtotalRow = `
      <tr>
        <td style="padding:14px 20px 4px;font-size:13px;color:#52525B;">Subtotal</td>
        <td style="padding:14px 20px 4px;text-align:right;font-family:'Geist Mono',monospace;font-size:13px;color:#52525B;">${formatPEN(subtotalCents)}</td>
      </tr>`;

  const deliveryFeeRow =
    data.deliveryFeeCents !== 0
      ? `
      <tr>
        <td style="padding:4px 20px 4px;font-size:13px;color:#52525B;">Envío</td>
        <td style="padding:4px 20px 4px;text-align:right;font-family:'Geist Mono',monospace;font-size:13px;color:#52525B;">${formatPEN(data.deliveryFeeCents)}</td>
      </tr>`
      : '';

  const discountRow =
    data.discountCents !== 0
      ? `
      <tr>
        <td style="padding:4px 20px 4px;font-size:13px;color:#52525B;">Descuento</td>
        <td style="padding:4px 20px 4px;text-align:right;font-family:'Geist Mono',monospace;font-size:13px;color:#52525B;">-${formatPEN(data.discountCents)}</td>
      </tr>`
      : '';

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
          ${subtotalRow}
          ${deliveryFeeRow}
          ${discountRow}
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
