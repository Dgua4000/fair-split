/**
 * Shared Tailwind class strings, so every input and button looks the same.
 * (Tailwind finds class names by scanning source files, including this one.)
 */
export const cardClass = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";

export const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm " +
  "placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20";

export const primaryButton =
  "inline-flex items-center justify-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold " +
  "text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50";

export const secondaryButton =
  "inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 " +
  "text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50";

export const linkButton = "text-sm font-medium text-emerald-700 hover:underline";

export const labelClass = "block text-sm font-medium text-slate-700";
