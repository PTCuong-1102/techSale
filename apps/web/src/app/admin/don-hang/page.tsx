"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Search,
  ShoppingBag,
} from "lucide-react";
import { api, type ApiSchemas } from "@/lib/api-client";
import { formatDateTime, formatVnd } from "@/lib/format";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/shared/empty-state";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/shared/status-badge";

type OrderStatus = ApiSchemas["OrderStatus"];
type PaymentStatus = ApiSchemas["PaymentStatus"];

type StatusTab = "ALL" | OrderStatus;
type PaymentFilter = "ALL" | PaymentStatus;

const ORDER_TABS: Array<{ value: StatusTab; label: string }> = [
  { value: "ALL", label: "Tất cả" },
  { value: "PENDING", label: "Chờ xác nhận" },
  { value: "CONFIRMED", label: "Đã xác nhận" },
  { value: "SHIPPING", label: "Đang giao" },
  { value: "DELIVERED", label: "Hoàn thành" },
  { value: "CANCELLED", label: "Đã hủy" },
  { value: "RETURNED", label: "Hoàn hàng" },
];

const VALID_STATUSES = new Set<string>([
  "PENDING",
  "CONFIRMED",
  "SHIPPING",
  "DELIVERED",
  "CANCELLED",
  "RETURNED",
]);

const PAYMENT_STATUS_LABELS: Record<PaymentFilter, string> = {
  ALL: "Tất cả thanh toán",
  UNPAID: "Chưa thanh toán",
  PAID: "Đã thanh toán",
  FAILED: "Thanh toán lỗi",
  REFUNDED: "Đã hoàn tiền",
};

function AdminOrdersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlStatusParam = searchParams.get("status");
  const statusTab: StatusTab =
    urlStatusParam && VALID_STATUSES.has(urlStatusParam)
      ? (urlStatusParam as OrderStatus)
      : "ALL";

  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const handleTabChange = (next: StatusTab) => {
    setPage(1);
    if (next === "ALL") {
      router.replace("/admin/don-hang");
    } else {
      router.replace(`/admin/don-hang?status=${next}`);
    }
  };

  const ordersQuery = useQuery({
    queryKey: [
      "admin",
      "orders",
      { statusTab, paymentFilter, q: debouncedQ, page },
    ],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/admin/orders", {
        params: {
          query: {
            status: statusTab === "ALL" ? undefined : statusTab,
            payment_status:
              paymentFilter === "ALL" ? undefined : paymentFilter,
            q: debouncedQ || undefined,
            page,
            limit: 15,
          },
        },
      });
      if (error) throw error;
      return data;
    },
  });

  const orders = ordersQuery.data?.data ?? [];
  const pagination = ordersQuery.data?.pagination;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-medium tracking-tight text-foreground">
          Quản lý Đơn hàng
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Theo dõi, xác nhận, bàn giao vận chuyển và đối soát thanh toán đơn
          hàng.
        </p>
      </div>

      {/* Status Tabs + Search + Payment Filter */}
      <div className="space-y-4 rounded-xl border border-border bg-card p-4">
        <div className="overflow-x-auto pb-1">
          <Tabs
            value={statusTab}
            onValueChange={(val) => {
              if (val) handleTabChange(val as StatusTab);
            }}
          >
            <TabsList className="h-auto flex-wrap justify-start gap-1 bg-muted p-1">
              {ORDER_TABS.map((tab) => (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  className="px-3 py-1.5 text-xs sm:text-sm"
                >
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="relative sm:col-span-8">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              strokeWidth={1.5}
            />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm theo mã đơn hàng (TS-...), tên hoặc SĐT khách hàng..."
              className="pl-9"
            />
          </div>

          <div className="sm:col-span-4">
            <Select
              value={paymentFilter}
              onValueChange={(val) => {
                if (val) {
                  setPaymentFilter(val as PaymentFilter);
                  setPage(1);
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue>
                  {(val: string | null) =>
                    PAYMENT_STATUS_LABELS[(val as PaymentFilter) || "ALL"]
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả thanh toán</SelectItem>
                <SelectItem value="UNPAID">Chưa thanh toán</SelectItem>
                <SelectItem value="PAID">Đã thanh toán</SelectItem>
                <SelectItem value="FAILED">Thanh toán lỗi</SelectItem>
                <SelectItem value="REFUNDED">Đã hoàn tiền</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Orders Table */}
      {ordersQuery.isLoading ? (
        <div className="space-y-3 rounded-xl border border-border bg-card p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          title="Không có đơn hàng nào"
          description="Không tìm thấy đơn hàng phù hợp với bộ lọc hiện tại."
          ctaLabel={
            statusTab !== "ALL" || paymentFilter !== "ALL" || debouncedQ
              ? "Xem tất cả đơn hàng"
              : undefined
          }
          onCtaClick={() => {
            setSearchInput("");
            setDebouncedQ("");
            setPaymentFilter("ALL");
            handleTabChange("ALL");
          }}
          icon={<ShoppingBag className="h-12 w-12" strokeWidth={1.5} />}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-muted/50">
                <TableHead className="px-4 text-xs text-muted-foreground">
                  Mã đơn
                </TableHead>
                <TableHead className="px-4 text-xs text-muted-foreground">
                  Ngày đặt
                </TableHead>
                <TableHead className="px-4 text-xs text-muted-foreground">
                  Khách hàng
                </TableHead>
                <TableHead className="px-4 text-xs text-muted-foreground">
                  Phương thức & Thanh toán
                </TableHead>
                <TableHead className="px-4 text-xs text-muted-foreground">
                  Trạng thái đơn
                </TableHead>
                <TableHead className="px-4 text-right text-xs text-muted-foreground">
                  Tổng tiền
                </TableHead>
                <TableHead className="px-4 text-right text-xs text-muted-foreground">
                  Thao tác
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((order) => (
                <TableRow key={order.id}>
                  <TableCell className="px-4 py-3 font-mono text-xs font-semibold text-foreground">
                    <Link
                      href={`/admin/don-hang/${order.id}`}
                      className="hover:text-blue-600 hover:underline dark:hover:text-blue-400"
                    >
                      {order.order_code}
                    </Link>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                    {formatDateTime(order.created_at)}
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <p className="text-sm font-medium text-foreground">
                      {order.customer_name}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {order.customer_phone}
                    </p>
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-xs font-medium text-foreground/80">
                        {order.payment_method}
                      </span>
                      <PaymentStatusBadge status={order.payment_status} />
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <OrderStatusBadge status={order.order_status} />
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right font-semibold text-foreground tabular-nums">
                    {formatVnd(order.total_amount)}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    <Button
                      variant="outline"
                      size="xs"
                      nativeButton={false}
                      render={<Link href={`/admin/don-hang/${order.id}`} />}
                      className="border-border"
                    >
                      <Eye className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Chi tiết</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {pagination && pagination.total_pages > 1 && (
            <div className="flex items-center justify-between border-t border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
              <span className="tabular-nums">
                Trang {pagination.page} / {pagination.total_pages} (
                {pagination.total} đơn hàng)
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

export default function AdminOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      }
    >
      <AdminOrdersContent />
    </Suspense>
  );
}
