import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { EmailService, SendEmailInput } from '../src/email/email.service';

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
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  function extractResetUrl(): string {
    const calls = fakeEmailService.send.mock.calls as [SendEmailInput][];
    const call = calls.at(-1);
    const html = call?.[0].html ?? '';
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
      .send({
        email,
        password: PASSWORD,
        name: 'Reset Flow',
        phone: '+51999999999',
      })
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

  it('reset-password rejects a non-string token with 400, not 500', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token: 123, newPassword: 'whatever1' })
      .expect(400);
  });

  it('reset-password rejects an already-used token', async () => {
    const email = uniqueEmail();
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email,
        password: PASSWORD,
        name: 'Reset Reuse',
        phone: '+51999999999',
      })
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
