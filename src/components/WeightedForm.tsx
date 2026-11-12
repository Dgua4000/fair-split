"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Built } from "@/lib/built";
import { saveSplit } from "@/lib/client";
import { calculate, SplitError, type Preset, type WeightedInput } from "@/lib/engine";
import { parseDollarsToCents } from "@/lib/money";
import { PRESET_INFO, PRESET_ORDER } from "@/lib/presets";
import { track, trackOnce } from "@/lib/track";
import { PreviewPanel } from "./PreviewPanel";
import { cardClass, inputClass, labelClass, linkButton } from "./styles";

/** One person's row in the form. Values are kept as the raw text typed into the boxes. */
interface Row {
  id: number;
  name: string;
  weight: string;
}

// Starting rows use fixed ids so the server-rendered HTML matches what the
// browser renders (React complains about mismatches). Rows added later get
// ids from this counter.
let counter = 100;
const nextId = () => ++counter;
const INITIAL_ROWS: Row[] = [
  { id: 1, name: "", weight: "" },
  { id: 2, name: "", weight: "" },
];

export function WeightedForm() {
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [preset, setPreset] = useState<Preset>("rooms");
  const [rows, setRows] = useState<Row[]>(INITIAL_ROWS);
  const [total, setTotal] = useState("");
  const [paidById, setPaidById] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const info = PRESET_INFO[preset];
  const namedRows = rows.filter((r) => r.name.trim() !== "");
  const payerId = namedRows.find((r) => r.id === paidById)?.id ?? namedRows[0]?.id ?? null;

  // Re-run the engine on every change. useMemo skips the work when nothing changed.
  const built = useMemo<Built>(() => {
    if (namedRows.length < 2) return { error: "Add at least two people with names." };

    const people: WeightedInput["people"] = [];
    for (const r of namedRows) {
      const weight = r.weight.trim() === "" ? Number.NaN : Number(r.weight);
      if (!Number.isFinite(weight) || weight < 0) {
        return { error: `Enter ${info.weightLabel.toLowerCase()} for ${r.name.trim()}.` };
      }
      people.push({ name: r.name.trim(), weight });
    }

    const totalCents = parseDollarsToCents(total);
    if (totalCents === null || totalCents === 0) return { error: "Enter the total amount to split." };

    const payerIndex = Math.max(
      0,
      namedRows.findIndex((r) => r.id === payerId),
    );
    const input: WeightedInput = {
      kind: "weighted",
      title: title.trim(),
      preset,
      people,
      totalCents,
      paidBy: payerIndex,
    };
    try {
      return { input, result: calculate(input) };
    } catch (err) {
      if (err instanceof SplitError) return { error: err.message };
      throw err;
    }
    // `namedRows` is derived from `rows`, so `rows` is the dependency that matters.
  }, [rows, total, title, preset, payerId, info.weightLabel]);

  // Record (once per session) that this person got a real result from a calculator.
  const hasResult = built.input !== undefined;
  useEffect(() => {
    if (hasResult) trackOnce("calculated", { detail: "weighted" });
  }, [hasResult]);

  function patchRow(id: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function loadExample() {
    track("example_loaded", { detail: "weighted" });
    const [a, b, c] = [nextId(), nextId(), nextId()];
    setTitle("Lake house weekend");
    setPreset("rooms");
    setRows([
      { id: a, name: "Alex", weight: "300" },
      { id: b, name: "Sam", weight: "200" },
      { id: c, name: "Priya", weight: "100" },
    ]);
    setTotal("1200.00");
    setPaidById(a);
  }

  async function onSave() {
    if (!built.input) return;
    setSaving(true);
    setSaveError(null);
    try {
      const id = await saveSplit(built.input);
      track("split_saved", { detail: "weighted", splitId: id });
      router.push(`/s/${id}`); // go to the shareable page
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save the split.");
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className={`${cardClass} space-y-5`}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">Split by weight</h2>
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
            placeholder="Lake house weekend"
            maxLength={80}
          />
        </label>

        <div className="space-y-2">
          <p className={labelClass}>How should it be split?</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Split type">
            {PRESET_ORDER.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={preset === p}
                onClick={() => setPreset(p)}
                className={
                  "rounded-full border px-3 py-1.5 text-sm font-medium " +
                  (preset === p
                    ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50")
                }
              >
                {PRESET_INFO[p].label}
              </button>
            ))}
          </div>
          <p className="text-sm text-slate-500">{info.hint}</p>
        </div>

        <div className="space-y-2">
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2 text-sm font-medium text-slate-700">
            <span>Name</span>
            <span>{info.weightLabel}</span>
            <span className="w-9" />
          </div>
          {rows.map((r, i) => (
            <div key={r.id} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
              <input
                aria-label={`Person ${i + 1} name`}
                className={inputClass}
                value={r.name}
                onChange={(e) => patchRow(r.id, { name: e.target.value })}
                placeholder={`Person ${i + 1}`}
                maxLength={40}
              />
              <input
                aria-label={`Person ${i + 1} ${info.weightLabel}`}
                className={inputClass}
                value={r.weight}
                onChange={(e) => patchRow(r.id, { weight: e.target.value })}
                inputMode="decimal"
                placeholder={info.unit ? `e.g. 150 ${info.unit}` : "e.g. 2"}
              />
              <button
                type="button"
                aria-label={`Remove person ${i + 1}`}
                disabled={rows.length <= 2}
                onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}
                className="h-9 w-9 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setRows((rs) => [...rs, { id: nextId(), name: "", weight: "" }])}
            className={linkButton}
          >
            + Add person
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className={labelClass}>Total amount ($)</span>
            <input
              className={inputClass}
              value={total}
              onChange={(e) => setTotal(e.target.value)}
              inputMode="decimal"
              placeholder="1200.00"
            />
          </label>
          <label className="block space-y-1">
            <span className={labelClass}>Who paid the bill?</span>
            <select
              className={inputClass}
              value={payerId ?? ""}
              onChange={(e) => setPaidById(Number(e.target.value))}
              disabled={namedRows.length === 0}
            >
              {namedRows.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name.trim()}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <PreviewPanel built={built} saving={saving} saveError={saveError} onSave={onSave} />
    </div>
  );
}
