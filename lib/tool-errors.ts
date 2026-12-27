import { FatalError } from "workflow";
import { ApiRequestError } from "./api";

export interface ToolFailure {
  ok: false;
  error: string;
}

export function isTransientApiError(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    (error.status === 0 || error.status === 429 || error.status >= 500)
  );
}

/**
 * Tool steps rethrow transient failures so the workflow retries them, and
 * turn everything else into a result the model can explain to the shopper.
 */
export function toToolFailure(error: unknown, notFound?: string): ToolFailure {
  if (error instanceof ApiRequestError) {
    if (error.status === 404 && notFound) return { ok: false, error: notFound };
    return { ok: false, error: error.message };
  }
  return { ok: false, error: "The request could not be completed." };
}

/** Workflow steps retry transient API errors and fail fast on the rest. */
export function toStepError(error: unknown): Error {
  if (isTransientApiError(error)) return error as Error;
  const message = error instanceof Error ? error.message : "Request failed";
  return new FatalError(message);
}
