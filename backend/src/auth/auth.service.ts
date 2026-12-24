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
    this.sendWelcomeEmail(user);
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
      this.sendWelcomeEmail(user);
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

    const frontendUrl = this.config.get<string>('FRONTEND_URL')!;
    const resetUrl = `${frontendUrl}/reset-password?token=${rawToken}`;
    // No se espera el envío: EmailService.send() nunca rechaza (ver su
    // comentario de clase), así que await acá solo agrega latencia — y en
    // este endpoint específico esa latencia es un timing oracle: permitiría
    // distinguir "el email existe" (espera el round-trip HTTPS a Resend) de
    // "no existe" (responde tras un solo SELECT) aunque el body/status sean
    // idénticos, rompiendo la propiedad de no-enumeración de este endpoint.
    void this.emailService.send({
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

    // Orden deliberado: consumir el token y revocar sesiones ANTES de escribir
    // el nuevo hash. Si el último paso (updatePasswordHash) falla, el token ya
    // quedó inutilizado y las sesiones viejas ya quedaron revocadas — molesto
    // (el usuario debe pedir otro reset) pero nunca inseguro. Si fallara un
    // paso anterior, nada se habría modificado todavía.
    await this.passwordResetTokenRepository.update(record.id, {
      usedAt: new Date(),
    });
    // Mismo criterio que la detección de reuso en refresh(): un cambio de
    // contraseña cierra todas las sesiones existentes.
    await this.refreshTokenRepository.update(
      { userId: record.userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    const passwordHash = await this.hashPassword(newPassword);
    await this.usersService.updatePasswordHash(record.userId, passwordHash);
  }

  private sendWelcomeEmail(user: User): void {
    const frontendUrl = this.config.get<string>('FRONTEND_URL')!;
    // Fire-and-forget, igual que en forgotPassword — send() nunca rechaza.
    void this.emailService.send({
      to: user.email,
      ...welcomeEmail({
        customerName: user.name,
        catalogUrl: `${frontendUrl}/`,
      }),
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
