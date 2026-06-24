/**
 * App shell — composed by the Frontend agent into the dashboard layout.
 *
 * Example `app/(dashboard)/layout.tsx` (Frontend owns this file — do not create
 * it here, this is reference only):
 *
 *   import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
 *   import { AppSidebar, Topbar } from "@/components/shell"
 *
 *   export default function DashboardLayout({ children }: { children: React.ReactNode }) {
 *     return (
 *       <SidebarProvider>
 *         <AppSidebar />
 *         <SidebarInset>
 *           <Topbar title="Overview">
 *             {/* optional right-side actions, e.g. <RefreshPricesButton /> *\/}
 *           </Topbar>
 *           <div className="mx-auto w-full max-w-[1440px] flex-1 space-y-8 p-4 sm:p-6 lg:p-8">
 *             {children}
 *           </div>
 *         </SidebarInset>
 *       </SidebarProvider>
 *     )
 *   }
 *
 * Inside a page, lead with <PageHeader title=… description=… actions=… /> then
 * the content (StatCard grid, SectionCard panels, charts).
 */
export { AppSidebar } from "@/components/shell/AppSidebar"
export { Topbar, type TopbarProps } from "@/components/shell/Topbar"
export { PageHeader, type PageHeaderProps } from "@/components/shell/PageHeader"
export { ThemeProvider } from "@/components/shell/theme-provider"
export { NAV, type NavItem } from "@/components/shell/nav"
