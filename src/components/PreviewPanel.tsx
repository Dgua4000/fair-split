"use client";

import type { Built } from "@/lib/built";
import { ResultView } from "./ResultView";
import { primaryButton } from "./styles";

/**
 * The bottom half of both forms: either a hint about what is still missing, or
 * the live result with a "Save & get share link" button.
 */
export function PreviewPanel({
  built,
  saving,
  saveError,
  onSave,
}: {
  built: Built;
  saving: boolean;
  saveError: string | null;
  onSave: () => void;
}) {
  if (!built.input) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
        <span className="font-medium text-slate-700">To see the split:</span> {built.error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ResultView input={built.input} result={built.result} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={onSave} disabled={saving} className={primaryButton}>
          {saving ? "Saving..." : "Save & get share link"}
        </button>
        {saveError && (
          <p role="alert" className="text-sm text-red-600">
            {saveError}
          </p>
        )}
      </div>
    </div>
  );
}
