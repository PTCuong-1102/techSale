"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Award,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ShoppingBag,
  Store,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { SITE_CONFIG } from "@/lib/site-config";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  match: (pathname: string) => boolean;
  badgeKey?: "pending_orders";
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Tổng quan",
    href: "/admin",
    icon: LayoutDashboard,
    match: (p) => p === "/admin",
  },
  {
    label: "Đơn hàng",
    href: "/admin/don-hang",
    icon: ShoppingBag,
    match: (p) => p.startsWith("/admin/don-hang"),
    badgeKey: "pending_orders",
  },
  {
    label: "Sản phẩm",
    href: "/admin/san-pham",
    icon: Package,
    match: (p) => p.startsWith("/admin/san-pham"),
  },
  {
    label: "Danh mục",
    href: "/admin/danh-muc",
    icon: FolderTree,
    match: (p) => p.startsWith("/admin/danh-muc"),
  },
  {
    label: "Thương hiệu",
    href: "/admin/thuong-hieu",
    icon: Award,
    match: (p) => p.startsWith("/admin/thuong-hieu"),
  },
];

interface Crumb {
  label: string;
  href?: string;
}

function getBreadcrumbs(pathname: string): Crumb[] {
  const crumbs: Crumb[] = [{ label: "Quản trị", href: "/admin" }];

  if (pathname === "/admin") {
    crumbs.push({ label: "Tổng quan" });
    return crumbs;
  }

  if (pathname.startsWith("/admin/don-hang")) {
    const isDetail = pathname !== "/admin/don-hang";
    crumbs.push(
      isDetail
        ? { label: "Đơn hàng", href: "/admin/don-hang" }
        : { label: "Đơn hàng" }
    );
    if (isDetail) {
      crumbs.push({ label: "Chi tiết đơn hàng" });
    }
    return crumbs;
  }

  if (pathname.startsWith("/admin/san-pham")) {
    const isSub = pathname !== "/admin/san-pham";
    crumbs.push(
      isSub
        ? { label: "Sản phẩm", href: "/admin/san-pham" }
        : { label: "Sản phẩm" }
    );
    if (pathname === "/admin/san-pham/moi") {
      crumbs.push({ label: "Thêm sản phẩm" });
    } else if (isSub) {
      crumbs.push({ label: "Chỉnh sửa sản phẩm" });
    }
    return crumbs;
  }

  if (pathname.startsWith("/admin/danh-muc")) {
    crumbs.push({ label: "Danh mục" });
    return crumbs;
  }

  if (pathname.startsWith("/admin/thuong-hieu")) {
    crumbs.push({ label: "Thương hiệu" });
    return crumbs;
  }

  return crumbs;
}

function SidebarContent({
  pathname,
  pendingOrdersCount,
  onNavigate,
}: {
  pathname: string;
  pendingOrdersCount: number;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Brand Header */}
      <div className="flex h-14 items-center gap-2.5 border-b border-sidebar-border px-5">
        <Link
          href="/admin"
          onClick={onNavigate}
          className="flex items-center gap-2.5 focus-visible:outline-none"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-semibold text-white">
            tS
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-sm font-semibold tracking-tight text-foreground">
              techSale
            </span>
            <span className="mt-0.5 text-xs font-medium text-blue-600 dark:text-blue-400">
              Admin
            </span>
          </div>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const active = item.match(pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex h-9 items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors duration-150",
                active
                  ? "border border-blue-200/80 bg-accent text-accent-foreground dark:border-blue-800/60"
                  : "border border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={cn(
                    "h-5 w-5 shrink-0",
                    active ? "text-accent-foreground" : "text-muted-foreground"
                  )}
                  strokeWidth={1.5}
                />
                <span>{item.label}</span>
              </span>
              {item.badgeKey === "pending_orders" && pendingOrdersCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-amber-200 bg-amber-50 px-1.5 text-xs font-semibold text-amber-700 tabular-nums dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300">
                  {pendingOrdersCount > 99 ? "99+" : pendingOrdersCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer: Back to Storefront */}
      <div className="border-t border-sidebar-border p-3">
        <Button
          variant="outline"
          className="w-full justify-start gap-2.5 border-border text-foreground/80 hover:bg-muted"
          nativeButton={false}
          render={<Link href="/" onClick={onNavigate} />}
        >
          <Store className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} />
          <span>Về cửa hàng</span>
        </Button>
      </div>
    </div>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading, isAuthenticated, isAdmin, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      router.replace(`/dang-nhap?callbackUrl=${encodeURIComponent(pathname)}`);
      return;
    }
    if (!isAdmin) {
      router.replace("/");
    }
  }, [isLoading, isAuthenticated, isAdmin, pathname, router]);

  const summaryQuery = useQuery({
    queryKey: ["admin", "dashboard", "summary", "30d"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/admin/dashboard/summary", {
        params: { query: { range: "30d" } },
      });
      if (error) throw error;
      return data?.data;
    },
    enabled: isAuthenticated && isAdmin,
    staleTime: SITE_CONFIG.queryStaleTimeMs,
  });

  const pendingOrdersCount = summaryQuery.data?.pending_orders_count ?? 0;
  const breadcrumbs = getBreadcrumbs(pathname);

  const initials =
    user?.full_name
      ?.trim()
      .split(/\s+/)
      .slice(-2)
      .map((s) => s[0]?.toUpperCase())
      .join("") || "AD";

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      toast.success("Đã đăng xuất tài khoản quản trị.");
      router.push("/dang-nhap");
    } catch {
      toast.error("Không thể đăng xuất, vui lòng thử lại.");
    } finally {
      setIsLoggingOut(false);
    }
  };

  if (isLoading || !isAuthenticated || !isAdmin) {
    return (
      <div className="flex min-h-screen bg-background">
        <aside className="hidden w-[240px] shrink-0 border-r border-border bg-sidebar p-4 lg:block">
          <Skeleton className="mb-6 h-8 w-36" />
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full rounded-lg" />
            ))}
          </div>
        </aside>
        <div className="flex flex-1 flex-col">
          <header className="h-14 border-b border-border bg-card px-6" />
          <main className="flex-1 p-6">
            <Skeleton className="h-40 w-full rounded-xl" />
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Fixed Sidebar (240px) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[240px] border-r border-sidebar-border bg-sidebar lg:block">
        <SidebarContent
          pathname={pathname}
          pendingOrdersCount={pendingOrdersCount}
        />
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-[240px]">
        {/* Topbar (56px) */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-border bg-card px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {/* Mobile Sheet Trigger */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon-sm"
                    className="border-border lg:hidden"
                    aria-label="Mở menu quản trị"
                  />
                }
              >
                <Menu className="h-5 w-5" strokeWidth={1.5} />
              </SheetTrigger>
              <SheetContent side="left" className="w-[240px] p-0 sm:max-w-[240px]">
                <SheetHeader className="sr-only">
                  <SheetTitle>Menu Quản trị techSale</SheetTitle>
                </SheetHeader>
                <SidebarContent
                  pathname={pathname}
                  pendingOrdersCount={pendingOrdersCount}
                  onNavigate={() => setMobileOpen(false)}
                />
              </SheetContent>
            </Sheet>

            {/* Breadcrumb */}
            <Breadcrumb className="min-w-0">
              <BreadcrumbList className="flex-nowrap overflow-hidden">
                {breadcrumbs.map((crumb, idx) => {
                  const isLast = idx === breadcrumbs.length - 1;
                  return (
                    <span
                      key={`${crumb.label}-${idx}`}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      {idx > 0 && <BreadcrumbSeparator />}
                      <BreadcrumbItem>
                        {isLast || !crumb.href ? (
                          <BreadcrumbPage className="font-semibold text-foreground">
                            {crumb.label}
                          </BreadcrumbPage>
                        ) : (
                          <BreadcrumbLink
                            render={<Link href={crumb.href} />}
                            className="text-muted-foreground hover:text-foreground"
                          >
                            {crumb.label}
                          </BreadcrumbLink>
                        )}
                      </BreadcrumbItem>
                    </span>
                  );
                })}
              </BreadcrumbList>
            </Breadcrumb>
          </div>

          {/* Theme Toggle + Admin Profile + Logout */}
          <div className="flex shrink-0 items-center gap-3">
            <ThemeToggle />
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-blue-200 bg-blue-50 text-xs font-bold text-blue-600 dark:border-blue-800/60 dark:bg-blue-950/60 dark:text-blue-300">
                {initials}
              </span>
              <div className="hidden flex-col leading-tight sm:flex">
                <div className="flex items-center gap-1.5">
                  <span className="max-w-[160px] truncate text-sm font-semibold text-foreground">
                    {user?.full_name}
                  </span>
                  <span className="rounded-full border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/60 dark:text-blue-300">
                    ADMIN
                  </span>
                </div>
                <span className="max-w-[180px] truncate text-xs text-muted-foreground">
                  {user?.email}
                </span>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="border-border text-foreground/80 hover:bg-muted"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.5} />
              <span className="hidden sm:inline">
                {isLoggingOut ? "Đang thoát..." : "Đăng xuất"}
              </span>
            </Button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto w-full max-w-[1600px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
