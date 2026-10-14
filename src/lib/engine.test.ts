import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  allocateProportionally,
  calculate,
  calculateItemized,
  calculateWeighted,
  settle,
  SplitError,
  type ItemizedInput,
  type WeightedInput,
} from "./engine";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("allocateProportionally", () => {
  it("splits evenly when it can", () => {
    assert.deepEqual(allocateProportionally(900, [1, 1, 1]), [300, 300, 300]);
  });

  it("hands leftover cents out so the total is exact ($1.00 / 3)", () => {
    assert.deepEqual(allocateProportionally(100, [1, 1, 1]), [34, 33, 33]);
  });

  it("splits by weight (square footage)", () => {
    assert.deepEqual(allocateProportionally(100000, [200, 150, 150]), [40000, 30000, 30000]);
  });

  it("supports decimal weights", () => {
    assert.deepEqual(allocateProportionally(1000, [1.5, 0.5]), [750, 250]);
  });

  it("never gives cents to someone with weight zero", () => {
    assert.deepEqual(allocateProportionally(100, [1, 0, 1]), [50, 0, 50]);
    assert.deepEqual(allocateProportionally(101, [1, 0, 1]), [51, 0, 50]);
  });

  it("gives the extra cent to whoever lost the most to rounding", () => {
    // exact shares: 33.333.. / 66.666.. -> the second person lost more
    assert.deepEqual(allocateProportionally(100, [1, 2]), [33, 67]);
  });

  it("returns zeros for a zero total, even with all-zero weights", () => {
    assert.deepEqual(allocateProportionally(0, [0, 0]), [0, 0]);
  });

  it("always sums to the total and stays within 1 cent of exact (random cases)", () => {
    // tiny deterministic pseudo-random generator so failures are reproducible
    let seed = 12345;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let run = 0; run < 2000; run++) {
      const n = 1 + Math.floor(rand() * 8);
      const total = Math.floor(rand() * 2_000_000);
      const weights = Array.from({ length: n }, () => Math.floor(rand() * 5000) / 10);
      if (sum(weights) === 0) weights[0] = 1;

      const out = allocateProportionally(total, weights);
      assert.equal(sum(out), total, `sum mismatch for total=${total} weights=${weights}`);

      const weightSum = sum(weights);
      out.forEach((cents, i) => {
        const exact = (total * weights[i]) / weightSum;
        assert.ok(Math.abs(cents - exact) < 1.0001, `share ${i} too far from exact`);
      });
    }
  });

  it("handles very large amounts without losing precision", () => {
    const total = 9_000_000_000; // $90 million
    const out = allocateProportionally(total, [123456.7891, 987654.321, 5]);
    assert.equal(sum(out), total);
  });

  it("rejects bad input with friendly errors", () => {
    assert.throws(() => allocateProportionally(100, []), SplitError);
    assert.throws(() => allocateProportionally(100, [0, 0]), SplitError);
    assert.throws(() => allocateProportionally(100, [1, -1]), SplitError);
    assert.throws(() => allocateProportionally(10.5, [1, 1]), SplitError);
    assert.throws(() => allocateProportionally(-5, [1, 1]), SplitError);
    assert.throws(() => allocateProportionally(100, [Number.NaN, 1]), SplitError);
  });
});

describe("settle", () => {
  it("makes one payment for a simple debt", () => {
    assert.deepEqual(settle([50, -50]), [{ from: 1, to: 0, amountCents: 50 }]);
  });

  it("handles two creditors and one debtor", () => {
    assert.deepEqual(settle([50, 50, -100]), [
      { from: 2, to: 0, amountCents: 50 },
      { from: 2, to: 1, amountCents: 50 },
    ]);
  });

  it("returns nothing when everyone is square", () => {
    assert.deepEqual(settle([0, 0, 0]), []);
  });

  it("every debt is paid off exactly", () => {
    const balances = [700, -250, -300, 120, -270];
    const payments = settle(balances);
    const after = [...balances];
    for (const p of payments) {
      after[p.from] += p.amountCents;
      after[p.to] -= p.amountCents;
    }
    assert.deepEqual(after, [0, 0, 0, 0, 0]);
  });
});

describe("calculateWeighted (unequal rooms)", () => {
  const airbnb: WeightedInput = {
    kind: "weighted",
    title: "Lake house",
    preset: "rooms",
    people: [
      { name: "Alex", weight: 300 }, // master suite
      { name: "Sam", weight: 200 },
      { name: "Priya", weight: 100 }, // small room
    ],
    totalCents: 120000,
    paidBy: 0,
  };

  it("splits by room size", () => {
    const r = calculateWeighted(airbnb);
    assert.deepEqual(
      r.people.map((p) => p.totalCents),
      [60000, 40000, 20000],
    );
    assert.equal(r.grandTotalCents, 120000);
  });

  it("everyone except the payer pays the payer", () => {
    const r = calculateWeighted(airbnb);
    assert.deepEqual(r.settlements, [
      { from: 1, to: 0, amountCents: 40000 },
      { from: 2, to: 0, amountCents: 20000 },
    ]);
  });

  it("works for unequal stay durations (nights)", () => {
    const r = calculateWeighted({
      ...airbnb,
      preset: "nights",
      people: [
        { name: "Alex", weight: 3 },
        { name: "Sam", weight: 3 },
        { name: "Priya", weight: 1 },
      ],
      totalCents: 70000,
    });
    assert.deepEqual(
      r.people.map((p) => p.totalCents),
      [30000, 30000, 10000],
    );
  });

  it("rejects duplicate names, blank names, and a bad payer", () => {
    assert.throws(
      () => calculateWeighted({ ...airbnb, people: [airbnb.people[0], { name: " alex ", weight: 1 }] }),
      SplitError,
    );
    assert.throws(
      () => calculateWeighted({ ...airbnb, people: [airbnb.people[0], { name: "  ", weight: 1 }] }),
      SplitError,
    );
    assert.throws(() => calculateWeighted({ ...airbnb, paidBy: 7 }), SplitError);
    assert.throws(() => calculateWeighted({ ...airbnb, people: [airbnb.people[0]] }), SplitError);
  });
});

describe("calculateItemized (bulk run + proportional tax/tip)", () => {
  const costco: ItemizedInput = {
    kind: "itemized",
    title: "Costco run",
    people: ["Alex", "Sam", "Priya"],
    items: [
      {
        name: "Paper towels",
        priceCents: 3000,
        assignments: [
          { person: 0, weight: 1 },
          { person: 1, weight: 1 },
          { person: 2, weight: 1 },
        ],
      },
      { name: "Wine", priceCents: 2000, assignments: [{ person: 0, weight: 1 }] },
      {
        name: "Cereal",
        priceCents: 1000,
        assignments: [
          { person: 1, weight: 1 },
          { person: 2, weight: 1 },
        ],
      },
    ],
    taxCents: 600,
    tipCents: 0,
    feesCents: 0,
    paidBy: 0,
  };

  it("splits items among the people who claimed them", () => {
    const r = calculateItemized(costco);
    assert.deepEqual(
      r.people.map((p) => p.shareCents),
      [3000, 1500, 1500],
    );
  });

  it("splits tax in proportion to each person's subtotal, not evenly", () => {
    const r = calculateItemized(costco);
    assert.deepEqual(
      r.people.map((p) => p.taxCents),
      [300, 150, 150],
    );
    assert.deepEqual(
      r.people.map((p) => p.totalCents),
      [3300, 1650, 1650],
    );
    assert.equal(r.grandTotalCents, 6600);
  });

  it("splits tip proportionally (small order pays a small tip)", () => {
    const r = calculateItemized({
      kind: "itemized",
      title: "Dinner",
      people: ["Alex", "Sam"],
      items: [
        { name: "Steak", priceCents: 4000, assignments: [{ person: 0, weight: 1 }] },
        { name: "Side salad", priceCents: 1000, assignments: [{ person: 1, weight: 1 }] },
      ],
      taxCents: 0,
      tipCents: 1000,
      feesCents: 0,
      paidBy: 1,
    });
    assert.deepEqual(
      r.people.map((p) => p.tipCents),
      [800, 200],
    );
    // Sam paid, so Alex pays Sam his full total
    assert.deepEqual(r.settlements, [{ from: 0, to: 1, amountCents: 4800 }]);
  });

  it("splits fees proportionally too", () => {
    const r = calculateItemized({ ...costco, taxCents: 0, feesCents: 600 });
    assert.deepEqual(
      r.people.map((p) => p.feesCents),
      [300, 150, 150],
    );
  });

  it("supports percentage-style weights (70% / 30%)", () => {
    const r = calculateItemized({
      kind: "itemized",
      title: "Internet bill",
      people: ["Alex", "Sam"],
      items: [
        {
          name: "Internet",
          priceCents: 10000,
          assignments: [
            { person: 0, weight: 70 },
            { person: 1, weight: 30 },
          ],
        },
      ],
      taxCents: 0,
      tipCents: 0,
      feesCents: 0,
      paidBy: 0,
    });
    assert.deepEqual(
      r.people.map((p) => p.totalCents),
      [7000, 3000],
    );
  });

  it("keeps the total exact when tax doesn't divide evenly", () => {
    const r = calculateItemized({
      kind: "itemized",
      title: "Three-way",
      people: ["A", "B", "C"],
      items: [
        {
          name: "Pizza",
          priceCents: 1000,
          assignments: [
            { person: 0, weight: 1 },
            { person: 1, weight: 1 },
            { person: 2, weight: 1 },
          ],
        },
      ],
      taxCents: 100,
      tipCents: 101,
      feesCents: 1,
      paidBy: 2,
    });
    assert.equal(sum(r.people.map((p) => p.totalCents)), 1202);
    assert.equal(r.grandTotalCents, 1202);
  });

  it("a person with no items pays no tax or tip", () => {
    const r = calculateItemized({
      ...costco,
      items: [{ name: "Wine", priceCents: 2000, assignments: [{ person: 0, weight: 1 }] }],
      tipCents: 400,
    });
    assert.equal(r.people[1].totalCents, 0);
    assert.equal(r.people[2].totalCents, 0);
    assert.equal(r.people[0].totalCents, 2000 + 600 + 400);
  });

  it("rejects an unassigned item with a message naming the item", () => {
    assert.throws(
      () =>
        calculateItemized({
          ...costco,
          items: [{ name: "Mystery snack", priceCents: 500, assignments: [] }],
        }),
      (err: unknown) => err instanceof SplitError && err.message.includes("Mystery snack"),
    );
  });

  it("rejects an item whose shares are all zero", () => {
    assert.throws(
      () =>
        calculateItemized({
          ...costco,
          items: [{ name: "Soda", priceCents: 500, assignments: [{ person: 0, weight: 0 }] }],
        }),
      SplitError,
    );
  });

  it("rejects tax/tip with no priced items", () => {
    assert.throws(() => calculateItemized({ ...costco, items: [] }), SplitError);
  });

  it("rejects assignments to a person who isn't in the group", () => {
    assert.throws(
      () =>
        calculateItemized({
          ...costco,
          items: [{ name: "Soda", priceCents: 500, assignments: [{ person: 9, weight: 1 }] }],
        }),
      SplitError,
    );
  });
});

describe("calculate (dispatcher)", () => {
  it("routes by kind", () => {
    const r = calculate({
      kind: "weighted",
      title: "t",
      preset: "custom",
      people: [
        { name: "A", weight: 1 },
        { name: "B", weight: 1 },
      ],
      totalCents: 101,
      paidBy: 0,
    });
    assert.deepEqual(
      r.people.map((p) => p.totalCents),
      [51, 50],
    );
  });
});
