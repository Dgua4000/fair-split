/**
 * The split engine: all of the app's money math lives in this one file.
 *
 * Design rules (worth being able to explain):
 *  1. Money is always an integer number of CENTS. Floating-point dollars
 *     (0.1 + 0.2 !== 0.3) would make totals drift by a cent here and there.
 *  2. Every split uses ONE primitive, `allocateProportionally`, which divides a
 *     total across weights and guarantees the pieces add up to the total EXACTLY.
 *  3. The engine is pure: same input -> same output, no database, no network.
 *     That is why the browser can use it for the live preview and the server can
 *     use it again when a saved split is opened, with identical results.
 */

// ---------------------------------------------------------------- types ----

export type Preset = "rooms" | "nights" | "miles" | "custom";

/** "Weighted" split: one total, each person has a weight (sq ft, nights, miles...). */
export interface WeightedInput {
  kind: "weighted";
  title: string;
  preset: Preset;
  people: { name: string; weight: number }[];
  totalCents: number;
  /** Index (into `people`) of the person who paid the whole bill. */
  paidBy: number;
}

/** One person's claim on an item. weight 1 = a checkbox; weight 70 = "70%". */
export interface ItemAssignment {
  /** Index into `people`. */
  person: number;
  weight: number;
}

export interface Item {
  name: string;
  priceCents: number;
  assignments: ItemAssignment[];
}

/** "Itemized" split: a list of items, each shared by some people, plus tax/tip/fees. */
export interface ItemizedInput {
  kind: "itemized";
  title: string;
  people: string[];
  items: Item[];
  taxCents: number;
  tipCents: number;
  feesCents: number;
  /** Index (into `people`) of the person who paid the whole bill. */
  paidBy: number;
}

export type SplitInput = WeightedInput | ItemizedInput;

export interface PersonResult {
  name: string;
  /** Their share of the items (or of the total, for a weighted split). */
  shareCents: number;
  taxCents: number;
  tipCents: number;
  feesCents: number;
  /** shareCents + taxCents + tipCents + feesCents */
  totalCents: number;
}

/** "`from` pays `to` this much." Both are indexes into the people list. */
export interface Settlement {
  from: number;
  to: number;
  amountCents: number;
}

export interface SplitResult {
  people: PersonResult[];
  grandTotalCents: number;
  settlements: Settlement[];
}

/** An error whose message is safe to show to the user as-is. */
export class SplitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SplitError";
  }
}

// ------------------------------------------------------------ primitive ----

/**
 * Weights may have decimals (e.g. 150.5 sq ft). We scale them to whole numbers
 * so the division below can be done with exact integer (BigInt) arithmetic.
 */
const WEIGHT_SCALE = 10000;

function assertCents(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new SplitError(`${label} must be a whole number of cents, zero or more.`);
  }
}

/**
 * Divide `totalCents` among people in proportion to `weights`.
 *
 * Method ("largest remainder"):
 *   1. Give each person the whole cents they are owed, rounded DOWN.
 *   2. Those round-downs leave a few cents over (always fewer than the number of people).
 *   3. Hand the leftover cents out one at a time to whoever lost the most to rounding.
 *      Ties go to the earlier person in the list, so the result is deterministic.
 *
 * The returned array always sums to exactly `totalCents`, and a person with
 * weight 0 never receives anything.
 */
export function allocateProportionally(totalCents: number, weights: number[]): number[] {
  assertCents(totalCents, "The amount");
  if (weights.length === 0) {
    throw new SplitError("There is nobody to split between.");
  }

  const units = weights.map((w) => {
    if (!Number.isFinite(w) || w < 0) {
      throw new SplitError("Weights must be zero or positive numbers.");
    }
    return BigInt(Math.round(w * WEIGHT_SCALE));
  });

  const zero = BigInt(0);
  const sumUnits = units.reduce((a, b) => a + b, zero);
  if (sumUnits === zero) {
    if (totalCents === 0) return weights.map(() => 0);
    throw new SplitError("At least one person needs a share greater than zero.");
  }

  const total = BigInt(totalCents);
  const result: number[] = [];
  const remainders: bigint[] = [];
  let assigned = 0;
  for (const u of units) {
    const product = total * u; // exact: BigInt never overflows or rounds
    const floor = Number(product / sumUnits);
    result.push(floor);
    remainders.push(product % sumUnits);
    assigned += floor;
  }

  let leftover = totalCents - assigned;
  const order = units
    .map((_, i) => i)
    .sort((a, b) => {
      if (remainders[a] === remainders[b]) return a - b;
      return remainders[a] > remainders[b] ? -1 : 1;
    });
  for (let k = 0; leftover > 0; k++, leftover--) {
    result[order[k % order.length]] += 1;
  }
  return result;
}

/**
 * Turn "who is up / who is down" into the fewest simple payments.
 * `balances[i]` > 0 means person i is owed money, < 0 means they owe money.
 * Greedy rule: the person who owes the most pays the person owed the most.
 */
export function settle(balances: number[]): Settlement[] {
  const net = balances.reduce((a, b) => a + b, 0);
  if (net !== 0) {
    throw new Error("Internal error: balances do not add up to zero.");
  }

  const debtors: { i: number; amt: number }[] = [];
  const creditors: { i: number; amt: number }[] = [];
  balances.forEach((b, i) => {
    if (b < 0) debtors.push({ i, amt: -b });
    else if (b > 0) creditors.push({ i, amt: b });
  });
  const byAmountThenIndex = (a: { i: number; amt: number }, b: { i: number; amt: number }) =>
    b.amt - a.amt || a.i - b.i;
  debtors.sort(byAmountThenIndex);
  creditors.sort(byAmountThenIndex);

  const payments: Settlement[] = [];
  let d = 0;
  let c = 0;
  while (d < debtors.length && c < creditors.length) {
    const pay = Math.min(debtors[d].amt, creditors[c].amt);
    payments.push({ from: debtors[d].i, to: creditors[c].i, amountCents: pay });
    debtors[d].amt -= pay;
    creditors[c].amt -= pay;
    if (debtors[d].amt === 0) d++;
    if (creditors[c].amt === 0) c++;
  }
  return payments;
}

// ----------------------------------------------------------- validation ----

function validateNames(names: string[]): void {
  if (names.length < 2) {
    throw new SplitError("Add at least two people.");
  }
  const seen = new Set<string>();
  for (const raw of names) {
    const name = raw.trim().toLowerCase();
    if (name === "") throw new SplitError("Every person needs a name.");
    if (seen.has(name)) throw new SplitError(`"${raw.trim()}" appears twice. Names must be different.`);
    seen.add(name);
  }
}

function validatePayer(paidBy: number, peopleCount: number): void {
  if (!Number.isInteger(paidBy) || paidBy < 0 || paidBy >= peopleCount) {
    throw new SplitError("Pick who paid the bill.");
  }
}

/** Shared last step: check the pieces add up, then work out who pays whom. */
function finish(people: PersonResult[], grandTotalCents: number, paidBy: number): SplitResult {
  const sum = people.reduce((acc, p) => acc + p.totalCents, 0);
  if (sum !== grandTotalCents) {
    throw new Error("Internal error: shares do not add up to the total.");
  }
  const balances = people.map((p, i) => (i === paidBy ? grandTotalCents : 0) - p.totalCents);
  return { people, grandTotalCents, settlements: settle(balances) };
}

// ------------------------------------------------------------ calculators ----

/** Weighted split: e.g. Airbnb rooms by square footage, or a trip by nights stayed. */
export function calculateWeighted(input: WeightedInput): SplitResult {
  validateNames(input.people.map((p) => p.name));
  validatePayer(input.paidBy, input.people.length);

  const shares = allocateProportionally(
    input.totalCents,
    input.people.map((p) => p.weight),
  );
  const people: PersonResult[] = input.people.map((p, i) => ({
    name: p.name.trim(),
    shareCents: shares[i],
    taxCents: 0,
    tipCents: 0,
    feesCents: 0,
    totalCents: shares[i],
  }));
  return finish(people, input.totalCents, input.paidBy);
}

/**
 * Itemized split: each item is divided among the people who claimed it, then
 * tax, tip and fees are divided in proportion to each person's item subtotal.
 * (So someone who only ate a $5 side doesn't pay half the tip on a $60 bill.)
 */
export function calculateItemized(input: ItemizedInput): SplitResult {
  validateNames(input.people);
  validatePayer(input.paidBy, input.people.length);
  const n = input.people.length;

  const subtotals: number[] = new Array(n).fill(0);
  for (const item of input.items) {
    const label = item.name.trim() === "" ? "An item" : `"${item.name.trim()}"`;
    assertCents(item.priceCents, `The price of ${label}`);
    if (item.assignments.length === 0) {
      throw new SplitError(`${label} isn't assigned to anyone.`);
    }

    // Collect this item's weight per person (a person listed twice just adds up).
    const weights: number[] = new Array(n).fill(0);
    for (const a of item.assignments) {
      if (!Number.isInteger(a.person) || a.person < 0 || a.person >= n) {
        throw new SplitError(`${label} is assigned to someone who isn't in the group.`);
      }
      weights[a.person] += a.weight;
    }
    if (item.priceCents > 0 && weights.every((w) => w <= 0)) {
      throw new SplitError(`${label} needs at least one person with a share above zero.`);
    }

    const pieces = allocateProportionally(item.priceCents, weights);
    pieces.forEach((cents, i) => {
      subtotals[i] += cents;
    });
  }

  const subtotalSum = subtotals.reduce((a, b) => a + b, 0);
  assertCents(input.taxCents, "Tax");
  assertCents(input.tipCents, "Tip");
  assertCents(input.feesCents, "Fees");
  if (subtotalSum === 0 && input.taxCents + input.tipCents + input.feesCents > 0) {
    throw new SplitError("Add at least one priced item before adding tax, tip or fees.");
  }

  const taxes = allocateProportionally(input.taxCents, subtotals);
  const tips = allocateProportionally(input.tipCents, subtotals);
  const fees = allocateProportionally(input.feesCents, subtotals);

  const people: PersonResult[] = input.people.map((name, i) => ({
    name: name.trim(),
    shareCents: subtotals[i],
    taxCents: taxes[i],
    tipCents: tips[i],
    feesCents: fees[i],
    totalCents: subtotals[i] + taxes[i] + tips[i] + fees[i],
  }));
  const grandTotal = subtotalSum + input.taxCents + input.tipCents + input.feesCents;
  return finish(people, grandTotal, input.paidBy);
}

/** One entry point: pick the right calculator for the input. */
export function calculate(input: SplitInput): SplitResult {
  return input.kind === "weighted" ? calculateWeighted(input) : calculateItemized(input);
}
