import Link from "next/link";
import { PackageOpen } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EmptyStateProps {
  title: string;
  description: string;
  ctaLabel?: string;
  ctaHref?: string;
  onCtaClick?: () => void;
  icon?: React.ReactNode;
}

export function EmptyState({
  title,
  description,
  ctaLabel,
  ctaHref,
  onCtaClick,
  icon,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-14 text-center">
      <div className="mb-3 text-muted-foreground/50">
        {icon ?? <PackageOpen className="h-12 w-12" strokeWidth={1.5} />}
      </div>
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>
      {ctaLabel && ctaHref && (
        <Button nativeButton={false} className="mt-5" render={<Link href={ctaHref} />}>
          {ctaLabel}
        </Button>
      )}
      {ctaLabel && !ctaHref && onCtaClick && (
        <Button className="mt-5" onClick={onCtaClick}>
          {ctaLabel}
        </Button>
      )}
    </div>
  );
}
