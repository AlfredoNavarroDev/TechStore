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
      <div className="liquid-glass flex aspect-[4/3] w-full items-center justify-center rounded-xl border border-border/80 bg-card/45 text-sm text-muted-foreground">
        Sin fotos disponibles
      </div>
    );
  }

  const active = images[selectedIndex] ?? images[0];

  return (
    <div className="flex flex-col gap-3">
      <div className="liquid-glass relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-border/80 bg-card/45">
        <Image
          src={active.url}
          alt={productName}
          fill
          priority
          sizes="(min-width: 1024px) 55vw, 100vw"
          className="object-cover"
        />
      </div>

      {images.length > 1 && (
        <div className="grid grid-cols-4 gap-2">
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setSelectedIndex(index)}
              aria-label={`Ver foto ${index + 1} de ${productName}`}
              aria-current={index === selectedIndex}
              className={`relative aspect-[4/3] overflow-hidden rounded-lg border-2 transition-colors ${
                index === selectedIndex
                  ? "border-primary"
                  : "border-border/80 hover:border-primary"
              }`}
            >
              <Image
                src={image.url}
                alt=""
                fill
                sizes="(min-width: 1024px) 14vw, 25vw"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
