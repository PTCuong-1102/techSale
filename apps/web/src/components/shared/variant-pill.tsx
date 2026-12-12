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
        "relative inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
        selected
          ? "border-2 border-ink bg-canvas/60 font-semibold text-ink dark:border-night-line dark:bg-night-raised/40 dark:text-white-100"
          : disabled || outOfStock
          ? "cursor-not-allowed border border-dashed border-border bg-muted/50 text-muted-foreground/70 line-through opacity-70"
          : "border border-border bg-card font-medium text-foreground/80 hover:border-foreground/35"
      )}
    >
      {selected && (
        <Check
          className="h-3.5 w-3.5 text-ink dark:text-white-100"
          strokeWidth={1.5}
        />
      )}
      <span>{label}</span>
    </button>
  );
}
