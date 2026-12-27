import { tool } from "ai";
import { z } from "zod";
import { ADMIN_PASSWORD } from "./admin-auth";
import {
  appendMemory,
  type CommandOutput,
  getAdminSandbox,
  runInSandbox,
  writeDataFile,
} from "./admin-sandbox";
import {
  getBackOfficeReturns,
  getBackOfficeSales,
  getBackOfficeStock,
  getBackOfficeSupportTickets,
} from "./api";
import { formatPrice } from "./format";
import {
  isTransientApiError,
  toToolFailure,
  type ToolFailure,
} from "./tool-errors";
import { catalogTools } from "./tools";

const PREVIEW_ROWS = 25;
const MAX_RECORDS = 500;
const RETURNS_CURRENCY = "USD";

export interface DatasetResult {
  ok: true;
  rowCount: number;
  meta: Record<string, unknown>;
  preview: Record<string, unknown>[];
  file: string | null;
  notes: string[];
}

export type BackOfficeResult = DatasetResult | ToolFailure;

export type BashResult =
  | ({ ok: true } & CommandOutput)
  | ({ ok: false; error: string } & Partial<CommandOutput>);

export type SaveMemoryResult = { ok: true; note: string } | ToolFailure;

/**
 * The full rows go to a sandbox file so the model computes from the data
 * itself instead of retyping numbers from a preview.
 */
async function toDataset(
  fileName: string,
  rows: object[],
  meta: object,
  preview: Record<string, unknown>[],
  notes: string[] = [],
): Promise<DatasetResult> {
  let file: string | null = null;
  try {
    file = await writeDataFile(fileName, { meta, rows });
  } catch (error) {
    console.error("[admin] could not save data to the sandbox:", error);
    notes.push("The sandbox is unavailable, so computation is not possible.");
  }
  if (rows.length > preview.length) {
    notes.push(
      `Preview shows ${preview.length} of ${rows.length} rows; compute from the file.`,
    );
  }
  return {
    ok: true,
    rowCount: rows.length,
    meta: { ...meta },
    preview,
    file,
    notes,
  };
}

function limitNotes(rowCount: number, limit: number): string[] {
  return rowCount >= limit
    ? [`Result limit of ${limit} reached, so there may be more records.`]
    : [];
}

function failure(error: unknown): ToolFailure {
  if (isTransientApiError(error)) throw error;
  return toToolFailure(error);
}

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
    return failure(error);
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
    return failure(error);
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
    return failure(error);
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
    return failure(error);
  }
}

// Connecting is its own step so it can be retried while the command cannot.
async function connectSandboxStep(): Promise<void> {
  "use step";
  await getAdminSandbox();
}

async function bashStep(command: string): Promise<BashResult> {
  "use step";
  try {
    const sandbox = await getAdminSandbox();
    const output = await runInSandbox(sandbox, command);
    return output.exitCode === 0
      ? { ok: true, ...output }
      : {
          ok: false,
          error: `The command failed or timed out (exit code ${output.exitCode}).`,
          ...output,
        };
  } catch (error) {
    console.error("[admin] sandbox command failed:", error);
    return { ok: false, error: "The sandbox could not run the command." };
  }
}
// A command may have side effects, so it is never re-run automatically.
bashStep.maxRetries = 0;

async function saveMemoryStep(note: string): Promise<SaveMemoryResult> {
  "use step";
  const secrets = [process.env.BYPASS_SECRET, ADMIN_PASSWORD];
  if (secrets.some((secret) => secret && note.includes(secret))) {
    return { ok: false, error: "Secrets cannot be saved to memory." };
  }
  const singleLine = note.replace(/\s+/g, " ");
  await appendMemory(singleLine);
  return { ok: true, note: singleLine };
}

export const adminTools = {
  ...catalogTools,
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
  bash: tool({
    description:
      "Run a bash command in an isolated sandbox without network access. node, python3 and jq are available. Use it for every calculation and join over the data files.",
    inputSchema: z.object({ command: z.string().trim().min(1).max(8_000) }),
    execute: async ({ command }) => {
      await connectSandboxStep();
      return bashStep(command);
    },
  }),
  saveMemory: tool({
    description:
      "Append one durable note (preference, correction or business context) to persistent memory for future conversations.",
    inputSchema: z.object({ note: z.string().trim().min(3).max(500) }),
    execute: ({ note }) => saveMemoryStep(note),
  }),
};
