"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Built } from "@/lib/built";
import { saveSplit } from "@/lib/client";
import { calculate, SplitError, type Item, type ItemizedInput } from "@/lib/engine";
import { parseDollarsToCents, parseOptionalDollarsToCents } from "@/lib/money";
import { track, trackOnce } from "@/lib/track";
import { PreviewPanel } from "./PreviewPanel";
import { cardClass, inputClass, labelClass, linkButton } from "./styles";

interface Person {
  id: number;
  name: string;
}

/** One person's claim on one item. `on` is the checkbox, `pct` the slider (as text). */
interface Share {
  on: boolean;
  pct: string;
}

type Mode = "equal" | "percent";
type TipMode = "amount" | "percent";

interface ItemRow {
  id: number;
  name: string;
  price: string;
  mode: Mode;
  /** Keyed by person id, so removing or reordering people never scrambles who owns what. */
  shares: Record<number, Share>;
}

// Fixed ids for the starting rows keep server and browser HTML identical;
// anything added later gets an id from this counter.
let counter = 100;
const nextId = () => ++counter;

const INITIAL_PEOPLE: Person[] = [
  { id: 1, name: "" },
  { id: 2, name: "" },
];
const INITIAL_ITEMS: ItemRow[] = [
  {
    id: 3,
    name: "",
    price: "",
    mode: "equal",
    shares: { 1: { on: true, pct: "" }, 2: { on: true, pct: "" } },
  },
];

/** A fresh item, shared by everyone who is currently in the group. */
function newItem(people: Person[]): ItemRow {
  const shares: Record<number, Share> = {};
  for (const p of people) shares[p.id] = { on: true, pct: "" };
  return { id: nextId(), name: "", price: "", mode: "equal", shares };
}

export function ItemizedForm() {
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [people, setPeople] = useState<Person[]>(INITIAL_PEOPLE);
  const [itemRows, setItemRows] = useState<ItemRow[]>(INITIAL_ITEMS);
  const [taxStr, setTaxStr] = useState("");
  const [tipStr, setTipStr] = useState("");
  const [tipMode, setTipMode] = useState<TipMode>("amount");
  const [feesStr, setFeesStr] = useState("");
  const [paidById, setPaidById] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const namedPeople = people.filter((p) => p.name.trim() !== "");
  const payerId = namedPeople.find((p) => p.id === paidById)?.id ?? namedPeople[0]?.id ?? null;

  // Re-run the engine on every change so the result is always live.
  const built = useMemo<Built>(() => {
    if (namedPeople.length < 2) return { error: "Add at least two people with names." };

    // The engine refers to people by position (0, 1, 2...). Map our stable ids to positions.
    const indexById = new Map<number, number>();
    namedPeople.forEach((p, i) => indexById.set(p.id, i));

    const items: Item[] = [];
    let subtotal = 0;
    for (let n = 0; n < itemRows.length; n++) {
      const row = itemRows[n];
      const itemName = row.name.trim();
      if (itemName === "" && row.price.trim() === "") continue; // untouched blank row

      const label = itemName ? `"${itemName}"` : `item ${n + 1}`;
      const priceCents = parseDollarsToCents(row.price);
      if (priceCents === null) return { error: `Enter a valid price for ${label}.` };

      const assignments: Item["assignments"] = [];
      for (const p of namedPeople) {
        const share = row.shares[p.id];
        const person = indexById.get(p.id) as number;
        if (row.mode === "equal") {
          // Checkbox: ticked means weight 1, so ticked people split the price evenly.
          if (share?.on) assignments.push({ person, weight: 1 });
        } else {
          // Slider: the percentage itself is the weight.
          const pct = !share || share.pct.trim() === "" ? 0 : Number(share.pct);
          if (!Number.isFinite(pct) || pct < 0) {
            return { error: `Percentages for ${label} must be numbers.` };
          }
          if (pct > 0) assignments.push({ person, weight: pct });
        }
      }
      items.push({ name: itemName, priceCents, assignments });
      subtotal += priceCents;
    }
    if (items.length === 0) return { error: "Add at least one item with a price." };

    const taxCents = parseOptionalDollarsToCents(taxStr);
    if (taxCents === null) return { error: "Tax must be a dollar amount like 6.50." };
    const feesCents = parseOptionalDollarsToCents(feesStr);
    if (feesCents === null) return { error: "Fees must be a dollar amount like 3.00." };

    let tipCents: number;
    if (tipMode === "percent") {
      const pct = tipStr.trim() === "" ? 0 : Number(tipStr);
      if (!Number.isFinite(pct) || pct < 0) return { error: "Tip must be a percentage like 18." };
      tipCents = Math.round((subtotal * pct) / 100); // percent of the items subtotal
    } else {
      const parsed = parseOptionalDollarsToCents(tipStr);
      if (parsed === null) return { error: "Tip must be a dollar amount like 8.00." };
      tipCents = parsed;
    }

    const payerIndex = Math.max(
      0,
      namedPeople.findIndex((p) => p.id === payerId),
    );
    const input: ItemizedInput = {
      kind: "itemized",
      title: title.trim(),
      people: namedPeople.map((p) => p.name.trim()),
      items,
      taxCents,
      tipCents,
      feesCents,
      paidBy: payerIndex,
    };
    try {
      return { input, result: calculate(input) };
    } catch (err) {
      if (err instanceof SplitError) return { error: err.message };
      throw err;
    }
    // `namedPeople` is derived from `people`, so `people` is the dependency that matters.
  }, [people, itemRows, taxStr, tipStr, tipMode, feesStr, payerId, title]);

  // Record (once per session) that this person got a real result from a calculator.
  const hasResult = built.input !== undefined;
  useEffect(() => {
    if (hasResult) trackOnce("calculated", { detail: "itemized" });
  }, [hasResult]);

  // ---- small state-updating helpers (each returns a NEW copy; React needs that) ----

  function patchItem(id: number, patch: Partial<ItemRow>) {
    setItemRows((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function patchShare(itemId: number, personId: number, patch: Partial<Share>) {
    setItemRows((rows) =>
      rows.map((r) => {
        if (r.id !== itemId) return r;
        const current = r.shares[personId] ?? { on: false, pct: "" };
        return { ...r, shares: { ...r.shares, [personId]: { ...current, ...patch } } };
      }),
    );
  }

  /** Switch an item between checkboxes and sliders, carrying the current choices across. */
  function switchMode(item: ItemRow, mode: Mode) {
    const shares: Record<number, Share> = { ...item.shares };
    if (mode === "percent") {
      const on = namedPeople.filter((p) => item.shares[p.id]?.on);
      const each = on.length > 0 ? String(Math.round(10000 / on.length) / 100) : "0";
      for (const p of namedPeople) {
        const isOn = item.shares[p.id]?.on ?? false;
        shares[p.id] = { on: isOn, pct: isOn ? each : "0" };
      }
    } else {
      for (const p of namedPeople) {
        const pct = Number(item.shares[p.id]?.pct ?? "0");
        shares[p.id] = { on: pct > 0, pct: item.shares[p.id]?.pct ?? "" };
      }
    }
    patchItem(item.id, { mode, shares });
  }

  function loadExample() {
    track("example_loaded", { detail: "itemized" });
    const ppl: Person[] = [
      { id: nextId(), name: "Alex" },
      { id: nextId(), name: "Sam" },
      { id: nextId(), name: "Priya" },
    ];
    const make = (name: string, price: string, onIndexes: number[]): ItemRow => ({
      id: nextId(),
      name,
      price,
      mode: "equal",
      shares: Object.fromEntries(ppl.map((p, i) => [p.id, { on: onIndexes.includes(i), pct: "" }])),
    });
    setTitle("Costco run");
    setPeople(ppl);
    setItemRows([
      make("Paper towels", "30.00", [0, 1, 2]),
      make("Wine", "20.00", [0]),
      make("Cereal", "10.00", [1, 2]),
    ]);
    setTaxStr("6.00");
    setTipStr("");
    setTipMode("amount");
    setFeesStr("");
    setPaidById(ppl[0].id);
  }

  async function onSave() {
    if (!built.input) return;
    setSaving(true);
    setSaveError(null);
    try {
      const id = await saveSplit(built.input);
      track("split_saved", { detail: "itemized", splitId: id });
      router.push(`/s/${id}`); // go to the shareable page
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save the split.");
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* ---- who is in the group ---- */}
      <div className={`${cardClass} space-y-5`}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">Split an itemized bill</h2>
          <button type="button" onClick={loadExample} className={linkButton}>
            Try an example
          </button>
        </div>

        <label className="block space-y-1">
          <span className={labelClass}>What is this for? (optional)</span>
          <input
            className={inputClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Costco run"
            maxLength={80}
          />
        </label>

        <div className="space-y-2">
          <p className={labelClass}>Who is splitting it?</p>
          {people.map((p, i) => (
            <div key={p.id} className="grid grid-cols-[1fr_auto] items-center gap-2">
              <input
                aria-label={`Person ${i + 1} name`}
                className={inputClass}
                value={p.name}
                onChange={(e) =>
                  setPeople((ps) => ps.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)))
                }
                placeholder={`Person ${i + 1}`}
                maxLength={40}
              />
              <button
                type="button"
                aria-label={`Remove person ${i + 1}`}
                disabled={people.length <= 2}
                onClick={() => setPeople((ps) => ps.filter((x) => x.id !== p.id))}
                className="h-9 w-9 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setPeople((ps) => [...ps, { id: nextId(), name: "" }])}
            className={linkButton}
          >
            + Add person
          </button>
        </div>
      </div>

      {/* ---- the items ---- */}
      <div className={`${cardClass} space-y-4`}>
        <h2 className="text-lg font-semibold text-slate-900">Items</h2>

        {itemRows.map((row, n) => {
          const pctTotal =
            row.mode === "percent"
              ? namedPeople.reduce((sum, p) => sum + (Number(row.shares[p.id]?.pct) || 0), 0)
              : 0;

          return (
            <div key={row.id} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="grid grid-cols-[1fr_8rem_auto] items-center gap-2">
                <input
                  aria-label={`Item ${n + 1} name`}
                  className={inputClass}
                  value={row.name}
                  onChange={(e) => patchItem(row.id, { name: e.target.value })}
                  placeholder="Item name"
                  maxLength={60}
                />
                <input
                  aria-label={`Item ${n + 1} price`}
                  className={inputClass}
                  value={row.price}
                  onChange={(e) => patchItem(row.id, { price: e.target.value })}
                  inputMode="decimal"
                  placeholder="0.00"
                />
                <button
                  type="button"
                  aria-label={`Remove item ${n + 1}`}
                  disabled={itemRows.length <= 1}
                  onClick={() => setItemRows((rows) => rows.filter((x) => x.id !== row.id))}
                  className="h-9 w-9 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                >
                  ×
                </button>
              </div>

              {namedPeople.length === 0 ? (
                <p className="text-sm text-slate-500">Add names above to choose who shared this item.</p>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm text-slate-600">Who shared it?</span>
                    <button
                      type="button"
                      onClick={() => switchMode(row, row.mode === "equal" ? "percent" : "equal")}
                      className={linkButton}
                    >
                      {row.mode === "equal" ? "Use percentages" : "Split equally"}
                    </button>
                  </div>

                  {row.mode === "equal" ? (
                    <div className="flex flex-wrap gap-2">
                      {namedPeople.map((p) => {
                        const on = row.shares[p.id]?.on ?? false;
                        return (
                          <label
                            key={p.id}
                            className={
                              "flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm " +
                              (on
                                ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                                : "border-slate-300 bg-white text-slate-600")
                            }
                          >
                            <input
                              type="checkbox"
                              className="accent-emerald-600"
                              checked={on}
                              onChange={(e) => patchShare(row.id, p.id, { on: e.target.checked })}
                            />
                            {p.name.trim()}
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {namedPeople.map((p) => {
                        const pct = Number(row.shares[p.id]?.pct) || 0;
                        return (
                          <div key={p.id} className="grid grid-cols-[6rem_1fr_3.5rem] items-center gap-3 text-sm">
                            <span className="truncate text-slate-700">{p.name.trim()}</span>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={1}
                              value={pct}
                              aria-label={`${p.name.trim()} percentage of item ${n + 1}`}
                              className="accent-emerald-600"
                              onChange={(e) => patchShare(row.id, p.id, { pct: e.target.value })}
                            />
                            <span className="text-right tabular-nums text-slate-700">{pct}%</span>
                          </div>
                        );
                      })}
                      {pctTotal > 0 && Math.abs(pctTotal - 100) > 0.05 && (
                        <p className="text-sm text-slate-500">
                          Shares add up to {Math.round(pctTotal * 100) / 100}%. They will be scaled to 100%.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setItemRows((rows) => [...rows, newItem(people)])}
          className={linkButton}
        >
          + Add item
        </button>
      </div>

      {/* ---- tax, tip, fees, payer ---- */}
      <div className={`${cardClass} space-y-4`}>
        <h2 className="text-lg font-semibold text-slate-900">Tax, tip &amp; fees</h2>
        <p className="text-sm text-slate-500">
          These are divided in proportion to what each person's items cost, not evenly.
        </p>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block space-y-1">
            <span className={labelClass}>Tax ($)</span>
            <input
              className={inputClass}
              value={taxStr}
              onChange={(e) => setTaxStr(e.target.value)}
              inputMode="decimal"
              placeholder="0.00"
            />
          </label>

          <div className="space-y-1">
            <span className={labelClass}>Tip</span>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <input
                aria-label="Tip"
                className={inputClass}
                value={tipStr}
                onChange={(e) => setTipStr(e.target.value)}
                inputMode="decimal"
                placeholder={tipMode === "percent" ? "18" : "0.00"}
              />
              <select
                aria-label="Tip type"
                className={inputClass}
                value={tipMode}
                onChange={(e) => setTipMode(e.target.value as TipMode)}
              >
                <option value="amount">$</option>
                <option value="percent">%</option>
              </select>
            </div>
          </div>

          <label className="block space-y-1">
            <span className={labelClass}>Service fees ($)</span>
            <input
              className={inputClass}
              value={feesStr}
              onChange={(e) => setFeesStr(e.target.value)}
              inputMode="decimal"
              placeholder="0.00"
            />
          </label>
        </div>

        <label className="block max-w-xs space-y-1">
          <span className={labelClass}>Who paid the bill?</span>
          <select
            className={inputClass}
            value={payerId ?? ""}
            onChange={(e) => setPaidById(Number(e.target.value))}
            disabled={namedPeople.length === 0}
          >
            {namedPeople.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name.trim()}
              </option>
            ))}
          </select>
        </label>
      </div>

      <PreviewPanel built={built} saving={saving} saveError={saveError} onSave={onSave} />
    </div>
  );
}
