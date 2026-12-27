"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import type { ProductDetailsResult } from "@/lib/tools";
import { ToolError } from "@/components/chat/tool-states";

function StockBadge({
  stock,
}: {
  stock: Extract<ProductDetailsResult, { ok: true }>["stock"];
}) {
  if (!stock) return <Badge variant="outline">Stock unavailable</Badge>;
  if (!stock.inStock) return <Badge variant="destructive">Out of stock</Badge>;
  if (stock.lowStock) {
    return <Badge variant="secondary">Only {stock.quantity} left</Badge>;
  }
  return <Badge variant="secondary">In stock</Badge>;
}

export function ProductDetails({ result }: { result: ProductDetailsResult }) {
  const [selected, setSelected] = useState(0);

  if (!result.ok) return <ToolError message={result.error} />;

  const { product, stock } = result;
  const activeImage = product.images[selected] ?? product.image;

  return (
    <article
      aria-label={product.name}
      className="overflow-hidden rounded-lg border border-border bg-card"
    >
      <div className="relative aspect-square bg-secondary">
        {activeImage && (
          <Image
            src={activeImage}
            alt={product.name}
            fill
            sizes="320px"
            className="object-cover"
          />
        )}
      </div>

      {product.images.length > 1 && (
        <ul aria-label="Product images" className="flex gap-1.5 p-2">
          {product.images.map((src, index) => (
            <li key={src}>
              <button
                type="button"
                onClick={() => setSelected(index)}
                aria-label={`Show image ${index + 1} of ${product.images.length}`}
                aria-pressed={index === selected}
                className="relative block size-11 overflow-hidden rounded-md border border-border bg-secondary aria-pressed:border-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Image src={src} alt="" fill sizes="44px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-semibold">{product.name}</h3>
          <p className="shrink-0 text-sm font-medium">{product.priceFormatted}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StockBadge stock={stock} />
          <Badge variant="outline">{product.category}</Badge>
          {product.tags.map((tag) => (
            <Badge key={tag} variant="outline">
              {tag}
            </Badge>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {product.description}
        </p>
        <Link
          href={`/products/${product.id}`}
          className="inline-block text-xs font-medium underline underline-offset-4"
        >
          View product page
        </Link>
      </div>
    </article>
  );
}
