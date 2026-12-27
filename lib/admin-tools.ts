import { adminDataTools } from "./admin-data-tools";
import { adminWorkspaceTools } from "./admin-workspace-tools";
import { catalogTools } from "./tools";

export const adminTools = {
  ...catalogTools,
  ...adminDataTools,
  ...adminWorkspaceTools,
};
