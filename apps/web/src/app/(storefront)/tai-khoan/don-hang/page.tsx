"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Package } from "lucide-react";
import { api, extractApiError, type ApiSchemas } from "@/lib/api-client";
import { formatDateTime, formatVnd } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";

type OrderStatus = ApiSchemas["OrderStatus"];

const TABS: Array<{ value: string; label: string }> = [
  { value: "ALL", label: "Tất cả" },
  { value: "PENDING", label: "Chờ xác nhận" },
  { value: "CONFIRMED", label: "Đã xác nhận" },
  { value: "SHIPPING", label: "Đang giao" },
  { value: "DELIVERED", label: "Đã giao" },
  { value: "CANCELLED", label: "Đã hủy" },
];

export default function CustomerOrdersPage() {
  const [statusTab, setStatusTab] = useState("ALL");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["orders", "me", statusTab, page],
    queryFn: async () => {
      const { data: res, error } = await api.GET("/api/v1/orders", {
        params: {
          query: {
            status:
              statusTab === "ALL" ? undefined : (statusTab as OrderStatus),
            page,
            limit: 10,
          },
        },
      });
      if (error || !res) throw new Error(extractApiError(error).message);
      return res;
    },
  });

  const orders = data?.data ?? [];
  const pagination = data?.pagination;

  return (
    <Card className="border-border bg-card">
      <CardHeader>
        <CardTitle className="text-xl font-medium text-foreground">
          Đơn hàng của tôi
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <Tabs
          value={statusTab}
          onValueChange={(v) => {
            setStatusTab(String(v));
            setPage(1);
          }}
        >
          <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 bg-muted p-1">
            {TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value} className="text-xs sm:text-sm">
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        ) : orders.length === 0 ? (
          <EmptyState
            title="Chưa có đơn hàng nào"
            description="Các đơn hàng bạn đã đặt sẽ xuất hiện tại đây để bạn theo dõi tiến trình."
            ctaLabel="Mua sắm ngay"
            ctaHref="/"
            icon={<Package className="h-12 w-12 text-muted-foreground/50" strokeWidth={1.5} />}
          />
        ) : (
          <div className="space-y-3">
            {orders.map((order) => (
              <div
                key={order.id}
                className="rounded-xl border border-border p-4 transition-colors hover:border-foreground/25"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-mono font-medium text-foreground">
                      {order.order_code}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      • {formatDateTime(order.created_at)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <OrderStatusBadge status={order.order_status} />
                    <PaymentStatusBadge status={order.payment_status} />
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-sm">
                  {order.preview_items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between text-foreground/85"
                    >
                      <span className="truncate pr-4">
                        {item.product_name_snapshot}{" "}
                        {item.variant_name_snapshot
                          ? `(${item.variant_name_snapshot})`
                          : ""}{" "}
                        × {item.quantity}
                      </span>
                      <span className="shrink-0 font-medium tabular-nums">
                        {formatVnd(item.line_total)}
                      </span>
                    </div>
                  ))}
                  {order.items_count > order.preview_items.length && (
                    <p className="text-xs text-muted-foreground">
                      Và các sản phẩm khác (tổng {order.items_count} sản phẩm)
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                  <div className="text-sm">
                    <span className="text-muted-foreground">Tổng tiền: </span>
                    <span className="text-base font-medium text-foreground tabular-nums">
                      {formatVnd(order.total_amount)}
                    </span>
                  </div>
                  <Button nativeButton={false}
                    variant="outline"
                    size="sm"
                    render={<Link href={`/tai-khoan/don-hang/${order.id}`} />}
                  >
                    <span>Xem chi tiết</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {pagination && pagination.total_pages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Trang trước
            </Button>
            <span className="text-xs text-muted-foreground tabular-nums">
              Trang {pagination.page} / {pagination.total_pages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pagination.total_pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Trang sau
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
