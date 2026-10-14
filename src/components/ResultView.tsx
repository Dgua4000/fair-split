import type { SplitInput, SplitResult } from "@/lib/engine";
import { formatCents } from "@/lib/money";
import { PRESET_INFO } from "@/lib/presets";
import { buildSummaryText } from "@/lib/summary";
import { CopyButton } from "./CopyButton";
import { cardClass } from "./styles";

/**
 * Shows a calculated split: a per-person table, then "who pays whom".
 * It only DISPLAYS a result (no state), so it works both in the live preview
 * (inside client components) and on the server-rendered share page.
 */
export function ResultView({ input, result }: { input: SplitInput; result: SplitResult }) {
  const { people, grandTotalCents, settlements } = result;
  const payerName = people[input.paidBy]?.name ?? "";

  const showTax = people.some((p) => p.taxCents > 0);
  const showTip = people.some((p) => p.tipCents > 0);
  const showFees = people.some((p) => p.feesCents > 0);

  const weightSum = input.kind === "weighted" ? input.people.reduce((a, p) => a + p.weight, 0) : 0;
  const unit = input.kind === "weighted" ? PRESET_INFO[input.preset].unit : "";

  const th = "px-3 py-2 text-right font-medium";
  const td = "px-3 py-2 text-right tabular-nums";

  return (
    <section className={cardClass} aria-label="Split result">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{input.title || "Shared expenses"}</h2>
          <p className="text-sm text-slate-600">
            {formatCents(grandTotalCents)} total · paid by {payerName}
          </p>
        </div>
        <CopyButton label="Copy summary" text={buildSummaryText(input.title, result, payerName)} />
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Person</th>
              {input.kind === "weighted" && (
                <>
                  <th className={th}>{unit ? `Weight (${unit})` : "Weight"}</th>
                  <th className={th}>Share</th>
                </>
              )}
              {input.kind === "itemized" && <th className={th}>Items</th>}
              {showTax && <th className={th}>Tax</th>}
              {showTip && <th className={th}>Tip</th>}
              {showFees && <th className={th}>Fees</th>}
              <th className={th}>Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {people.map((p, i) => (
              <tr key={i}>
                <td className="px-3 py-2 text-left font-medium text-slate-900">{p.name}</td>
                {input.kind === "weighted" && (
                  <>
                    <td className={td}>{input.people[i].weight}</td>
                    <td className={td}>
                      {weightSum > 0 ? `${((input.people[i].weight / weightSum) * 100).toFixed(1)}%` : "-"}
                    </td>
                  </>
                )}
                {input.kind === "itemized" && <td className={td}>{formatCents(p.shareCents)}</td>}
                {showTax && <td className={td}>{formatCents(p.taxCents)}</td>}
                {showTip && <td className={td}>{formatCents(p.tipCents)}</td>}
                {showFees && <td className={td}>{formatCents(p.feesCents)}</td>}
                <td className={`${td} font-semibold text-slate-900`}>{formatCents(p.totalCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-5 rounded-xl bg-emerald-50 p-4">
        <h3 className="text-sm font-semibold text-emerald-900">Who pays whom</h3>
        {settlements.length === 0 ? (
          <p className="mt-1 text-sm text-emerald-900">Everyone is square. Nobody owes anything.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm text-emerald-900">
            {settlements.map((s, i) => (
              <li key={i}>
                <span className="font-medium">{people[s.from].name}</span> pays{" "}
                <span className="font-medium">{people[s.to].name}</span>{" "}
                <span className="font-semibold tabular-nums">{formatCents(s.amountCents)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
