import {
  LayoutDashboard,
  PieChart,
  Wallet,
  Boxes,
  Landmark,
  TrendingUp,
  ArrowLeftRight,
  Upload,
  Settings,
  type LucideIcon,
} from "lucide-react"

export type NavItem = {
  title: string
  href: string
  icon: LucideIcon
}

/**
 * Primary navigation for the app shell (see docs/DESIGN_SYSTEM.md §5).
 * Single source of truth — the sidebar and any breadcrumb/title logic read
 * from this array. Order is the display order.
 */
export const NAV: NavItem[] = [
  { title: "Overview", href: "/", icon: LayoutDashboard },
  { title: "Spending", href: "/spending", icon: PieChart },
  { title: "Portfolio", href: "/portfolio", icon: Wallet },
  { title: "Assets", href: "/assets", icon: Boxes },
  { title: "Debt", href: "/debt", icon: Landmark },
  { title: "Projections", href: "/projections", icon: TrendingUp },
  { title: "Transactions", href: "/transactions", icon: ArrowLeftRight },
  { title: "Import", href: "/import", icon: Upload },
  { title: "Settings", href: "/settings", icon: Settings },
]
