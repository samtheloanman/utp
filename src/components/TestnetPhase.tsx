import Link from 'next/link';

export function TestnetPhase({ title, detail }: { title: string; detail: string }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-16">
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-7 shadow-md sm:p-10">
        <span className="inline-flex items-center gap-2 rounded-full bg-[var(--primary-soft)] px-3 py-1 text-sm font-semibold">
          <span aria-hidden className="size-2 rounded-full bg-[var(--primary-deep)]" />
          Testnet Phase
        </span>
        <h1 className="mt-5 text-4xl font-bold">{title}</h1>
        <p className="mt-4 leading-7 text-[var(--ink-soft)]">{detail}</p>
        <p className="mt-3">Testing uses the Rootstock testnet. Please keep real funds off the test network.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link className="btn bg-[var(--ink)] text-white" href="/verify">Verify a vote</Link>
          <Link className="btn btn-quiet" href="/how-it-works">How it works</Link>
        </div>
      </section>
    </main>
  );
}
