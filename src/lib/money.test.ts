import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatCents, parseDollarsToCents, parseOptionalDollarsToCents } from "./money";

describe("parseOptionalDollarsToCents", () => {
  it("treats an empty box as zero", () => {
    assert.equal(parseOptionalDollarsToCents(""), 0);
    assert.equal(parseOptionalDollarsToCents("   "), 0);
  });

  it("otherwise behaves like parseDollarsToCents", () => {
    assert.equal(parseOptionalDollarsToCents("6.50"), 650);
    assert.equal(parseOptionalDollarsToCents("oops"), null);
  });
});

describe("parseDollarsToCents", () => {
  it("parses common ways of typing money", () => {
    assert.equal(parseDollarsToCents("12"), 1200);
    assert.equal(parseDollarsToCents("12.5"), 1250);
    assert.equal(parseDollarsToCents("12.50"), 1250);
    assert.equal(parseDollarsToCents("$1,234.56"), 123456);
    assert.equal(parseDollarsToCents("  .5 "), 50);
    assert.equal(parseDollarsToCents("0.07"), 7);
    assert.equal(parseDollarsToCents("12."), 1200);
  });

  it("avoids floating-point errors", () => {
    // 1.15 * 100 === 114.99999999999999 in floating point
    assert.equal(parseDollarsToCents("1.15"), 115);
    assert.equal(parseDollarsToCents("19.99"), 1999);
  });

  it("rejects things that aren't valid amounts", () => {
    assert.equal(parseDollarsToCents(""), null);
    assert.equal(parseDollarsToCents("."), null);
    assert.equal(parseDollarsToCents("abc"), null);
    assert.equal(parseDollarsToCents("-5"), null);
    assert.equal(parseDollarsToCents("1.234"), null); // sub-cent precision
    assert.equal(parseDollarsToCents("1e3"), null);
    assert.equal(parseDollarsToCents("99999999999999999999"), null);
  });
});

describe("formatCents", () => {
  it("formats as US dollars", () => {
    assert.equal(formatCents(0), "$0.00");
    assert.equal(formatCents(5), "$0.05");
    assert.equal(formatCents(123456), "$1,234.56");
  });
});
