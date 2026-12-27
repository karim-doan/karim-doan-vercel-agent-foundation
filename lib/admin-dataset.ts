import { writeDataFile } from "./admin-sandbox";
import {
  isTransientApiError,
  toToolFailure,
  type ToolFailure,
} from "./tool-errors";

export interface DatasetResult {
  ok: true;
  rowCount: number;
  meta: Record<string, unknown>;
  preview: Record<string, unknown>[];
  file: string | null;
  notes: string[];
}

export type BackOfficeResult = DatasetResult | ToolFailure;

/**
 * The full rows go to a sandbox file so the model computes from the data
 * itself instead of retyping numbers from a preview.
 */
export async function toDataset(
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

export function limitNotes(rowCount: number, limit: number): string[] {
  return rowCount >= limit
    ? [`Result limit of ${limit} reached, so there may be more records.`]
    : [];
}

export function datasetFailure(error: unknown): ToolFailure {
  if (isTransientApiError(error)) throw error;
  return toToolFailure(error);
}
