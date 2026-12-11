"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Loader2, XCircle } from "lucide-react";
import { api, extractApiError } from "@/lib/api-client";
import { formatDateTime, formatVnd } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/shared/status-badge";
import { toast } from "sonner";

const STEPS = [
  { key: "PENDING", label: "Chờ xác nhận" },
  { key: "CONFIRMED", label: "Đã xác nhận" },
  { key: "SHIPPING", label: "Đang giao" },
  { key: "DELIVERED", label: "Hoàn thành" },
];

export default function CustomerOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;
  const queryClient = useQueryClient();

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ["orders", "me", orderId],
    enabled: Boolean(orderId),
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/orders/{id}", {
        params: { path: { id: orderId } },
      });
      if (error || !data) throw new Error(extractApiError(error).message);
      return data.data;
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      const { error } = await api.POST("/api/v1/orders/{id}/cancel", {
        params: { path: { id: orderId } },
        body: { cancel_reason: cancelReason.trim() || null },
      });
      if (error) throw new Error(extractApiError(error).message);
    },
    onSuccess: () => {
      setCancelOpen(false);
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      toast.success("Đã hủy đơn hàng và hoàn lại tồn kho");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) {
    return <Skeleton className="h-96 w-full rounded-xl" />;
  }

  if (isError || !order) {
    return (
      <EmptyState
        title="Không thể tải đơn hàng"
        description="Đơn hàng không tồn tại, không thuộc tài khoản của bạn hoặc đã xảy ra lỗi khi tải dữ liệu."
        ctaLabel="Về danh sách đơn hàng"
        ctaHref="/tai-khoan/don-hang"
      />
    );
  }

  const isTerminatedBad =
    order.order_status === "CANCELLED" || order.order_status === "RETURNED";
  const currentStepIdx = STEPS.findIndex((s) => s.key === order.order_status);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/tai-khoan/don-hang"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-blue-600 dark:hover:text-blue-400"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại danh sách đơn hàng</span>
        </Link>

        {order.order_status === "PENDING" && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setCancelOpen(true)}
          >
            Hủy đơn hàng
          </Button>
        )}
      </div>

      <Card className="border-border bg-card">
        <CardHeader className="border-b border-border">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="font-mono text-lg font-bold text-foreground">
                Đơn hàng #{order.order_code}
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Đặt lúc {formatDateTime(order.created_at)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <OrderStatusBadge status={order.order_status} />
              <PaymentStatusBadge status={order.payment_status} />
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-6 pt-6">
          {/* Order Stepper */}
          {isTerminatedBad ? (
            <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="font-semibold">
                  {order.order_status === "CANCELLED"
                    ? "Đơn hàng đã bị hủy"
                    : "Đơn hàng đã hoàn trả"}
                </p>
                {order.cancel_reason && (
                  <p className="mt-0.5 text-xs text-rose-700 dark:text-rose-300">
                    Lý do: {order.cancel_reason}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {STEPS.map((step, idx) => {
                const done = idx <= currentStepIdx;
                return (
                  <div
                    key={step.key}
                    className={`flex items-center gap-2.5 rounded-xl border p-3 ${
                      done
                        ? "border-blue-200 bg-blue-50/70 text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-300"
                        : "border-border bg-muted/50 text-muted-foreground"
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        done
                          ? "bg-blue-600 text-white"
                          : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                    </span>
                    <span className="text-xs font-semibold sm:text-sm">
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Address & Payment */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-border p-4 text-sm">
              <p className="text-xs font-medium text-muted-foreground">
                Địa chỉ nhận hàng
              </p>
              <p className="mt-2 font-semibold text-foreground">
                {order.shipping_address_snapshot.recipient_name} •{" "}
                {order.shipping_address_snapshot.phone}
              </p>
              <p className="mt-1 text-muted-foreground">
                {order.shipping_address_snapshot.street_address},{" "}
                {order.shipping_address_snapshot.ward},{" "}
                {order.shipping_address_snapshot.district},{" "}
                {order.shipping_address_snapshot.province}
              </p>
              {order.note && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Ghi chú: {order.note}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-border p-4 text-sm">
              <p className="text-xs font-medium text-muted-foreground">
                Thanh toán
              </p>
              <p className="mt-2 font-medium text-foreground">
                Phương thức:{" "}
                {order.payment_method === "COD"
                  ? "Thanh toán khi nhận hàng (COD)"
                  : "Thanh toán Online (VietQR)"}
              </p>
              <div className="mt-2 space-y-1 text-muted-foreground">
                <div className="flex justify-between">
                  <span>Tạm tính:</span>
                  <span className="tabular-nums">{formatVnd(order.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Phí vận chuyển:</span>
                  <span className="tabular-nums">
                    {order.shipping_fee === 0
                      ? "Miễn phí"
                      : formatVnd(order.shipping_fee)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-border pt-1.5 font-bold text-foreground">
                  <span>Tổng cộng:</span>
                  <span className="text-base text-red-600 tabular-nums dark:text-red-400">
                    {formatVnd(order.total_amount)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Items table */}
          <div className="overflow-hidden rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Sản phẩm</th>
                  <th className="px-4 py-3">Mã SKU</th>
                  <th className="px-4 py-3 text-right">Đơn giá</th>
                  <th className="px-4 py-3 text-right">SL</th>
                  <th className="px-4 py-3 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {item.product_name_snapshot}
                      </p>
                      {item.variant_name_snapshot && (
                        <p className="text-xs text-muted-foreground">
                          {item.variant_name_snapshot}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {item.sku_snapshot}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatVnd(item.unit_price)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {item.quantity}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-foreground tabular-nums">
                      {formatVnd(item.line_total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xác nhận hủy đơn hàng</DialogTitle>
            <DialogDescription>
              Đơn hàng #{order.order_code} sẽ bị hủy và toàn bộ sản phẩm sẽ được hoàn lại kho.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="cancel_reason">Lý do hủy đơn (tùy chọn)</Label>
            <Textarea
              id="cancel_reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Ví dụ: Đặt nhầm cấu hình máy, muốn đổi địa chỉ..."
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>
              Đóng
            </Button>
            <Button
              variant="destructive"
              disabled={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              {cancelMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang hủy...</span>
                </>
              ) : (
                "Xác nhận hủy đơn"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
