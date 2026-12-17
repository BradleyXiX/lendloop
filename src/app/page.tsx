export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-6 py-16">
      <span className="mb-3 inline-block w-fit rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-emerald-800">
        Neighborhood Tool Board
      </span>
      <h1 className="text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">
        LendLoop
      </h1>
      <p className="mt-3 text-lg text-slate-600">
        Borrow what you need. Lend what you don&apos;t.
      </p>
      <p className="mt-6 text-sm text-slate-500">
        Boilerplate initialized. Next: connect Clerk + Convex and implement the
        public tool catalog, RBAC workflows, and HMAC-signed n8n automations.
      </p>
    </main>
  );
}
