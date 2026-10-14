"use client";

import { useState } from "react";
import { ItemizedForm } from "./ItemizedForm";
import { WeightedForm } from "./WeightedForm";

type Tab = "itemized" | "weighted";

const TABS: { id: Tab; label: string; blurb: string }[] = [
  { id: "itemized", label: "Itemized bill", blurb: "Bulk runs, groceries, dinners, with proportional tax & tip" },
  { id: "weighted", label: "Unequal shares", blurb: "Airbnb rooms, nights stayed, miles traveled" },
];

/**
 * The home page's main widget: two calculators behind tabs. Both forms stay
 * mounted (the inactive one is just hidden), so switching tabs never loses
 * what you already typed.
 */
export function Calculator() {
  const [tab, setTab] = useState<Tab>("itemized");

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2" role="tablist" aria-label="Calculator type">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={
              "rounded-xl border p-4 text-left transition " +
              (tab === t.id
                ? "border-emerald-600 bg-emerald-50 ring-2 ring-emerald-600/20"
                : "border-slate-200 bg-white hover:bg-slate-50")
            }
          >
            <span className="block text-sm font-semibold text-slate-900">{t.label}</span>
            <span className="block text-sm text-slate-600">{t.blurb}</span>
          </button>
        ))}
      </div>

      <div className={tab === "itemized" ? "" : "hidden"}>
        <ItemizedForm />
      </div>
      <div className={tab === "weighted" ? "" : "hidden"}>
        <WeightedForm />
      </div>
    </div>
  );
}
