"use client";

import { useState } from "react";
import Image from "next/image";
import type { ProductImage } from "@/lib/api-client";

// T037A — galería de imágenes: thumbnails + imagen grande, placeholder si vacía.
export function ImageGallery({
  images,
  productName,
}: {
  images: ProductImage[];
  productName: string;
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);

  if (images.length === 0) {
    return (
      <div className="flex aspect-square w-full items-center justify-center rounded-lg bg-muted text-sm text-muted-foreground">
        Sin fotos disponibles
      </div>
    );
  }

  const active = images[selectedIndex] ?? images[0];

  return (
    <div>
      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-muted">
        <Image
          src={active.url}
          alt={productName}
          fill
          priority
          sizes="(min-width: 768px) 50vw, 100vw"
          className="object-cover"
        />
      </div>

      {images.length > 1 && (
        <div className="mt-3 flex gap-2">
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setSelectedIndex(index)}
              aria-label={`Ver foto ${index + 1} de ${productName}`}
              aria-current={index === selectedIndex}
              className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-md border-2 ${
                index === selectedIndex
                  ? "border-primary"
                  : "border-transparent"
              }`}
            >
              <Image
                src={image.url}
                alt=""
                fill
                sizes="64px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
