/**
 * Plain-text version of a result, for the "Copy summary" button, so people can
 * paste it into a group chat.
 */
import type { SplitResult } from "./engine";
import { formatCents } from "./money";

export function buildSummaryText(title: string, result: SplitResult, payerName: string): string {
  const { people, grandTotalCents, settlements } = result;
  const lines: string[] = [];

  lines.push(`${title.trim() || "Shared expenses"}: ${formatCents(grandTotalCents)} total`);
  lines.push(`Paid by ${payerName}`);
  lines.push("");
  lines.push("Each person's share:");
  for (const p of people) {
    lines.push(`- ${p.name}: ${formatCents(p.totalCents)}`);
  }
  lines.push("");
  if (settlements.length === 0) {
    lines.push("Everyone is square.");
  } else {
    lines.push("Payments:");
    for (const s of settlements) {
      lines.push(`- ${people[s.from].name} pays ${people[s.to].name} ${formatCents(s.amountCents)}`);
    }
  }
  return lines.join("\n");
}
