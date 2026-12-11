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
        "relative inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
        selected
          ? "border-2 border-blue-600 bg-blue-50/60 font-semibold text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300"
          : disabled || outOfStock
          ? "cursor-not-allowed border border-dashed border-border bg-muted/50 text-muted-foreground/70 line-through opacity-70"
          : "border border-border bg-card font-medium text-foreground/80 hover:border-foreground/35"
      )}
    >
      {selected && (
        <Check
          className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400"
          strokeWidth={1.5}
        />
      )}
      <span>{label}</span>
    </button>
  );
}
