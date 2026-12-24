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

export function deliveryStatusEmail(data: DeliveryStatusData): {
  subject: string;
  html: string;
} {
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
