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
