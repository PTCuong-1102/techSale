"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface VariantPillProps {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  outOfStock?: boolean;
  onClick?: () => void;
}

export function VariantPill({
  label,
  selected = false,
  disabled = false,
  outOfStock = false,
  onClick,
}: VariantPillProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "relative inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 focus-visible:outline-none",
        selected
          ? "border-2 border-blue-600 bg-blue-50/60 font-semibold text-blue-700"
          : disabled || outOfStock
          ? "cursor-not-allowed border border-dashed border-slate-200 bg-slate-50 text-slate-400 line-through opacity-70"
          : "border border-slate-200 bg-white font-medium text-slate-700 hover:border-slate-400"
      )}
    >
      {selected && <Check className="h-3.5 w-3.5 text-blue-600" strokeWidth={1.5} />}
      <span>{label}</span>
    </button>
  );
}
