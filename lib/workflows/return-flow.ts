import { RetryableError } from "workflow";
import {
  createReturn,
  getReturn,
  notifyReturnInProcess,
  preauthorizeRefund,
} from "../api";
import { toStepError } from "../tool-errors";

export interface ReturnFlowInput {
  orderId: string;
  reason: string;
  items: { productId: string; quantity: number }[];
}

export interface ReturnFlowResult {
  returnId: string;
  preauthorizationId: string;
  status: string;
  decision: string | null;
  refundAmount: number | null;
}

async function notifyCustomerStep(orderId: string) {
  "use step";
  try {
    await notifyReturnInProcess(orderId);
  } catch (error) {
    throw toStepError(error);
  }
}

async function preauthorizeRefundStep(orderId: string) {
  "use step";
  try {
    const { id } = await preauthorizeRefund(orderId);
    return { id };
  } catch (error) {
    throw toStepError(error);
  }
}

async function fileReturnStep(input: ReturnFlowInput) {
  "use step";
  try {
    const { id } = await createReturn(input);
    return { id };
  } catch (error) {
    throw toStepError(error);
  }
}

async function awaitReturnDecisionStep(returnId: string) {
  "use step";
  let current;
  try {
    current = await getReturn(returnId);
  } catch (error) {
    throw toStepError(error);
  }
  if (current.status !== "completed") {
    throw new RetryableError("Return is still being processed", {
      retryAfter: "15s",
    });
  }
  return {
    status: current.status,
    decision: current.decision,
    refundAmount: current.refundAmount,
  };
}
awaitReturnDecisionStep.maxRetries = 12;

export async function returnFlow(
  input: ReturnFlowInput,
): Promise<ReturnFlowResult> {
  "use workflow";

  await notifyCustomerStep(input.orderId);
  const preauthorization = await preauthorizeRefundStep(input.orderId);
  const filed = await fileReturnStep(input);
  const outcome = await awaitReturnDecisionStep(filed.id);

  return {
    returnId: filed.id,
    preauthorizationId: preauthorization.id,
    ...outcome,
  };
}
