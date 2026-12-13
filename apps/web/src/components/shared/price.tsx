import { calcDiscountPercent, formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";

interface PriceProps {
  salePrice: number;
  originalPrice?: number;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function Price({
  salePrice,
  originalPrice,
  size = "md",
  className,
}: PriceProps) {
  const discount =
    originalPrice && originalPrice > salePrice
      ? calcDiscountPercent(originalPrice, salePrice)
      : 0;

  return (
    <div className={cn("flex flex-wrap items-baseline gap-2", className)}>
      <span
        className={cn(
          "whitespace-nowrap font-semibold text-foreground tabular-nums",
          size === "sm" && "text-sm",
          size === "md" && "text-sm sm:text-base md:text-lg",
          size === "lg" && "text-2xl md:text-3xl"
        )}
      >
        {formatVnd(salePrice)}
      </span>
      {discount > 0 && originalPrice && (
        <>
          <span
            className={cn(
              "text-muted-foreground line-through tabular-nums",
              size === "lg" ? "text-sm md:text-base" : "text-xs"
            )}
          >
            {formatVnd(originalPrice)}
          </span>
          {size === "lg" && (
            <span className="rounded-md bg-foreground px-2 py-0.5 text-xs font-medium text-background tabular-nums">
              -{discount}%
            </span>
          )}
        </>
      )}
    </div>
  );
}
