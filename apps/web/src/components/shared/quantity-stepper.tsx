"use client";

import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

interface QuantityStepperProps {
  value: number;
  min?: number;
  max: number;
  disabled?: boolean;
  onChange: (next: number) => void;
}

export function QuantityStepper({
  value,
  min = 1,
  max,
  disabled = false,
  onChange,
}: QuantityStepperProps) {
  return (
    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={disabled || value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        aria-label="Giảm số lượng"
        className="rounded-r-none border-r border-slate-200"
      >
        <Minus className="h-3.5 w-3.5" strokeWidth={1.75} />
      </Button>
      <span className="min-w-10 px-3 text-center text-sm font-semibold text-slate-900 tabular-nums">
        {value}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={disabled || value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        aria-label="Tăng số lượng"
        className="rounded-l-none border-l border-slate-200"
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
      </Button>
    </div>
  );
}
