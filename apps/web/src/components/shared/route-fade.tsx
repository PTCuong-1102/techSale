"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Subtle 6px fade on route change inside the storefront main area.
 * Purpose: acknowledge navigation without a page-flash. Admin stays calm (no wrapper there).
 */
export function RouteFade({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="animate-route-fade">
      {children}
    </div>
  );
}
