"use client";

import Image from "next/image";
import { useState } from "react";
import { Package } from "lucide-react";

/** Product thumbnail with a graceful fallback when the image 404s or fails to load. */
export function ProductThumb({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className="flex h-full w-full items-center justify-center text-muted-foreground"
      >
        <Package className="size-10 opacity-40" aria-hidden="true" />
      </div>
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      width={400}
      height={400}
      className="h-full w-full object-contain transition-transform duration-300 ease-out motion-safe:group-hover:scale-105"
      onError={() => setFailed(true)}
    />
  );
}
