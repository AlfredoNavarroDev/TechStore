import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Product } from './entities/product.entity';
import { ProductImage } from './entities/product-image.entity';
import {
  PresignedUpload,
  RemoteStorageService,
} from './remote-storage.service';

export interface ReorderItemInput {
  imageId: string;
  position: number;
}

// Shape de respuesta deliberadamente SIN un campo `id` de nivel superior: el
// AuditInterceptor global usa `body.id ?? request.params.id` para resolver
// `entityId` (audit/audit.interceptor.ts). @Audited('Product') en este
// controller loguea contra el Product padre, no contra la imagen — si esta
// respuesta expusiera `id` = id de la imagen, el audit log quedaría
// apuntando a la entidad equivocada. `imageId` evita la colisión.
export interface ProductImageResponse {
  imageId: string;
  productId: string;
  url: string;
  position: number;
  createdAt: Date;
}

@Injectable()
export class ProductImagesService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(ProductImage)
    private readonly productImageRepository: Repository<ProductImage>,
    private readonly remoteStorage: RemoteStorageService,
  ) {}

  private async assertProductExists(productId: string): Promise<void> {
    const exists = await this.productRepository.exists({
      where: { id: productId },
    });
    if (!exists) {
      throw new NotFoundException('Producto no encontrado');
    }
  }

  // T069A — genera la URL PUT firmada. No persiste nada todavía: solo cuando
  // el frontend confirma (POST /images) se crea el ProductImage.
  async presign(
    productId: string,
    fileName: string,
    contentType: string,
  ): Promise<PresignedUpload> {
    await this.assertProductExists(productId);
    return this.remoteStorage.createPresignedUpload(
      productId,
      fileName,
      contentType,
    );
  }

  // T069B — confirma la subida ya hecha contra R2 y persiste el ProductImage.
  async create(
    productId: string,
    url: string,
    position?: number,
  ): Promise<ProductImageResponse> {
    await this.assertProductExists(productId);
    const image = this.productImageRepository.create({
      productId,
      url,
      position: position ?? 0,
    });
    const saved = await this.productImageRepository.save(image);
    return {
      imageId: saved.id,
      productId: saved.productId,
      url: saved.url,
      position: saved.position,
      createdAt: saved.createdAt,
    };
  }

  // T069B — borra el registro y (best-effort) el objeto en R2.
  async remove(
    productId: string,
    imageId: string,
  ): Promise<{ imageId: string; productId: string }> {
    const image = await this.productImageRepository.findOne({
      where: { id: imageId, productId },
    });
    if (!image) {
      throw new NotFoundException('Imagen no encontrada');
    }

    const key = this.remoteStorage.extractKeyFromUrl(image.url);
    await this.productImageRepository.remove(image);

    if (key) {
      // El registro ya se borró — un fallo transitorio de R2 acá no debe
      // bloquear al admin; el objeto huérfano se puede limpiar aparte.
      await this.remoteStorage.deleteObject(key).catch(() => undefined);
    }

    return { imageId, productId };
  }

  // T069B — reordena en lote; `position = 0` define la imagen principal.
  async reorder(
    productId: string,
    items: ReorderItemInput[],
  ): Promise<{ imageId: string; position: number }[]> {
    await this.assertProductExists(productId);

    const ids = items.map((item) => item.imageId);
    const images = await this.productImageRepository.find({
      where: { productId, id: In(ids) },
    });
    if (images.length !== ids.length) {
      throw new NotFoundException(
        'Una o más imágenes no pertenecen a este producto',
      );
    }

    const positionByImageId = new Map(
      items.map((item) => [item.imageId, item.position]),
    );
    for (const image of images) {
      image.position = positionByImageId.get(image.id) ?? image.position;
    }
    await this.productImageRepository.save(images);

    return images
      .sort((a, b) => a.position - b.position)
      .map((image) => ({ imageId: image.id, position: image.position }));
  }
}
