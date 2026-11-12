import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/CopyButton";
import { ResultView } from "@/components/ResultView";
import { TrackOnMount } from "@/components/TrackOnMount";
import { primaryButton } from "@/components/styles";
import { calculate } from "@/lib/engine";
import { getSplit } from "@/lib/splitsRepo";

// Always fetch fresh from the database instead of caching the page at build time.
export const dynamic = "force-dynamic";

/**
 * The shareable page at /s/<id>. It runs on the SERVER: it loads the saved
 * input from Postgres, re-runs the engine, and sends back finished HTML.
 * Nobody who opens the link needs an account.
 */
export default async function SharePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const split = await getSplit(id);
  if (!split) notFound(); // shows not-found.tsx with a 404 status

  const result = calculate(split.input);

  return (
    <div className="space-y-6">
      <TrackOnMount kind="share_opened" splitId={id} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Here&apos;s the split</h1>
        <CopyButton label="Copy link" copyPageLink />
      </div>

      <ResultView input={split.input} result={result} />

      <Link href="/" className={primaryButton}>
        Make another split
      </Link>
    </div>
  );
}
