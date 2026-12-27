import { tool } from "ai";
import { z } from "zod";
import { start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import {
  getCategories,
  getOrder,
  getProductById,
  getProductStock,
  getProducts,
} from "./api";
import { formatPrice } from "./format";
import {
  type ToolFailure,
  isTransientApiError,
  toToolFailure,
} from "./tool-errors";
import type { Category, Product } from "./types";
import { returnFlow } from "./workflows/return-flow";

export interface ProductSummary {
  id: string;
  name: string;
  category: string;
  price: number;
  currency: string;
  priceFormatted: string;
  image: string | null;
}

export interface ProductDetails extends ProductSummary {
  slug: string;
  description: string;
  images: string[];
  tags: string[];
}

export interface StockSummary {
  quantity: number;
  inStock: boolean;
  lowStock: boolean;
}

export type SearchProductsResult =
  | {
      ok: true;
      products: ProductSummary[];
      page: number;
      hasMore: boolean;
      note?: string;
    }
  | ToolFailure;

export type CategoriesResult =
  | { ok: true; categories: Category[] }
  | ToolFailure;

export type ProductDetailsResult =
  | { ok: true; product: ProductDetails; stock: StockSummary | null }
  | ToolFailure;

export type ReturnOrderResult =
  | {
      ok: true;
      orderId: string;
      workflowRunId?: string;
      alreadyInProgress: boolean;
      itemCount: number;
      orderTotalFormatted: string;
    }
  | ToolFailure;

const DEFAULT_SEARCH_LIMIT = 6;

function toSummary(product: Product): ProductSummary {
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    price: product.price,
    currency: product.currency,
    priceFormatted: formatPrice(product.price, product.currency),
    image: product.images[0] ?? null,
  };
}

async function searchProductsStep(input: {
  query?: string;
  category?: string;
  page?: number;
  limit?: number;
}): Promise<SearchProductsResult> {
  "use step";
  const page = input.page ?? 1;
  const limit = input.limit ?? DEFAULT_SEARCH_LIMIT;
  try {
    const products = await getProducts({
      search: input.query || undefined,
      category: input.category?.toLowerCase() || undefined,
      page,
      limit,
    });
    return {
      ok: true,
      products: products.map(toSummary),
      page,
      hasMore: products.length === limit,
      note:
        products.length === 0
          ? "No matching products. Check valid category slugs with getAllCategories."
          : undefined,
    };
  } catch (error) {
    if (isTransientApiError(error)) throw error;
    return toToolFailure(error);
  }
}

async function getAllCategoriesStep(): Promise<CategoriesResult> {
  "use step";
  try {
    return { ok: true, categories: await getCategories() };
  } catch (error) {
    if (isTransientApiError(error)) throw error;
    return toToolFailure(error);
  }
}

async function getProductDetailsStep(input: {
  idOrSlug: string;
}): Promise<ProductDetailsResult> {
  "use step";
  try {
    const [product, stock] = await Promise.all([
      getProductById(input.idOrSlug),
      getProductStock(input.idOrSlug).catch((error: unknown) => {
        if (isTransientApiError(error)) throw error;
        return null;
      }),
    ]);
    return {
      ok: true,
      product: {
        ...toSummary(product),
        slug: product.slug,
        description: product.description,
        images: product.images,
        tags: product.tags,
      },
      stock: stock && {
        quantity: stock.stock,
        inStock: stock.inStock,
        lowStock: stock.lowStock,
      },
    };
  } catch (error) {
    if (isTransientApiError(error)) throw error;
    return toToolFailure(error, `No product matches "${input.idOrSlug}".`);
  }
}

async function returnOrderStep(input: {
  orderId: string;
  reason: string;
}): Promise<ReturnOrderResult> {
  "use step";
  let order;
  try {
    order = await getOrder(input.orderId);
  } catch (error) {
    if (isTransientApiError(error)) throw error;
    return toToolFailure(error, `Order ${input.orderId} was not found.`);
  }

  if (order.status !== "fulfilled") {
    return {
      ok: false,
      error: `Order ${order.id} is ${order.status}, so it is not eligible for a return. Only fulfilled orders can be returned.`,
    };
  }

  const summary = {
    orderId: order.id,
    itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
    orderTotalFormatted: formatPrice(order.total, order.currency),
  };

  // The hook token blocks a second return only while the first is still
  // running; the store API itself accepts duplicates.
  try {
    const run = await start(
      returnFlow,
      [
        {
          orderId: order.id,
          reason: input.reason,
          items: order.items.map(({ productId, quantity }) => ({
            productId,
            quantity,
          })),
        },
      ],
      { hook: { token: `return:${order.id}` } },
    );
    return {
      ok: true,
      ...summary,
      workflowRunId: run.runId,
      alreadyInProgress: false,
    };
  } catch (error) {
    if (HookConflictError.is(error)) {
      return {
        ok: true,
        ...summary,
        workflowRunId: error.conflictingRunId,
        alreadyInProgress: true,
      };
    }
    throw error;
  }
}

export const catalogTools = {
  searchProducts: tool({
    description:
      "Search the product catalog by text and/or category. Call with no filters to browse the full catalog. Use page to see more results.",
    inputSchema: z.object({
      query: z.string().trim().max(100).optional(),
      category: z
        .string()
        .trim()
        .max(50)
        .optional()
        .describe("A category slug returned by getAllCategories"),
      page: z.number().int().min(1).optional(),
      limit: z.number().int().min(1).max(12).optional(),
    }),
    execute: searchProductsStep,
  }),
  getAllCategories: tool({
    description:
      "List the store's current product categories with their slugs and product counts.",
    inputSchema: z.object({}),
    execute: getAllCategoriesStep,
  }),
};

export const shoppingTools = {
  ...catalogTools,
  getProductDetails: tool({
    description:
      "Get the full details of one product: description, price, images, tags and live stock.",
    inputSchema: z.object({
      idOrSlug: z.string().trim().min(1).max(100),
    }),
    execute: getProductDetailsStep,
  }),
  returnOrder: tool({
    description:
      "File a return for a fulfilled order. Looks up the order, then starts a background workflow that notifies the customer, pre-authorizes the refund and files the return. Needs the order ID and the customer's reason.",
    inputSchema: z.object({
      orderId: z.string().trim().min(1).max(50),
      reason: z.string().trim().min(3).max(500),
    }),
    execute: returnOrderStep,
  }),
};
