import Image from "next/image";
import Link from "next/link";
import type { SearchProductsResult } from "@/lib/tools";
import { ToolError } from "@/components/chat/tool-states";

export function ProductResults({ result }: { result: SearchProductsResult }) {
  if (!result.ok) return <ToolError message={result.error} />;

  if (result.products.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No products matched that search.
      </p>
    );
  }

  return (
    <ul
      aria-label="Product search results"
      className="grid grid-cols-2 gap-2"
    >
      {result.products.map((product) => (
        <li key={product.id}>
          <Link
            href={`/products/${product.id}`}
            className="group block overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-foreground/20 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <div className="relative aspect-square bg-secondary">
              {product.image && (
                <Image
                  src={product.image}
                  alt={product.name}
                  fill
                  sizes="160px"
                  className="object-cover"
                />
              )}
            </div>
            <div className="p-2">
              <p className="line-clamp-2 text-xs font-medium">{product.name}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {product.priceFormatted}
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
