import type { InferUITools, UIDataTypes, UIMessage } from "ai";
import type { adminTools } from "./admin-tools";

export type AdminMessage = UIMessage<
  unknown,
  UIDataTypes,
  InferUITools<typeof adminTools>
>;
