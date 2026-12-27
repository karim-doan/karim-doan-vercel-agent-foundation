"use client";

import { AgentChat } from "@/components/agent-chat";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  useSidebar,
} from "@/components/ui/sidebar";

export function AgentSidebar() {
  const { open, isMobile } = useSidebar();

  return (
    // The closed desktop panel is only moved off screen, so it must also leave
    // the tab order.
    <Sidebar side="right" collapsible="offcanvas" inert={!isMobile && !open}>
      <SidebarHeader>
        <div className="px-2 py-1.5 text-sm font-semibold">
          Ship It Shop Agent
        </div>
      </SidebarHeader>
      <SidebarContent className="overflow-hidden p-0">
        <AgentChat />
      </SidebarContent>
    </Sidebar>
  );
}
