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
    <div className="flex h-full flex-col bg-white">
      {/* Brand Header */}
      <div className="flex h-14 items-center gap-2.5 border-b border-slate-200 px-5">
        <Link
          href="/admin"
          onClick={onNavigate}
          className="flex items-center gap-2.5 focus-visible:outline-none"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
            tS
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-sm font-bold tracking-tight text-slate-900">
              techSale
            </span>
            <span className="mt-0.5 text-[11px] font-semibold tracking-wider text-blue-600 uppercase">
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
                "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150",
                active
                  ? "border border-blue-100 bg-blue-50 font-semibold text-blue-600"
                  : "border border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              )}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={cn(
                    "h-5 w-5 shrink-0",
                    active ? "text-blue-600" : "text-slate-500"
                  )}
                  strokeWidth={1.75}
                />
                <span>{item.label}</span>
              </span>
              {item.badgeKey === "pending_orders" && pendingOrdersCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-amber-200 bg-amber-50 px-1.5 text-xs font-semibold text-amber-700 tabular-nums">
                  {pendingOrdersCount > 99 ? "99+" : pendingOrdersCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer: Back to Storefront */}
      <div className="border-t border-slate-200 p-3">
        <Button
          variant="outline"
          className="w-full justify-start gap-2.5 border-slate-200 text-slate-700 hover:bg-slate-100"
          nativeButton={false}
          render={<Link href="/" onClick={onNavigate} />}
        >
          <Store className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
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
    staleTime: 30_000,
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
      <div className="flex min-h-screen bg-slate-50">
        <aside className="hidden w-[240px] shrink-0 border-r border-slate-200 bg-white p-4 lg:block">
          <Skeleton className="mb-6 h-8 w-36" />
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full rounded-lg" />
            ))}
          </div>
        </aside>
        <div className="flex flex-1 flex-col">
          <header className="h-14 border-b border-slate-200 bg-white px-6" />
          <main className="flex-1 p-6">
            <Skeleton className="h-40 w-full rounded-xl" />
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Fixed Sidebar (240px) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[240px] border-r border-slate-200 bg-white lg:block">
        <SidebarContent
          pathname={pathname}
          pendingOrdersCount={pendingOrdersCount}
        />
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-[240px]">
        {/* Topbar (56px) */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {/* Mobile Sheet Trigger */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon-sm"
                    className="border-slate-200 lg:hidden"
                    aria-label="Mở menu quản trị"
                  />
                }
              >
                <Menu className="h-5 w-5" strokeWidth={1.75} />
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
                          <BreadcrumbPage className="font-semibold text-slate-900">
                            {crumb.label}
                          </BreadcrumbPage>
                        ) : (
                          <BreadcrumbLink
                            render={<Link href={crumb.href} />}
                            className="text-slate-500 hover:text-slate-900"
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

          {/* Admin Profile + Logout */}
          <div className="flex shrink-0 items-center gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-blue-200 bg-blue-50 text-xs font-bold text-blue-600">
                {initials}
              </span>
              <div className="hidden flex-col leading-tight sm:flex">
                <div className="flex items-center gap-1.5">
                  <span className="max-w-[160px] truncate text-sm font-semibold text-slate-900">
                    {user?.full_name}
                  </span>
                  <span className="rounded-full border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                    ADMIN
                  </span>
                </div>
                <span className="max-w-[180px] truncate text-xs text-slate-500">
                  {user?.email}
                </span>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="border-slate-200 text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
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
