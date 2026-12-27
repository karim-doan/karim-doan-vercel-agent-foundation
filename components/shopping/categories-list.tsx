import Link from "next/link";
import type { CategoriesResult } from "@/lib/tools";
import { ToolError } from "@/components/chat/tool-states";

export function CategoriesList({ result }: { result: CategoriesResult }) {
  if (!result.ok) return <ToolError message={result.error} />;

  return (
    <ul aria-label="Product categories" className="flex flex-wrap gap-1.5">
      {result.categories.map((category) => (
        <li key={category.slug}>
          <Link
            href={`/search?category=${encodeURIComponent(category.slug)}`}
            className="inline-block rounded-full border border-border px-3 py-1 text-xs transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
          >
            {category.name}
            <span className="ml-1 text-muted-foreground">
              {category.productCount}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
