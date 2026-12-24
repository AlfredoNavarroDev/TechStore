import { emailShell, ctaButton, escapeHtml } from './shared';

export interface WelcomeData {
  customerName: string;
  catalogUrl: string;
}

export function welcomeEmail(data: WelcomeData): {
  subject: string;
  html: string;
} {
  const firstName = escapeHtml(
    data.customerName.split(' ')[0] || data.customerName,
  );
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
