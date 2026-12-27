import type { InferUITools, UIDataTypes, UIMessage } from "ai";
import type { shoppingTools } from "./tools";

export type ShoppingMessage = UIMessage<
  unknown,
  UIDataTypes,
  InferUITools<typeof shoppingTools>
>;
