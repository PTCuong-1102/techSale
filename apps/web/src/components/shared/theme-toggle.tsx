"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

const emptySubscribe = () => () => {};

/** Nút chuyển đổi giao diện Sáng / Tối dùng next-themes, an toàn với SSR hydration. */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!mounted) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Chuyển đổi giao diện"
        className={className ?? "h-9 w-9 text-muted-foreground"}
        disabled
      >
        <Sun className="h-4 w-4 opacity-0" strokeWidth={1.5} />
      </Button>
    );
  }

  const isDark = resolvedTheme === "dark";

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={
        isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"
      }
      title={
        isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"
      }
      className={
        className ??
        "h-9 w-9 text-muted-foreground hover:bg-muted hover:text-foreground"
      }
    >
      <span key={isDark ? "sun" : "moon"} className="animate-icon-swap inline-flex">
        {isDark ? (
          <Sun className="h-4 w-4" strokeWidth={1.5} />
        ) : (
          <Moon className="h-4 w-4" strokeWidth={1.5} />
        )}
      </span>
    </Button>
  );
}
