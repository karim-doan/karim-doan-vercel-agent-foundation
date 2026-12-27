import { tool } from "ai";
import { z } from "zod";
import {
  type BackOfficeResult,
  datasetFailure,
  limitNotes,
  toDataset,
} from "./admin-dataset";
import {
  getBackOfficeReturns,
  getBackOfficeSales,
  getBackOfficeStock,
  getBackOfficeSupportTickets,
} from "./api";
import { formatPrice } from "./format";

const PREVIEW_ROWS = 25;
const MAX_RECORDS = 500;
const RETURNS_CURRENCY = "USD";

const dateSchema = z
  .union([z.iso.date(), z.iso.datetime()])
  .describe("YYYY-MM-DD or ISO 8601 datetime");

const dateRangeShape = {
  from: dateSchema.optional(),
  to: dateSchema.optional(),
};

const limitSchema = z.number().int().min(1).max(MAX_RECORDS).optional();

const ticketsSchema = z.object({
  ...dateRangeShape,
  status: z.enum(["open", "pending", "resolved", "closed"]).optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  category: z
    .enum([
      "shipping",
      "returns",
      "product_quality",
      "sizing",
      "billing",
      "payment",
      "account",
      "other",
    ])
    .optional(),
  assignee: z.string().trim().min(1).max(50).optional(),
  limit: limitSchema,
});

const returnsSchema = z.object({
  ...dateRangeShape,
  status: z.enum(["pending", "processing", "completed"]).optional(),
  decision: z.enum(["approved", "rejected", "needs_info"]).optional(),
  limit: limitSchema,
});

const stockSchema = z.object({
  productIds: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  lowStock: z.boolean().optional().describe("Only products with 1-5 units"),
  inStock: z.boolean().optional().describe("false lists sold-out products"),
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).max(200).optional(),
});

const salesSchema = z.object({
  ...dateRangeShape,
  productId: z.string().trim().min(1).max(100).optional(),
});

async function getSupportTicketsStep(
  input: z.infer<typeof ticketsSchema>,
  callId: string,
): Promise<BackOfficeResult> {
  "use step";
  const limit = input.limit ?? MAX_RECORDS;
  try {
    const { data, meta } = await getBackOfficeSupportTickets({
      ...input,
      limit,
    });
    const rows = data.map(({ customerEmail: _, ...ticket }) => ticket);
    return await toDataset(
      `tickets-${callId}.json`,
      rows,
      meta,
      rows.slice(0, PREVIEW_ROWS),
      limitNotes(rows.length, limit),
    );
  } catch (error) {
    return datasetFailure(error);
  }
}

async function getReturnsHistoryStep(
  input: z.infer<typeof returnsSchema>,
  callId: string,
): Promise<BackOfficeResult> {
  "use step";
  const limit = input.limit ?? MAX_RECORDS;
  try {
    const { data, meta } = await getBackOfficeReturns({ ...input, limit });
    const preview = data.slice(0, PREVIEW_ROWS).map((entry) => ({
      id: entry.id,
      orderId: entry.orderId,
      items: entry.items,
      reason: entry.reason,
      status: entry.status,
      decision: entry.decision,
      refundFormatted:
        entry.refundAmount === null
          ? null
          : formatPrice(entry.refundAmount, RETURNS_CURRENCY),
      order: entry.order ?? null,
      createdAt: entry.createdAt,
    }));
    return await toDataset(
      `returns-${callId}.json`,
      data,
      meta,
      preview,
      [
        `Money is in cents (${RETURNS_CURRENCY} assumed).`,
        ...limitNotes(data.length, limit),
      ],
    );
  } catch (error) {
    return datasetFailure(error);
  }
}

async function getInventoryStockStep(
  input: z.infer<typeof stockSchema>,
  callId: string,
): Promise<BackOfficeResult> {
  "use step";
  try {
    const { data, meta } = await getBackOfficeStock({
      ...input,
      limit: input.limit ?? 200,
    });
    const notes = meta.pagination.hasNextPage
      ? [`More results exist: request page ${meta.pagination.page + 1}.`]
      : [];
    return await toDataset(
      `stock-${callId}.json`,
      data,
      meta,
      data.slice(0, PREVIEW_ROWS).map((entry) => ({
        productId: entry.productId,
        name: entry.product.name,
        stock: entry.stock,
        inStock: entry.inStock,
        lowStock: entry.lowStock,
      })),
      notes,
    );
  } catch (error) {
    return datasetFailure(error);
  }
}

async function getSalesAnalyticsStep(
  input: z.infer<typeof salesSchema>,
  callId: string,
): Promise<BackOfficeResult> {
  "use step";
  try {
    const { data, meta } = await getBackOfficeSales(input);
    return await toDataset(
      `sales-${callId}.json`,
      data,
      {
        ...meta,
        totals: {
          ...meta.totals,
          revenueFormatted: formatPrice(meta.totals.revenue, meta.currency),
        },
      },
      data.slice(0, PREVIEW_ROWS).map((row) => ({
        productId: row.productId,
        name: row.product.name,
        unitsSold: row.unitsSold,
        ordersCount: row.ordersCount,
        revenueFormatted: formatPrice(row.revenue, row.currency),
      })),
      ["Money in the file is in cents."],
    );
  } catch (error) {
    return datasetFailure(error);
  }
}

export const adminDataTools = {
  getSupportTickets: tool({
    description:
      "Read support tickets. Defaults to the last 30 days. Read-only.",
    inputSchema: ticketsSchema,
    execute: (input, { toolCallId }) =>
      getSupportTicketsStep(input, toolCallId),
  }),
  getReturnsHistory: tool({
    description:
      "Read historical returns with items, decision, refund and order. Defaults to the last 30 days. Read-only.",
    inputSchema: returnsSchema,
    execute: (input, { toolCallId }) =>
      getReturnsHistoryStep(input, toolCallId),
  }),
  getInventoryStock: tool({
    description: "Read current stock levels, paginated. Read-only.",
    inputSchema: stockSchema,
    execute: (input, { toolCallId }) =>
      getInventoryStockStep(input, toolCallId),
  }),
  getSalesAnalytics: tool({
    description:
      "Read units sold, order counts and revenue per product for a date range (default last 30 days). Read-only.",
    inputSchema: salesSchema,
    execute: (input, { toolCallId }) =>
      getSalesAnalyticsStep(input, toolCallId),
  }),
};
