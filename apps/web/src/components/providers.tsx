"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { ThemeProvider, useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Toaster } from "@/components/ui/sonner";
import { SITE_CONFIG } from "@/lib/site-config";

function ArcThemeSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    document.documentElement.dataset.theme =
      resolvedTheme === "dark" ? "dark" : "light";
  }, [resolvedTheme]);

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: SITE_CONFIG.queryStaleTimeMs,
            retry: 1,
          },
        },
      })
  );

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <ArcThemeSync />
      <QueryClientProvider client={queryClient}>
        <NuqsAdapter>
          {children}
          <Toaster position="top-right" richColors />
        </NuqsAdapter>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
