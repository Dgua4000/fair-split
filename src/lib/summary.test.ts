import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateWeighted } from "./engine";
import { buildSummaryText } from "./summary";

describe("buildSummaryText", () => {
  it("lists shares and who pays whom", () => {
    const result = calculateWeighted({
      kind: "weighted",
      title: "Lake house",
      preset: "rooms",
      people: [
        { name: "Alex", weight: 3 },
        { name: "Sam", weight: 1 },
      ],
      totalCents: 40000,
      paidBy: 0,
    });
    const text = buildSummaryText("Lake house", result, "Alex");
    assert.equal(
      text,
      [
        "Lake house: $400.00 total",
        "Paid by Alex",
        "",
        "Each person's share:",
        "- Alex: $300.00",
        "- Sam: $100.00",
        "",
        "Payments:",
        "- Sam pays Alex $100.00",
      ].join("\n"),
    );
  });

  it("says everyone is square when the payer is the only one owing nothing", () => {
    const result = calculateWeighted({
      kind: "weighted",
      title: "",
      preset: "custom",
      people: [
        { name: "Alex", weight: 1 },
        { name: "Sam", weight: 0 },
      ],
      totalCents: 500,
      paidBy: 0,
    });
    const text = buildSummaryText("", result, "Alex");
    assert.ok(text.startsWith("Shared expenses: $5.00 total"));
    assert.ok(text.endsWith("Everyone is square."));
  });
});
