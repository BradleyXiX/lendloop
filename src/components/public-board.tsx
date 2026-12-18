"use client";

import { SignInButton, UserButton, useAuth } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { ArrowRight, Lock, ShieldCheck, Wrench } from "lucide-react";
import Link from "next/link";
import { useBackendConfig } from "@/components/providers";
import { CATEGORY_META, CATEGORY_OPTIONS } from "@/lib/categories";
import { api } from "../../convex/_generated/api";

function ConfiguredHeaderActions() {
  const { isSignedIn } = useAuth();

  if (isSignedIn) {
    return (
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          Open Dashboard
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <UserButton />
      </div>
    );
  }

  return (
    <SignInButton mode="modal" forceRedirectUrl="/dashboard">
      <button
        type="button"
        className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
      >
        Sign in to lend or borrow
      </button>
    </SignInButton>
  );
}

function PublicToolGrid() {
  const tools = useQuery(api.tools.listPublicAvailable);

  if (tools === undefined) {
    return (
      <div
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        aria-label="Loading available tools"
      >
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
          />
        ))}
      </div>
    );
  }

  if (tools.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <p className="text-sm font-medium text-slate-800">
          No tools are currently marked available.
        </p>
        <p className="mt-1 text-sm text-slate-600">
          Sign in to list the first neighborhood tool or check back soon.
        </p>
      </div>
    );
  }

  const categoryCounts = new Map<string, number>();
  for (const tool of tools) {
    categoryCounts.set(
      tool.category,
      (categoryCounts.get(tool.category) ?? 0) + 1,
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-medium text-white">
          {tools.length} available
        </span>
        {CATEGORY_OPTIONS.filter((cat) => categoryCounts.has(cat.value)).map(
          (cat) => (
            <span
              key={cat.value}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${cat.badgeClass}`}
            >
              {cat.label}: {categoryCounts.get(cat.value)}
            </span>
          ),
        )}
      </div>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tools.map((tool) => {
          const category = CATEGORY_META[tool.category];
          return (
            <li
              key={tool._id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-semibold text-slate-900">
                  {tool.name}
                </h2>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${category.badgeClass}`}
                >
                  {category.label}
                </span>
              </div>
              <p className="mt-4 text-xs text-slate-500">
                Available to borrow — sign in for details and dates
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function PublicBoard() {
  const { isConfigured, clerkConfigured, convexConfigured } =
    useBackendConfig();

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-700 text-white">
              <Wrench className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-lg font-bold tracking-tight">LendLoop</span>
          </Link>

          {isConfigured ? (
            <ConfiguredHeaderActions />
          ) : (
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              Sign in to lend or borrow
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <section className="max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Neighborhood Tool Board
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
            LendLoop
          </h1>
          <p className="mt-2 text-lg text-slate-700">
            Borrow what you need. Lend what you don&apos;t.
          </p>
          <p className="mt-4 flex items-start gap-2 text-sm text-slate-600">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            <span>
              Privacy-first public board: unauthenticated visitors see only
              available tool names and categories—zero neighbor names, emails,
              or notes.
            </span>
          </p>
        </section>

        <section className="mt-10" aria-labelledby="available-tools-heading">
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2
              id="available-tools-heading"
              className="text-lg font-semibold text-slate-900"
            >
              Available Tools
            </h2>
          </div>

          {isConfigured ? (
            <PublicToolGrid />
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
              <p className="font-semibold">
                Connect Clerk and Convex to load live neighborhood listings.
              </p>
              <p className="mt-1 text-amber-900">
                Copy <code>.env.example</code> to <code>.env.local</code> and
                set:
              </p>
              <ul className="mt-3 list-disc space-y-1 pl-5 font-mono text-xs text-amber-900">
                <li>
                  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY (
                  {clerkConfigured ? "configured" : "missing"})
                </li>
                <li>CLERK_SECRET_KEY</li>
                <li>
                  NEXT_PUBLIC_CONVEX_URL (
                  {convexConfigured ? "configured" : "missing"})
                </li>
              </ul>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
