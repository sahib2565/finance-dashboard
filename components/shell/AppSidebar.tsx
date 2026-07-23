"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { LineChart } from "lucide-react"

import { LogOut } from "lucide-react"

import { cn } from "@/lib/utils"
import { NAV } from "@/components/shell/nav"
import { logout } from "@/app/login/actions"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

/**
 * Determine the active nav item. The "/" Overview entry only matches exactly;
 * every other entry matches its prefix so nested routes stay highlighted.
 */
function isActiveHref(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function AppSidebar({
  ...props
}: React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname()

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <Link
          href="/"
          className="flex items-center gap-3 rounded-lg px-3 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          <span className="flex size-[18px] shrink-0 items-center justify-center text-primary">
            <LineChart className="size-[18px]" />
          </span>
          <span className="font-heading text-sm font-semibold text-sidebar-accent-foreground group-data-[collapsible=icon]:hidden">
            Finance
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="px-3">Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map((item) => {
                const active = isActiveHref(pathname, item.href)
                const Icon = item.icon
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      isActive={active}
                      tooltip={item.title}
                      // ≥40px hit target on touch; active uses accent text on
                      // the accent-subtle bg (data-active styling from sidebar).
                      className={cn(
                        "h-10 gap-3 px-3 text-[0.9375rem] text-sidebar-foreground",
                        "data-active:bg-sidebar-accent data-active:text-primary",
                        "[&_svg]:size-[18px] data-active:[&_svg]:text-primary"
                      )}
                      render={
                        <Link href={item.href} aria-current={active ? "page" : undefined}>
                          <Icon aria-hidden="true" />
                          <span>{item.title}</span>
                        </Link>
                      }
                    />
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <form action={logout}>
          <button
            type="submit"
            className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-[0.9375rem] text-sidebar-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:justify-center [&_svg]:size-[18px]"
          >
            <LogOut aria-hidden="true" />
            <span className="group-data-[collapsible=icon]:hidden">Log out</span>
          </button>
        </form>
        <p className="px-3 py-1 text-xs text-text-muted group-data-[collapsible=icon]:hidden">
          v1.0
        </p>
      </SidebarFooter>
    </Sidebar>
  )
}
