"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  useQueryStates,
} from "nuqs";
import { SlidersHorizontal, X } from "lucide-react";
import { api, type ApiSchemas } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ProductCard } from "@/components/shared/product-card";
import { EmptyState } from "@/components/shared/empty-state";

type BrandDto = ApiSchemas["BrandDto"];
type ProductListItem = ApiSchemas["ProductListItemDto"];
type PaginationMeta = ApiSchemas["PaginationMeta"];

const PRICE_PRESETS = [
  { label: "Dưới 10 triệu", min: null, max: 10_000_000 },
  { label: "10 – 20 triệu", min: 10_000_000, max: 20_000_000 },
  { label: "20 – 30 triệu", min: 20_000_000, max: 30_000_000 },
  { label: "Trên 30 triệu", min: 30_000_000, max: null },
];

const SORT_LABELS: Record<string, string> = {
  newest: "Mới nhất",
  price_asc: "Giá tăng dần",
  price_desc: "Giá giảm dần",
};

interface CatalogBrowserProps {
  title: string;
  breadcrumbs: Array<{ label: string; href?: string }>;
  categorySlug?: string;
  brands: BrandDto[];
  initialProducts: ProductListItem[];
  initialPagination: PaginationMeta;
  initialQueryKey: string;
}

export function CatalogBrowser({
  title,
  breadcrumbs,
  categorySlug,
  brands,
  initialProducts,
  initialPagination,
  initialQueryKey,
}: CatalogBrowserProps) {
  const [filters, setFilters] = useQueryStates(
    {
      q: parseAsString.withDefault(""),
      brand: parseAsString.withDefault(""),
      min_price: parseAsInteger,
      max_price: parseAsInteger,
      in_stock: parseAsBoolean.withDefault(false),
      featured: parseAsBoolean.withDefault(false),
      sort: parseAsString.withDefault("newest"),
      page: parseAsInteger.withDefault(1),
    },
    { history: "push" }
  );

  const [manualMin, setManualMin] = useState(
    filters.min_price ? String(filters.min_price) : ""
  );
  const [manualMax, setManualMax] = useState(
    filters.max_price ? String(filters.max_price) : ""
  );
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const selectedBrands = useMemo(
    () =>
      filters.brand
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    [filters.brand]
  );

  const currentQueryKey = JSON.stringify({
    category: categorySlug ?? "",
    q: filters.q,
    brand: filters.brand,
    min_price: filters.min_price,
    max_price: filters.max_price,
    in_stock: filters.in_stock,
    featured: filters.featured,
    sort: filters.sort,
    page: filters.page,
  });

  const { data, isFetching } = useQuery({
    queryKey: ["catalog-products", currentQueryKey],
    queryFn: async () => {
      const { data: res, error } = await api.GET("/api/v1/products", {
        params: {
          query: {
            category: categorySlug || undefined,
            q: filters.q || undefined,
            brand: filters.brand || undefined,
            min_price: filters.min_price ?? undefined,
            max_price: filters.max_price ?? undefined,
            in_stock: filters.in_stock ? true : undefined,
            featured: filters.featured ? true : undefined,
            sort: filters.sort || "newest",
            page: filters.page,
            limit: 12,
          },
        },
      });
      if (error || !res) {
        throw new Error("Không thể tải danh sách sản phẩm.");
      }
      return res;
    },
    initialData:
      currentQueryKey === initialQueryKey
        ? { data: initialProducts, pagination: initialPagination }
        : undefined,
  });

  const products = data?.data ?? [];
  const pagination = data?.pagination ?? initialPagination;

  const toggleBrand = (slug: string) => {
    const next = selectedBrands.includes(slug)
      ? selectedBrands.filter((b) => b !== slug)
      : [...selectedBrands, slug];
    setFilters({ brand: next.join(",") || null, page: 1 });
  };

  const applyPriceRange = (min: number | null, max: number | null) => {
    setManualMin(min ? String(min) : "");
    setManualMax(max ? String(max) : "");
    setFilters({ min_price: min, max_price: max, page: 1 });
  };

  const applyManualPrice = (e: React.FormEvent) => {
    e.preventDefault();
    const minVal = manualMin.trim() ? Number(manualMin.trim()) : null;
    const maxVal = manualMax.trim() ? Number(manualMax.trim()) : null;
    setFilters({
      min_price: minVal && !Number.isNaN(minVal) ? minVal : null,
      max_price: maxVal && !Number.isNaN(maxVal) ? maxVal : null,
      page: 1,
    });
  };

  const clearAllFilters = () => {
    setManualMin("");
    setManualMax("");
    setFilters({
      brand: null,
      min_price: null,
      max_price: null,
      in_stock: null,
      featured: null,
      sort: "newest",
      page: 1,
    });
  };

  const hasActiveFilters =
    selectedBrands.length > 0 ||
    filters.min_price !== null ||
    filters.max_price !== null ||
    filters.in_stock ||
    filters.featured;

  const filterPanel = (
    <div className="space-y-6">
      {/* Brands */}
      <div>
        <h3 className="mb-3 text-sm font-semibold text-foreground">Thương hiệu</h3>
        <div className="space-y-2.5">
          {brands.map((b) => {
            const checked = selectedBrands.includes(b.slug);
            return (
              <label
                key={b.id}
                className="flex cursor-pointer items-center gap-2.5 text-sm text-foreground/80 hover:text-foreground"
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={() => toggleBrand(b.slug)}
                />
                <span>{b.name}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Price presets & manual */}
      <div className="border-t border-border pt-5">
        <h3 className="mb-3 text-sm font-semibold text-foreground">Khoảng giá</h3>
        <div className="grid grid-cols-1 gap-1.5">
          {PRICE_PRESETS.map((preset) => {
            const isSelected =
              filters.min_price === preset.min && filters.max_price === preset.max;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() =>
                  isSelected
                    ? applyPriceRange(null, null)
                    : applyPriceRange(preset.min, preset.max)
                }
                className={`rounded-lg border px-3 py-1.5 text-left text-xs font-medium transition-colors ${
                  isSelected
                    ? "border-blue-600 bg-blue-50 font-semibold text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300"
                    : "border-border bg-card text-foreground/80 hover:border-foreground/30"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={applyManualPrice} className="mt-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              placeholder="Từ (VNĐ)"
              value={manualMin}
              onChange={(e) => setManualMin(e.target.value)}
              className="h-8 text-xs tabular-nums"
            />
            <Input
              type="number"
              placeholder="Đến (VNĐ)"
              value={manualMax}
              onChange={(e) => setManualMax(e.target.value)}
              className="h-8 text-xs tabular-nums"
            />
          </div>
          <Button type="submit" variant="outline" size="sm" className="w-full">
            Áp dụng mức giá
          </Button>
        </form>
      </div>

      {/* In Stock switch */}
      <div className="border-t border-border pt-5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="in-stock-filter" className="text-sm font-medium text-foreground/80">
            Chỉ hiện hàng còn kho
          </Label>
          <Switch
            id="in-stock-filter"
            checked={filters.in_stock}
            onCheckedChange={(checked) =>
              setFilters({ in_stock: checked || null, page: 1 })
            }
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Breadcrumb & Header */}
      <nav className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        {breadcrumbs.map((bc, i) => (
          <span key={bc.label} className="inline-flex items-center gap-1.5">
            {i > 0 && <span>/</span>}
            {bc.href ? (
              <Link href={bc.href} className="hover:text-blue-600 dark:hover:text-blue-400">
                {bc.label}
              </Link>
            ) : (
              <span className="font-medium text-foreground">{bc.label}</span>
            )}
          </span>
        ))}
      </nav>

      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-medium tracking-tight text-foreground md:text-3xl">
          {title}
        </h1>
        <span className="text-sm text-muted-foreground tabular-nums">
          {pagination.total} sản phẩm
        </span>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden w-[260px] shrink-0 lg:block">
          <div className="rounded-xl border border-border bg-card p-5">
            {filterPanel}
          </div>
        </aside>

        {/* Main Grid Area */}
        <div className="min-w-0 flex-1">
          {/* Toolbar */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <Sheet open={mobileFilterOpen} onOpenChange={setMobileFilterOpen}>
                <SheetTrigger
                  render={
                    <Button variant="outline" size="sm" className="lg:hidden" />
                  }
                >
                  <SlidersHorizontal className="h-4 w-4" strokeWidth={1.5} />
                  <span>Bộ lọc</span>
                </SheetTrigger>
                <SheetContent side="left" className="w-80 overflow-y-auto">
                  <SheetHeader className="border-b border-border pb-3">
                    <SheetTitle>Bộ lọc sản phẩm</SheetTitle>
                  </SheetHeader>
                  <div className="p-4">{filterPanel}</div>
                </SheetContent>
              </Sheet>

              {selectedBrands.map((slug) => {
                const label = brands.find((b) => b.slug === slug)?.name ?? slug;
                return (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => toggleBrand(slug)}
                    className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-950/70"
                  >
                    <span>{label}</span>
                    <X className="h-3 w-3" />
                  </button>
                );
              })}

              {(filters.min_price !== null || filters.max_price !== null) && (
                <button
                  type="button"
                  onClick={() => applyPriceRange(null, null)}
                  className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 tabular-nums hover:bg-blue-100 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-950/70"
                >
                  <span>
                    {filters.min_price ? formatVnd(filters.min_price) : "0 ₫"} –{" "}
                    {filters.max_price ? formatVnd(filters.max_price) : "Trở lên"}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              )}

              {filters.in_stock && (
                <button
                  type="button"
                  onClick={() => setFilters({ in_stock: null, page: 1 })}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                >
                  <span>Còn hàng</span>
                  <X className="h-3 w-3" />
                </button>
              )}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                >
                  Xóa tất cả bộ lọc
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Sắp xếp:</span>
              <Select
                value={filters.sort}
                onValueChange={(val) =>
                  setFilters({ sort: val || "newest", page: 1 })
                }
              >
                <SelectTrigger className="h-8 w-40 text-xs">
                  <SelectValue>{SORT_LABELS[filters.sort] ?? "Mới nhất"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Mới nhất</SelectItem>
                  <SelectItem value="price_asc">Giá tăng dần</SelectItem>
                  <SelectItem value="price_desc">Giá giảm dần</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Grid */}
          {isFetching && !data ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="overflow-hidden rounded-xl border border-border bg-card p-4"
                >
                  <Skeleton className="aspect-square w-full rounded-lg" />
                  <Skeleton className="mt-4 h-3 w-16" />
                  <Skeleton className="mt-2 h-4 w-full" />
                  <Skeleton className="mt-2 h-5 w-24" />
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <EmptyState
              title="Không tìm thấy sản phẩm phù hợp"
              description="Thử bỏ bớt điều kiện lọc hoặc tìm với từ khóa khác."
              ctaLabel="Đặt lại bộ lọc"
              onCtaClick={clearAllFilters}
            />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {/* Pagination */}
              {pagination.total_pages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pagination.page <= 1}
                    onClick={() => setFilters({ page: pagination.page - 1 })}
                  >
                    Trang trước
                  </Button>
                  <span className="px-3 text-sm text-muted-foreground tabular-nums">
                    Trang {pagination.page} / {pagination.total_pages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pagination.page >= pagination.total_pages}
                    onClick={() => setFilters({ page: pagination.page + 1 })}
                  >
                    Trang sau
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
