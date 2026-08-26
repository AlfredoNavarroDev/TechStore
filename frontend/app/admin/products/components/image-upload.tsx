"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import {
  presignProductImage,
  uploadImageToR2,
  confirmProductImage,
  deleteProductImage,
  reorderProductImages,
  type ProductImage,
} from "@/lib/api-client";

// T074A — galería de imágenes de producto: presign (T069A) -> PUT directo del
// browser a R2 -> confirmar (T069B) -> thumbnails con reordenar/eliminar.
// El binario nunca pasa por nuestro backend (contracts/api.md §Imágenes de
// producto). Reordenar se resuelve con botones subir/bajar en vez de
// drag-and-drop: mismo resultado funcional, muchísima menos superficie de
// bugs cross-browser en el tiempo disponible (decisión explícita, ver tasks.md T074A).
export function ImageUpload({
  productId,
  images,
  accessToken,
  onChanged,
}: {
  productId: string;
  images: ProductImage[];
  accessToken: string;
  onChanged: () => void | Promise<void>;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [busyImageId, setBusyImageId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sorted = [...images].sort((a, b) => a.position - b.position);

  async function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setIsUploading(true);
    try {
      let nextPosition = sorted.length;
      for (const file of Array.from(fileList)) {
        const presigned = await presignProductImage(
          accessToken,
          productId,
          file.name,
          file.type,
        );
        await uploadImageToR2(presigned.uploadUrl, file);
        await confirmProductImage(accessToken, productId, presigned.publicUrl, nextPosition);
        nextPosition += 1;
      }
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo subir la imagen.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDelete(imageId: string) {
    if (!confirm("¿Eliminar esta imagen?")) return;
    setError(null);
    setBusyImageId(imageId);
    try {
      await deleteProductImage(accessToken, productId, imageId);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar la imagen.");
    } finally {
      setBusyImageId(null);
    }
  }

  async function handleMove(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sorted.length) return;

    const reordered = [...sorted];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    const items = reordered.map((image, position) => ({ imageId: image.id, position }));

    setError(null);
    setBusyImageId(moved.id);
    try {
      await reorderProductImages(accessToken, productId, items);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo reordenar las imágenes.");
    } finally {
      setBusyImageId(null);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <label
          htmlFor={`image-upload-${productId}`}
          className="cursor-pointer rounded-md border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          {isUploading ? "Subiendo..." : "Subir fotos"}
        </label>
        <input
          ref={fileInputRef}
          id={`image-upload-${productId}`}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
          multiple
          disabled={isUploading}
          onChange={(e) => handleFilesSelected(e.target.files)}
          className="hidden"
        />
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          La posición 0 es la foto principal.
        </span>
      </div>

      {error && <p className="mt-2 text-sm text-red-600 dark:text-red-500">{error}</p>}

      {sorted.length === 0 ? (
        <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
          Este producto todavía no tiene fotos.
        </p>
      ) : (
        <div className="mt-4 flex flex-wrap gap-4">
          {sorted.map((image, index) => {
            const isBusy = busyImageId === image.id;
            return (
              <div
                key={image.id}
                data-testid="product-image-thumb"
                className="w-28 shrink-0 rounded-md border border-zinc-200 p-2 dark:border-zinc-800"
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-800">
                  <Image src={image.url} alt="" fill sizes="112px" className="object-cover" />
                </div>
                <p className="mt-1 text-center text-[10px] text-zinc-500 dark:text-zinc-400">
                  Posición {image.position}
                </p>
                <div className="mt-1 flex items-center justify-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleMove(index, -1)}
                    disabled={isBusy || index === 0}
                    aria-label="Mover antes"
                    className="rounded border border-zinc-300 px-1.5 py-0.5 text-xs text-zinc-600 disabled:opacity-30 dark:border-zinc-700 dark:text-zinc-300"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(index, 1)}
                    disabled={isBusy || index === sorted.length - 1}
                    aria-label="Mover después"
                    className="rounded border border-zinc-300 px-1.5 py-0.5 text-xs text-zinc-600 disabled:opacity-30 dark:border-zinc-700 dark:text-zinc-300"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(image.id)}
                    disabled={isBusy}
                    aria-label="Eliminar imagen"
                    className="rounded border border-red-300 px-1.5 py-0.5 text-xs text-red-600 disabled:opacity-30 dark:border-red-900 dark:text-red-500"
                  >
                    ✕
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
