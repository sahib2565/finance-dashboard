import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { LineChart } from "lucide-react"

import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth"
import { LoginForm } from "./LoginForm"

export const dynamic = "force-dynamic"

function safeNext(raw: string | undefined): string {
  const next = raw ?? ""
  return next.startsWith("/") && !next.startsWith("//") ? next : "/"
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>
}) {
  const next = safeNext((await searchParams).next)

  // Already signed in → skip the form.
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (await verifySessionToken(token)) redirect(next)

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex size-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <LineChart className="size-5" />
          </span>
          <div>
            <h1 className="font-heading text-2xl font-bold tracking-tight">Finance</h1>
            <p className="text-sm text-muted-foreground">Sign in to your dashboard</p>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-card)]">
          <LoginForm next={next} />
        </div>
      </div>
    </main>
  )
}
