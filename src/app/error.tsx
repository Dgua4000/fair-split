"use client";

import { primaryButton } from "@/components/styles";

/**
 * Shown if something unexpected throws while a page renders (for example the
 * database is unreachable). Next.js requires error boundaries to be client components.
 */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Something went wrong</h1>
      <p className="text-slate-600">
        We couldn&apos;t load this page. If you just deployed, check that the DATABASE_URL setting is
        correct.
      </p>
      <button type="button" onClick={reset} className={primaryButton}>
        Try again
      </button>
    </div>
  );
}
