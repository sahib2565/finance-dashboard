import * as React from "react"

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { AppSidebar, Topbar } from "@/components/shell"

/**
 * Dashboard route-group layout (nested under the root app/layout.tsx, which owns
 * <html>/<body>/providers). Composes the app shell per the example documented in
 * components/shell/index.ts: SidebarProvider → AppSidebar → SidebarInset →
 * Topbar + a max-w-[1440px] padded content area for the page.
 */
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <Topbar title="Finance" />
        <div className="mx-auto w-full max-w-[1440px] flex-1 space-y-8 p-4 sm:p-6 lg:p-8">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
