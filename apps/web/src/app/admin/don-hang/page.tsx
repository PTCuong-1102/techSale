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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SortableDataTable } from "@/components/arc/sortable-data-table/sortable-data-table";
import { EmptyState as ArcEmptyState } from "@/components/arc/empty-state/empty-state";
import { Skeleton as ArcSkeleton } from "@/components/arc/skeleton/skeleton";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/shared/status-badge";

type OrderStatus = ApiSchemas["OrderStatus"];
type PaymentStatus = ApiSchemas["PaymentStatus"];

type StatusTab = "ALL" | OrderStatus;
type PaymentFilter = "ALL" | PaymentStatus;
type Order = ApiSchemas["AdminOrderListItemDto"];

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
        <ArcSkeleton lines={6} label="Đang tải đơn hàng" />
      ) : orders.length === 0 ? (
        <ArcEmptyState
          label="Danh sách đơn hàng"
          icon={<ShoppingBag size={24} />}
          title="Chưa có đơn hàng nào"
          description="Các đơn hàng mới sẽ xuất hiện ở đây sau khi khách đặt hàng."
          action={
            statusTab !== "ALL" || paymentFilter !== "ALL" || debouncedQ ? (
              <Button
                variant="outline"
                onClick={() => {
                  setSearchInput("");
                  setDebouncedQ("");
                  setPaymentFilter("ALL");
                  handleTabChange("ALL");
                }}
              >
                Xem tất cả đơn hàng
              </Button>
            ) : undefined
          }
        />
      ) : (
        <SortableDataTable<Order>
          key={`orders-${orders.length}-${orders[0]?.id ?? ""}`}
          rows={orders}
          rowKey="id"
          caption="Danh sách đơn hàng"
          emptyMessage="Không có đơn hàng để hiển thị"
          defaultSort={{ key: "created_at", direction: "desc" }}
          columns={[
            {
              key: "order_code",
              label: "Mã đơn",
              width: 120,
              render: (_value, order) => (
                <Link
                  href={`/admin/don-hang/${order.id}`}
                  className="font-mono text-xs text-foreground hover:underline"
                >
                  {order.order_code}
                </Link>
              ),
            },
            {
              key: "created_at",
              label: "Ngày đặt",
              width: 130,
              render: (value) => (
                <span className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                  {formatDateTime(String(value))}
                </span>
              ),
            },
            {
              key: "customer_name",
              label: "Khách hàng",
              width: 150,
              render: (_value, order) => (
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {order.customer_name}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {order.customer_phone}
                  </p>
                </div>
              ),
            },
            {
              key: "payment_method",
              label: "Thanh toán",
              width: 190,
              render: (_value, order) => (
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <span className="font-mono text-xs text-foreground/80">
                    {order.payment_method}
                  </span>
                  <PaymentStatusBadge status={order.payment_status} />
                </div>
              ),
            },
            {
              key: "order_status",
              label: "Trạng thái",
              width: 140,
              render: (value) => (
                <OrderStatusBadge status={String(value)} />
              ),
            },
            {
              key: "total_amount",
              label: "Tổng tiền",
              numeric: true,
              width: 140,
              render: (value) => (
                <span className="font-medium text-foreground tabular-nums whitespace-nowrap">
                  {formatVnd(Number(value))}
                </span>
              ),
            },
            {
              key: "actions",
              label: "Thao tác",
              sortable: false,
              width: 100,
              render: (_value, order) => (
                <Button
                  variant="outline"
                  size="xs"
                  nativeButton={false}
                  render={<Link href={`/admin/don-hang/${order.id}`} />}
                >
                  <Eye className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Chi tiết</span>
                </Button>
              ),
            },
          ]}
        />
      )}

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
