"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider } from "next-themes"

/**
 * Thin client wrapper around next-themes so the (server) root layout can stay
 * a server component. Dark is the default theme (see docs/DESIGN_SYSTEM.md §2).
 */
export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>
}
