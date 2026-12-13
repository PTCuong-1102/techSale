"use client";

import Image from "next/image";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  Search,
  ShoppingCart,
  User,
} from "lucide-react";
import { api, type ApiSchemas } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import { useAuth } from "@/hooks/use-auth";
import { useCart } from "@/hooks/use-cart";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { CartDrawer } from "@/components/storefront/cart-drawer";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { toast } from "sonner";

type CategoryDto = ApiSchemas["CategoryDto"];
type SuggestionDto = ApiSchemas["ProductSuggestionDto"];

export function StorefrontHeader({
  categories,
}: {
  categories: CategoryDto[];
}) {
  const router = useRouter();
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { cart } = useCart();

  const [cartOpen, setCartOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [suggestions, setSuggestions] = useState<SuggestionDto[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = searchText.trim();
    if (trimmed.length < 2) {
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const { data } = await api.GET("/api/v1/products/suggestions", {
          params: { query: { q: trimmed } },
        });
        setSuggestions(data?.data ?? []);
        setShowSuggestions(true);
      } catch {
        setSuggestions([]);
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) return;
    setShowSuggestions(false);
    router.push(`/tim-kiem?q=${encodeURIComponent(q)}`);
  };

  const handleLogout = async () => {
    await logout();
    toast.success("Đã đăng xuất tài khoản");
    router.refresh();
  };

  const initials = user?.full_name
    ? user.full_name
        .trim()
        .split(/\s+/)
        .slice(-2)
        .map((w) => w[0]?.toUpperCase() ?? "")
        .join("")
    : "U";

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          {/* Left: Mobile Menu + Brand + Category Dropdown */}
          <div className="flex items-center gap-2 sm:gap-4">
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="lg:hidden"
                    aria-label="Mở menu danh mục"
                  />
                }
              >
                <Menu className="h-5 w-5" strokeWidth={1.5} />
              </SheetTrigger>
              <SheetContent side="left" className="w-80 p-0">
                <SheetHeader className="border-b border-border p-4">
                  <SheetTitle className="text-left font-medium text-foreground">
                    Danh mục techSale
                  </SheetTitle>
                </SheetHeader>
                <div className="flex flex-col divide-y divide-border overflow-y-auto p-4">
                  {categories.map((cat) => (
                    <div key={cat.id} className="py-3 first:pt-0">
                      <Link
                        href={`/danh-muc/${cat.slug}`}
                        onClick={() => setMobileMenuOpen(false)}
                        className="block font-semibold text-foreground hover:text-ink dark:hover:text-cobalt"
                      >
                        {cat.name}
                      </Link>
                      {cat.children.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {cat.children.map((sub) => (
                            <Link
                              key={sub.id}
                              href={`/danh-muc/${sub.slug}`}
                              onClick={() => setMobileMenuOpen(false)}
                              className="rounded-full border border-border bg-muted/60 px-3 py-1 text-xs font-medium text-foreground/80 hover:border-teal hover:text-ink dark:hover:text-cobalt"
                            >
                              {sub.name}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </SheetContent>
            </Sheet>

            <Link
              href="/"
              className="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink text-sm font-semibold text-white">
                tS
              </span>
              <span>
                tech<span className="text-ink dark:text-white-100">Sale</span>
              </span>
            </Link>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                    className="hidden border-border text-foreground/80 lg:inline-flex"
                  />
                }
              >
                <Menu className="h-4 w-4" strokeWidth={1.5} />
                <span>Danh mục</span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.5} />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-64 p-2" align="start">
                {categories.map((cat) => (
                  <div key={cat.id} className="mb-1 last:mb-0">
                    <DropdownMenuItem
                      render={<Link href={`/danh-muc/${cat.slug}`} />}
                      className="font-semibold text-foreground"
                    >
                      {cat.name}
                    </DropdownMenuItem>
                    {cat.children.map((sub) => (
                      <DropdownMenuItem
                        key={sub.id}
                        render={<Link href={`/danh-muc/${sub.slug}`} />}
                        className="pl-5 text-xs text-muted-foreground"
                      >
                        {sub.name}
                      </DropdownMenuItem>
                    ))}
                  </div>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Center: Global Search Bar (Desktop) */}
          <div
            ref={searchBoxRef}
            className="relative hidden max-w-xl flex-1 md:block"
          >
            <form onSubmit={handleSearchSubmit} className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.5}
              />
              <Input
                value={searchText}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchText(val);
                  if (val.trim().length >= 2) {
                    setShowSuggestions(true);
                  } else {
                    setSuggestions([]);
                    setShowSuggestions(false);
                  }
                }}
                onFocus={() => {
                  if (searchText.trim().length >= 2) setShowSuggestions(true);
                }}
                placeholder="Tìm laptop, iPhone, mã SKU hoặc thương hiệu..."
                className="h-10 border-border bg-muted/60 pr-4 pl-9 text-sm focus-visible:bg-card"
                aria-label="Tìm kiếm sản phẩm"
              />
            </form>

            {showSuggestions && searchText.trim().length >= 2 && (
              <div className="absolute top-full right-0 left-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-border bg-popover shadow-md">
                {isSearching ? (
                  <div className="p-4 text-center text-xs text-muted-foreground">
                    Đang tìm kiếm...
                  </div>
                ) : suggestions.length === 0 ? (
                  <div className="p-4 text-center text-xs text-muted-foreground">
                    Không tìm thấy sản phẩm phù hợp.
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {suggestions.map((item) => (
                      <Link
                        key={item.id}
                        href={`/san-pham/${item.slug}`}
                        onClick={() => setShowSuggestions(false)}
                        className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/60"
                      >
                        <Image
                          src={item.thumbnail_url}
                          alt={item.name}
                          width={40}
                          height={40}
                          className="h-10 w-10 rounded-md border border-border bg-muted/50 object-contain p-1 dark:bg-night-raised/70"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">
                            {item.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {item.brand_name}
                          </p>
                        </div>
                        <span className="text-sm font-semibold text-foreground tabular-nums">
                          {formatVnd(item.min_sale_price)}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowSuggestions(false);
                    router.push(
                      `/tim-kiem?q=${encodeURIComponent(searchText.trim())}`
                    );
                  }}
                  className="block w-full border-t border-border bg-muted/50 px-4 py-2.5 text-center text-xs font-semibold text-ink hover:bg-accent dark:text-white-100"
                >
                  Xem tất cả kết quả cho &ldquo;{searchText.trim()}&rdquo;
                </button>
              </div>
            )}
          </div>

          {/* Right: Theme, Cart & Auth */}
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCartOpen(true)}
              className="relative h-9 border-border px-3 text-foreground/80"
              aria-label="Mở giỏ hàng"
            >
              <ShoppingCart className="h-5 w-5" strokeWidth={1.5} />
              <span className="hidden sm:inline">Giỏ hàng</span>
              {cart.total_items > 0 && (
                <span
                  key={cart.total_items}
                  className="animate-badge-pop ml-1 inline-block font-mono text-xs font-medium text-muted-foreground tabular-nums"
                >
                  {cart.total_items}
                </span>
              )}
            </Button>

            {!isAuthenticated ? (
              <Button nativeButton={false}
                size="sm"
                variant="ghost"
                className="h-9 text-foreground/80 hover:bg-muted hover:text-foreground"
                render={<Link href="/dang-nhap" />}
              >
                <User className="h-4 w-4" strokeWidth={1.5} />
                <span>Đăng nhập</span>
              </Button>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 gap-2 border-border px-2.5"
                    />
                  }
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-xs font-semibold text-white">
                    {initials}
                  </span>
                  <span className="hidden max-w-28 truncate text-sm font-medium text-foreground/85 sm:inline">
                    {user?.full_name}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.5} />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="font-normal">
                      <div className="flex flex-col space-y-0.5">
                        <p className="text-sm font-semibold text-foreground">
                          {user?.full_name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {user?.email}
                        </p>
                      </div>
                    </DropdownMenuLabel>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem render={<Link href="/tai-khoan/ho-so" />}>
                    <User className="h-4 w-4" strokeWidth={1.5} />
                    <span>Hồ sơ cá nhân</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href="/tai-khoan/don-hang" />}>
                    <Package className="h-4 w-4" strokeWidth={1.5} />
                    <span>Đơn hàng của tôi</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href="/tai-khoan/dia-chi" />}>
                    <MapPin className="h-4 w-4" strokeWidth={1.5} />
                    <span>Sổ địa chỉ</span>
                  </DropdownMenuItem>
                  {isAdmin && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        render={<Link href="/admin" />}
                        className="font-semibold text-ink dark:text-white-100"
                      >
                        <LayoutDashboard className="h-4 w-4" strokeWidth={1.5} />
                        <span>Vào trang Quản trị</span>
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={handleLogout}
                  >
                    <LogOut className="h-4 w-4" strokeWidth={1.5} />
                    <span>Đăng xuất</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        {/* Mobile Search Bar */}
        <div className="border-t border-border bg-card px-4 py-2 md:hidden">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              strokeWidth={1.5}
            />
            <Input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Tìm sản phẩm công nghệ..."
              className="h-9 border-border bg-muted/60 pl-9 text-sm"
            />
          </form>
        </div>
      </header>

      <CartDrawer open={cartOpen} onOpenChange={setCartOpen} />
    </>
  );
}
