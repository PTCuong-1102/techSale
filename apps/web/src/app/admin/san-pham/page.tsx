"use client";

import Image from "next/image";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Package,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { api, extractApiError } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";

const ALL_VALUE = "__all__";

export default function AdminProductsPage() {
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [categoryId, setCategoryId] = useState<string>(ALL_VALUE);
  const [brandId, setBrandId] = useState<string>(ALL_VALUE);
  const [activeFilter, setActiveFilter] = useState<string>(ALL_VALUE);
  const [page, setPage] = useState(1);
  const [patchingKey, setPatchingKey] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const categoriesQuery = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/admin/categories");
      if (error) throw error;
      return data.data;
    },
  });

  const brandsQuery = useQuery({
    queryKey: ["admin", "brands"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/admin/brands");
      if (error) throw error;
      return data.data;
    },
  });

  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data]
  );
  const brands = useMemo(() => brandsQuery.data ?? [], [brandsQuery.data]);

  const categoryNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of categories) map[c.id] = c.name;
    return map;
  }, [categories]);

  const brandNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const b of brands) map[b.id] = b.name;
    return map;
  }, [brands]);

  const productsQuery = useQuery({
    queryKey: [
      "admin",
      "products",
      {
        q: debouncedQ,
        categoryId,
        brandId,
        activeFilter,
        page,
      },
    ],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/admin/products", {
        params: {
          query: {
            q: debouncedQ || undefined,
            category_id: categoryId === ALL_VALUE ? undefined : categoryId,
            brand_id: brandId === ALL_VALUE ? undefined : brandId,
            is_active:
              activeFilter === ALL_VALUE
                ? undefined
                : activeFilter === "true",
            page,
            limit: 15,
          },
        },
      });
      if (error) throw error;
      return data;
    },
  });

  const patchStatusMutation = useMutation({
    mutationFn: async ({
      id,
      field,
      value,
    }: {
      id: string;
      field: "is_active" | "is_featured";
      value: boolean;
    }) => {
      setPatchingKey(`${id}:${field}`);
      const body =
        field === "is_active" ? { is_active: value } : { is_featured: value };
      const { data, error } = await api.PATCH(
        "/api/v1/admin/products/{id}/status",
        {
          params: { path: { id } },
          body,
        }
      );
      if (error) throw error;
      return data.data;
    },
    onSuccess: (updated, vars) => {
      if (vars.field === "is_active") {
        toast.success(
          updated.is_active
            ? `Đã hiển thị sản phẩm "${updated.name}".`
            : `Đã ẩn sản phẩm "${updated.name}".`
        );
      } else {
        toast.success(
          updated.is_featured
            ? `Đã gắn nổi bật cho "${updated.name}".`
            : `Đã bỏ nổi bật cho "${updated.name}".`
        );
      }
      queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    },
    onError: (err) => {
      const parsed = extractApiError(err, "Không thể cập nhật trạng thái.");
      toast.error(parsed.message);
    },
    onSettled: () => {
      setPatchingKey(null);
    },
  });

  const products = productsQuery.data?.data ?? [];
  const pagination = productsQuery.data?.pagination;

  const resetFilters = () => {
    setSearchInput("");
    setDebouncedQ("");
    setCategoryId(ALL_VALUE);
    setBrandId(ALL_VALUE);
    setActiveFilter(ALL_VALUE);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium tracking-tight text-foreground">
            Quản lý Sản phẩm
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quản lý danh mục sản phẩm, biến thể SKU, giá bán và tồn kho.
          </p>
        </div>
        <Button
          nativeButton={false}
          render={<Link href="/admin/san-pham/moi" />}
          className="bg-cobalt text-white dark:bg-electric dark:text-white-100 hover:bg-cobalt/90 dark:hover:bg-electric/90"
        >
          <Plus className="h-4 w-4" strokeWidth={1.5} />
          <span>Thêm sản phẩm</span>
        </Button>
      </div>

      {/* Filters Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-12">
        <div className="relative lg:col-span-5">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            strokeWidth={1.5}
          />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm theo tên sản phẩm hoặc mã SKU..."
            className="pl-9"
          />
        </div>

        <div className="lg:col-span-3">
          <Select
            value={categoryId}
            onValueChange={(val) => {
              if (val) {
                setCategoryId(val);
                setPage(1);
              }
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue>
                {(val: string | null) =>
                  !val || val === ALL_VALUE
                    ? "Tất cả danh mục"
                    : categoryNameMap[val] ?? "Danh mục"
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_VALUE}>Tất cả danh mục</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.parent_id ? `↳ ${c.name}` : c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="lg:col-span-2">
          <Select
            value={brandId}
            onValueChange={(val) => {
              if (val) {
                setBrandId(val);
                setPage(1);
              }
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue>
                {(val: string | null) =>
                  !val || val === ALL_VALUE
                    ? "Tất cả hãng"
                    : brandNameMap[val] ?? "Thương hiệu"
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_VALUE}>Tất cả hãng</SelectItem>
              {brands.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="lg:col-span-2">
          <Select
            value={activeFilter}
            onValueChange={(val) => {
              if (val) {
                setActiveFilter(val);
                setPage(1);
              }
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue>
                {(val: string | null) => {
                  if (val === "true") return "Đang bán";
                  if (val === "false") return "Đang ẩn";
                  return "Tất cả trạng thái";
                }}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_VALUE}>Tất cả trạng thái</SelectItem>
              <SelectItem value="true">Đang bán</SelectItem>
              <SelectItem value="false">Đang ẩn</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Product Table */}
      {productsQuery.isLoading ? (
        <div className="space-y-3 rounded-xl border border-border bg-card p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          title="Không tìm thấy sản phẩm"
          description={
            debouncedQ ||
            categoryId !== ALL_VALUE ||
            brandId !== ALL_VALUE ||
            activeFilter !== ALL_VALUE
              ? "Không có sản phẩm nào khớp với điều kiện lọc hiện tại."
              : "Chưa có sản phẩm nào trong hệ thống. Hãy thêm sản phẩm đầu tiên."
          }
          ctaLabel={
            debouncedQ ||
            categoryId !== ALL_VALUE ||
            brandId !== ALL_VALUE ||
            activeFilter !== ALL_VALUE
              ? "Xóa bộ lọc"
              : "+ Thêm sản phẩm"
          }
          onCtaClick={
            debouncedQ ||
            categoryId !== ALL_VALUE ||
            brandId !== ALL_VALUE ||
            activeFilter !== ALL_VALUE
              ? resetFilters
              : undefined
          }
          ctaHref={
            debouncedQ ||
            categoryId !== ALL_VALUE ||
            brandId !== ALL_VALUE ||
            activeFilter !== ALL_VALUE
              ? undefined
              : "/admin/san-pham/moi"
          }
          icon={<Package className="h-12 w-12" strokeWidth={1.5} />}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-muted/50">
                <TableHead className="px-4 text-xs text-muted-foreground">
                  Sản phẩm
                </TableHead>
                <TableHead className="px-4 text-xs text-muted-foreground">
                  Danh mục / Hãng
                </TableHead>
                <TableHead className="px-4 text-right text-xs text-muted-foreground">
                  Khoảng giá bán
                </TableHead>
                <TableHead className="px-4 text-right text-xs text-muted-foreground">
                  Tổng tồn kho
                </TableHead>
                <TableHead className="px-4 text-center text-xs text-muted-foreground">
                  Nổi bật
                </TableHead>
                <TableHead className="px-4 text-center text-xs text-muted-foreground">
                  Hiển thị
                </TableHead>
                <TableHead className="px-4 text-right text-xs text-muted-foreground">
                  Thao tác
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((p) => {
                const samePrice = p.min_sale_price === p.max_sale_price;
                return (
                  <TableRow key={p.id}>
                    <TableCell className="px-4 py-3 whitespace-normal">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-border bg-muted/50 p-1 dark:bg-night-raised/70">
                          <Image
                            src={p.thumbnail_url}
                            alt={p.name}
                            width={48}
                            height={48}
                            className="h-full w-full object-contain"
                          />
                        </div>
                        <div className="min-w-0">
                          <Link
                            href={`/admin/san-pham/${p.id}`}
                            className="line-clamp-1 text-sm font-semibold text-foreground hover:text-ink dark:hover:text-cobalt"
                          >
                            {p.name}
                          </Link>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                            <span className="font-mono">{p.slug}</span>
                            <span>•</span>
                            <span className="tabular-nums">
                              {p.variants_count} biến thể
                            </span>
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <p className="text-sm font-medium text-foreground">
                        {p.category_name}
                      </p>
                      <p className="text-xs text-muted-foreground">{p.brand_name}</p>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <span className="text-sm font-semibold text-foreground tabular-nums">
                        {samePrice
                          ? formatVnd(p.min_sale_price)
                          : `${formatVnd(p.min_sale_price)} – ${formatVnd(p.max_sale_price)}`}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <span
                        className={
                          p.total_stock <= 0
                            ? "inline-flex items-center rounded-full border border-coral/30 bg-coral/10 px-2.5 py-0.5 text-xs font-semibold text-coral tabular-nums dark:border-coral/40 dark:bg-coral/20 dark:text-coral"
                            : p.total_stock <= 5
                              ? "inline-flex items-center rounded-full border border-cobalt/40 bg-cobalt/20 px-2.5 py-0.5 text-xs font-semibold text-ink tabular-nums dark:border-night-line dark:bg-night-raised dark:text-white-100"
                              : "inline-flex items-center rounded-full border border-teal/40 bg-teal/20 px-2.5 py-0.5 text-xs font-semibold text-ink tabular-nums dark:border-night-line dark:bg-night-raised dark:text-white-80"
                        }
                      >
                        {p.total_stock}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-center">
                      <div className="inline-flex items-center justify-center">
                        <Switch
                          checked={p.is_featured}
                          disabled={patchingKey === `${p.id}:is_featured`}
                          onCheckedChange={(checked) =>
                            patchStatusMutation.mutate({
                              id: p.id,
                              field: "is_featured",
                              value: checked,
                            })
                          }
                          aria-label={`Nổi bật ${p.name}`}
                        />
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-center">
                      <div className="inline-flex items-center justify-center">
                        <Switch
                          checked={p.is_active}
                          disabled={patchingKey === `${p.id}:is_active`}
                          onCheckedChange={(checked) =>
                            patchStatusMutation.mutate({
                              id: p.id,
                              field: "is_active",
                              value: checked,
                            })
                          }
                          aria-label={`Hiển thị ${p.name}`}
                        />
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <Button
                        variant="outline"
                        size="xs"
                        nativeButton={false}
                        render={<Link href={`/admin/san-pham/${p.id}`} />}
                        className="border-border"
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Sửa</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {/* Pagination */}
          {pagination && pagination.total_pages > 1 && (
            <div className="flex items-center justify-between border-t border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
              <span className="tabular-nums">
                Trang {pagination.page} / {pagination.total_pages} (
                {pagination.total} sản phẩm)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="xs"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Trước</span>
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  disabled={pagination.page >= pagination.total_pages}
                  onClick={() =>
                    setPage((prev) =>
                      Math.min(pagination.total_pages, prev + 1)
                    )
                  }
                >
                  <span>Sau</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
