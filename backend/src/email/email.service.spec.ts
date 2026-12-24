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

  it('does not throw when RESEND_API_KEY is an empty string (ships that way in .env.example), and send() no-ops', async () => {
    const config = buildConfig({
      NODE_ENV: 'development',
      RESEND_API_KEY: '',
      EMAIL_FROM: 'TechStore <onboarding@resend.dev>',
    });

    let service: EmailService;
    expect(() => {
      service = new EmailService(config);
    }).not.toThrow();

    await service!.send({ to: 'a@b.com', subject: 's', html: '<p>x</p>' });

    expect(mockSend).not.toHaveBeenCalled();
  });

  it('does not throw when RESEND_API_KEY is missing entirely, and send() no-ops', async () => {
    const config = buildConfig({
      NODE_ENV: 'development',
      EMAIL_FROM: 'TechStore <onboarding@resend.dev>',
    });

    let service: EmailService;
    expect(() => {
      service = new EmailService(config);
    }).not.toThrow();

    await service!.send({ to: 'a@b.com', subject: 's', html: '<p>x</p>' });

    expect(mockSend).not.toHaveBeenCalled();
  });

  it('logs Resend API-level errors (domain not verified, etc)', async () => {
    mockSend.mockResolvedValue({
      data: null,
      error: { message: 'domain not verified' },
    });
    const config = buildConfig({
      NODE_ENV: 'development',
      RESEND_API_KEY: 're_test',
      EMAIL_FROM: 'TechStore <onboarding@resend.dev>',
    });
    const service = new EmailService(config);
    const errorSpy = jest.spyOn(service['logger'], 'error');

    await expect(
      service.send({ to: 'a@b.com', subject: 's', html: '<p>x</p>' }),
    ).resolves.toBeUndefined();

    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Fallo al enviar email'),
      'domain not verified',
    );
    errorSpy.mockRestore();
  });
});
