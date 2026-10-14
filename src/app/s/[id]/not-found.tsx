import Link from "next/link";
import { primaryButton } from "@/components/styles";

export default function SplitNotFound() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">We couldn&apos;t find that split</h1>
      <p className="text-slate-600">The link may be mistyped, or the split may have been removed.</p>
      <Link href="/" className={primaryButton}>
        Make a new split
      </Link>
    </div>
  );
}
