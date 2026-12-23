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
