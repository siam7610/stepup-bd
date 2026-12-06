// Shared class names so every form and button looks the same.
export const btn =
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";
export const btnPrimary = `${btn} bg-brand-500 text-slate-950 hover:bg-brand-400`;
export const btnGhost = `${btn} border border-line bg-panel text-gray-200 hover:border-brand-500/50 hover:text-white`;
export const btnDanger = `${btn} border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20`;
export const input =
  "w-full rounded-xl border border-line bg-[#0d1017] px-3.5 py-2.5 text-sm text-gray-100 placeholder:text-gray-500 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20";
export const label = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-400";
export const card = "rounded-2xl border border-line bg-panel";
