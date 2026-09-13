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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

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
          className="cursor-pointer rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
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
        <span className="text-xs text-muted-foreground">
          La posición 0 es la foto principal.
        </span>
      </div>

      {error && <p className="mt-2 text-sm text-destructive">{error}</p>}

      {sorted.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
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
                className="w-28 shrink-0 rounded-lg border border-border p-2"
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-md bg-muted">
                  <Image src={image.url} alt="" fill sizes="112px" className="object-cover" />
                </div>
                <p className="mt-1 text-center font-mono text-[10px] text-muted-foreground">
                  Posición {image.position}
                </p>
                <div className="mt-1 flex items-center justify-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleMove(index, -1)}
                    disabled={isBusy || index === 0}
                    aria-label="Mover antes"
                    className="rounded-md border border-input px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(index, 1)}
                    disabled={isBusy || index === sorted.length - 1}
                    aria-label="Mover después"
                    className="rounded-md border border-input px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted disabled:opacity-30"
                  >
                    ↓
                  </button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label="Eliminar imagen"
                        className="rounded-md border border-destructive/40 px-1.5 py-0.5 text-xs text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-30"
                      >
                        ✕
                      </button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar esta imagen?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Se quitará la foto del producto. Esta acción no se puede deshacer.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                          variant="destructive"
                          onClick={() => void handleDelete(image.id)}
                        >
                          Eliminar imagen
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
