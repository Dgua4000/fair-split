/**
 * Helpers for turning what a person types ("$1,234.50") into integer cents,
 * and cents back into display text. Kept separate from the engine because
 * these are about the UI, not about the math of splitting.
 */

/**
 * Parse a dollar amount typed by a person. Returns cents, or null if the text
 * isn't a valid amount. We parse the text directly instead of doing
 * `parseFloat(text) * 100`, because floats give answers like 1.15 * 100 = 114.99999.
 */
export function parseDollarsToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/^\$/, "").replace(/,/g, "");
  if (cleaned === "" || cleaned === ".") return null;
  // digits, optional ".", then at most two decimal digits
  if (!/^\d*\.?\d{0,2}$/.test(cleaned)) return null;

  const [whole = "", fraction = ""] = cleaned.split(".");
  const cents =
    parseInt(whole === "" ? "0" : whole, 10) * 100 + parseInt((fraction + "00").slice(0, 2), 10);
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Like parseDollarsToCents, but an empty box counts as $0 (for optional fields like tax). */
export function parseOptionalDollarsToCents(raw: string): number | null {
  return raw.trim() === "" ? 0 : parseDollarsToCents(raw);
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** 123456 -> "$1,234.56" */
export function formatCents(cents: number): string {
  return usd.format(cents / 100);
}
