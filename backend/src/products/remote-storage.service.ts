import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import * as crypto from 'crypto';

const PRESIGNED_PUT_EXPIRY_SECONDS = 300; // 5 min — solo dura lo que tarda el PUT del browser.

export interface PresignedUpload {
  uploadUrl: string;
  publicUrl: string;
  key: string;
}

/**
 * T069A — wrapper fino de @aws-sdk/client-s3 contra Cloudflare R2 (endpoint
 * S3-compatible). El binario de la imagen NUNCA pasa por NestJS: este service
 * solo firma la URL de PUT que el browser usa para subir directo al bucket
 * (contracts/api.md §Imágenes de producto, data-model.md §ProductImage).
 */
@Injectable()
export class RemoteStorageService {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicUrlBase: string | undefined;

  constructor(private readonly config: ConfigService) {
    const accountId = this.config.getOrThrow<string>('R2_ACCOUNT_ID');
    this.bucket = this.config.getOrThrow<string>('R2_BUCKET');
    // Optional en env.validation.ts — sin él no se puede construir la URL pública
    // final, pero no debe tumbar el boot de la app (solo falla al usarse).
    this.publicUrlBase = this.config.get<string>('R2_PUBLIC_URL') || undefined;

    this.client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: this.config.getOrThrow<string>('R2_ACCESS_KEY_ID'),
        secretAccessKey: this.config.getOrThrow<string>('R2_SECRET_ACCESS_KEY'),
      },
    });
  }

  /**
   * Genera una key única bajo `products/<productId>/...` + URL PUT firmada.
   * El `contentType` pasado acá debe matchear exacto el header Content-Type
   * que el browser use en el PUT, o R2 rechaza la firma (SignatureDoesNotMatch).
   */
  async createPresignedUpload(
    productId: string,
    fileName: string,
    contentType: string,
  ): Promise<PresignedUpload> {
    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `products/${productId}/${crypto.randomUUID()}-${safeName}`;

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });

    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: PRESIGNED_PUT_EXPIRY_SECONDS,
    });

    return { uploadUrl, publicUrl: this.buildPublicUrl(key), key };
  }

  /** Borra el objeto de R2 — usado al eliminar un `ProductImage`. */
  async deleteObject(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }

  buildPublicUrl(key: string): string {
    if (!this.publicUrlBase) {
      throw new InternalServerErrorException(
        'R2_PUBLIC_URL no está configurado — no se puede generar la URL pública de la imagen',
      );
    }
    return `${this.publicUrlBase.replace(/\/+$/, '')}/${key}`;
  }

  /** Inverso de `buildPublicUrl` — recupera la key de R2 a partir de la URL pública guardada. */
  extractKeyFromUrl(url: string): string | null {
    if (!this.publicUrlBase) return null;
    const base = this.publicUrlBase.replace(/\/+$/, '');
    if (!url.startsWith(`${base}/`)) return null;
    return url.slice(base.length + 1);
  }
}
