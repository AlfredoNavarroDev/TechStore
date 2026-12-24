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
  private readonly enabled: boolean;

  constructor(private readonly config: ConfigService) {
    this.isTestEnv = this.config.get<string>('NODE_ENV') === 'test';
    const apiKey = this.config.get<string>('RESEND_API_KEY')?.trim();
    this.from =
      this.config.get<string>('EMAIL_FROM')?.trim() ||
      'TechStore <onboarding@resend.dev>';
    this.enabled = !this.isTestEnv && !!apiKey;
    this.resend = new Resend(apiKey || 're_not_configured');
  }

  async send(input: SendEmailInput): Promise<void> {
    if (!this.enabled) {
      this.logger.debug(
        `[disabled] Email suprimido: ${input.subject} -> ${input.to}`,
      );
      return;
    }
    try {
      const result = await this.resend.emails.send({
        from: this.from,
        to: input.to,
        subject: input.subject,
        html: input.html,
      });
      if (result.error) {
        this.logger.error(
          `Fallo al enviar email a ${input.to} (${input.subject})`,
          result.error.message,
        );
      }
    } catch (error) {
      this.logger.error(
        `Fallo al enviar email a ${input.to} (${input.subject})`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
