"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Code2,
  Loader2,
  MapPin,
  Package,
  RotateCcw,
  Truck,
  User,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { api, extractApiError, type ApiSchemas } from "@/lib/api-client";
import { formatDateTime, formatVnd } from "@/lib/format";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/shared/status-badge";

type OrderStatus = ApiSchemas["OrderStatus"];
type PaymentTransactionDto = ApiSchemas["PaymentTransactionDto"];

const TX_STATUS_BADGE: Record<string, { label: string; className: string }> = {
  PENDING: {
    label: "Đang chờ",
    className:
      "border-cobalt/40 bg-cobalt/20 text-ink dark:border-night-line dark:bg-night-raised dark:text-white-100",
  },
  SUCCESS: {
    label: "Thành công",
    className:
      "border-teal/40 bg-teal/20 text-ink dark:border-night-line dark:bg-night-raised dark:text-white-80",
  },
  FAILED: {
    label: "Thất bại",
    className:
      "border-coral/30 bg-coral/10 text-coral dark:border-coral/40 dark:bg-coral/20 dark:text-coral",
  },
};

export default function AdminOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id;
  const queryClient = useQueryClient();

  const [onlineWarnOpen, setOnlineWarnOpen] = useState(false);
  const [reasonModal, setReasonModal] = useState<{
    open: boolean;
    targetStatus: "CANCELLED" | "RETURNED";
  }>({ open: false, targetStatus: "CANCELLED" });
  const [reasonText, setReasonText] = useState("");
  const [webhookTx, setWebhookTx] = useState<PaymentTransactionDto | null>(null);

  const orderQuery = useQuery({
    queryKey: ["admin", "order", orderId],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/admin/orders/{id}", {
        params: { path: { id: orderId } },
      });
      if (error) throw error;
      return data.data;
    },
    enabled: Boolean(orderId),
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({
      status,
      cancel_reason,
    }: {
      status: OrderStatus;
      cancel_reason?: string | null;
    }) => {
      const { data, error } = await api.PATCH(
        "/api/v1/admin/orders/{id}/status",
        {
          params: { path: { id: orderId } },
          body: {
            status,
            cancel_reason: cancel_reason ?? null,
          },
        }
      );
      if (error) throw error;
      return data.data;
    },
    onSuccess: (res) => {
      toast.success("Đã cập nhật trạng thái đơn hàng.");
      if (res.refund_required) {
        toast.warning(
          "Đơn hàng đã thanh toán trước đó — vui lòng thực hiện hoàn tiền thủ công cho khách."
        );
      }
      setOnlineWarnOpen(false);
      setReasonModal((prev) => ({ ...prev, open: false }));
      setReasonText("");
      queryClient.invalidateQueries({ queryKey: ["admin", "order", orderId] });
      queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    },
    onError: (err) => {
      const parsed = extractApiError(
        err,
        "Không thể chuyển trạng thái đơn hàng."
      );
      toast.error(parsed.message);
    },
  });

  if (orderQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <Skeleton className="h-64 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
          <div className="space-y-4 lg:col-span-4">
            <Skeleton className="h-52 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  const order = orderQuery.data;

  if (orderQuery.isError || !order) {
    return (
      <EmptyState
        title="Không tìm thấy đơn hàng"
        description="Đơn hàng không tồn tại hoặc đã xảy ra lỗi khi tải dữ liệu."
        ctaLabel="Quay lại danh sách đơn hàng"
        ctaHref="/admin/don-hang"
      />
    );
  }

  const addr = order.shipping_address_snapshot;
  const isTerminal =
    order.order_status === "DELIVERED" ||
    order.order_status === "CANCELLED" ||
    order.order_status === "RETURNED";

  const handleConfirmPending = () => {
    if (
      order.payment_method === "ONLINE" &&
      order.payment_status === "UNPAID"
    ) {
      setOnlineWarnOpen(true);
      return;
    }
    updateStatusMutation.mutate({ status: "CONFIRMED" });
  };

  const openReasonDialog = (targetStatus: "CANCELLED" | "RETURNED") => {
    setReasonText("");
    setReasonModal({ open: true, targetStatus });
  };

  const handleSubmitReason = () => {
    if (!reasonText.trim()) {
      toast.error("Vui lòng nhập lý do trước khi xác nhận.");
      return;
    }
    updateStatusMutation.mutate({
      status: reasonModal.targetStatus,
      cancel_reason: reasonText.trim(),
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-2xl font-medium tracking-tight text-foreground">
              {order.order_code}
            </h1>
            <OrderStatusBadge status={order.order_status} />
            <PaymentStatusBadge status={order.payment_status} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            Đặt lúc {formatDateTime(order.created_at)} • Cập nhật lần cuối{" "}
            {formatDateTime(order.updated_at)}
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link href="/admin/don-hang" />}
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          <span>Danh sách đơn hàng</span>
        </Button>
      </div>

      {/* Main 65% / 35% Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left (~65%): Order Items + Payment Transactions & Webhook */}
        <div className="space-y-6 lg:col-span-8">
          {/* Order Items Card */}
          <Card className="border border-border bg-card ring-0">
            <CardHeader className="flex flex-row items-center gap-2 border-b border-border pb-4">
              <Package className="h-5 w-5 text-ink dark:text-white-100" strokeWidth={1.5} />
              <CardTitle className="text-base font-semibold text-foreground">
                Sản phẩm trong đơn ({order.items.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow className="hover:bg-muted/50">
                    <TableHead className="px-4 text-xs text-muted-foreground">
                      Sản phẩm / SKU
                    </TableHead>
                    <TableHead className="px-4 text-right text-xs text-muted-foreground">
                      Đơn giá
                    </TableHead>
                    <TableHead className="px-4 text-right text-xs text-muted-foreground">
                      SL
                    </TableHead>
                    <TableHead className="px-4 text-right text-xs text-muted-foreground">
                      Thành tiền
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {order.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="px-4 py-3 whitespace-normal">
                        <p className="text-sm font-semibold text-foreground">
                          {item.product_name_snapshot}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span className="font-mono text-xs font-medium text-foreground/80">
                            {item.sku_snapshot}
                          </span>
                          {item.variant_name_snapshot && (
                            <>
                              <span>•</span>
                              <span>{item.variant_name_snapshot}</span>
                            </>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right text-sm text-foreground/80 tabular-nums">
                        {formatVnd(item.unit_price)}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right text-sm font-medium text-foreground tabular-nums">
                        x{item.quantity}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right text-sm font-semibold text-foreground tabular-nums">
                        {formatVnd(item.line_total)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {/* Totals Summary */}
              <div className="space-y-2 border-t border-border bg-muted/40 px-5 py-4 text-sm">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Tạm tính</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {formatVnd(order.subtotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Phí vận chuyển</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {order.shipping_fee === 0
                      ? "Miễn phí"
                      : formatVnd(order.shipping_fee)}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-border pt-2">
                  <span className="font-semibold text-foreground">
                    Tổng thanh toán
                  </span>
                  <span className="text-lg font-medium text-foreground tabular-nums">
                    {formatVnd(order.total_amount)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Payment Transactions & Webhook Logs */}
          <Card className="border border-border bg-card ring-0">
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border pb-4">
              <div className="flex items-center gap-2">
                <Code2 className="h-5 w-5 text-ink dark:text-white-100" strokeWidth={1.5} />
                <CardTitle className="text-base font-semibold text-foreground">
                  Lịch sử Giao dịch & Webhook ({order.transactions.length})
                </CardTitle>
              </div>
              <span className="rounded border border-border bg-muted/60 px-2 py-0.5 font-mono text-xs font-medium text-foreground/80">
                {order.payment_method}
              </span>
            </CardHeader>
            <CardContent className="p-0">
              {order.transactions.length === 0 ? (
                <div className="px-5 py-8 text-center text-sm text-muted-foreground">
                  Chưa có giao dịch cổng thanh toán nào (đơn COD hoặc chưa phát
                  sinh giao dịch).
                </div>
              ) : (
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow className="hover:bg-muted/50">
                      <TableHead className="px-4 text-xs text-muted-foreground">
                        Cổng / Mã GD
                      </TableHead>
                      <TableHead className="px-4 text-xs text-muted-foreground">
                        Trạng thái
                      </TableHead>
                      <TableHead className="px-4 text-right text-xs text-muted-foreground">
                        Số tiền
                      </TableHead>
                      <TableHead className="px-4 text-xs text-muted-foreground">
                        Thời gian
                      </TableHead>
                      <TableHead className="px-4 text-right text-xs text-muted-foreground">
                        Webhook
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {order.transactions.map((tx) => {
                      const badge = TX_STATUS_BADGE[tx.status] ?? {
                        label: tx.status,
                        className:
                          "border-border bg-secondary text-secondary-foreground",
                      };
                      return (
                        <TableRow key={tx.id}>
                          <TableCell className="px-4 py-3 whitespace-normal">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-foreground">
                                {tx.provider}
                              </span>
                              {tx.needs_review && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-coral/30 bg-coral/10 px-2 py-0.5 text-xs font-semibold text-coral dark:border-coral/40 dark:bg-coral/20 dark:text-coral">
                                  <AlertTriangle className="h-3 w-3" />
                                  needs_review
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                              {tx.provider_tx_id || "—"}
                            </p>
                          </TableCell>
                          <TableCell className="px-4 py-3">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </TableCell>
                          <TableCell className="px-4 py-3 text-right font-semibold text-foreground tabular-nums">
                            {formatVnd(tx.amount)}
                          </TableCell>
                          <TableCell className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                            {formatDateTime(tx.created_at)}
                          </TableCell>
                          <TableCell className="px-4 py-3 text-right">
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => setWebhookTx(tx)}
                              className="border-border"
                            >
                              <Code2 className="h-3.5 w-3.5" />
                              <span>Xem JSON Webhook</span>
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right (~35%): State Machine + Customer & Shipping Info */}
        <div className="space-y-6 lg:col-span-4">
          {/* State Machine Actions */}
          <Card className="border border-border bg-card ring-0">
            <CardHeader className="border-b border-border pb-4">
              <CardTitle className="text-base font-semibold text-foreground">
                Xử lý Đơn hàng
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-5">
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/50 px-3.5 py-2.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Trạng thái hiện tại
                </span>
                <OrderStatusBadge status={order.order_status} />
              </div>

              {order.cancel_reason && (
                <div className="rounded-lg border border-coral/30 bg-coral/10 px-3.5 py-2.5 text-xs text-coral dark:border-coral/40 dark:bg-coral/20 dark:text-coral">
                  <p className="font-semibold">Lý do hủy / hoàn hàng:</p>
                  <p className="mt-1">{order.cancel_reason}</p>
                </div>
              )}

              {order.order_status === "PENDING" && (
                <div className="space-y-2.5">
                  <Button
                    className="w-full bg-cobalt text-white dark:bg-electric dark:text-white-100 hover:bg-cobalt/90 dark:hover:bg-electric/90"
                    disabled={updateStatusMutation.isPending}
                    onClick={handleConfirmPending}
                  >
                    {updateStatusMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
                    )}
                    <span>Xác nhận đơn</span>
                  </Button>

                  <Button
                    variant="destructive"
                    className="w-full"
                    disabled={updateStatusMutation.isPending}
                    onClick={() => openReasonDialog("CANCELLED")}
                  >
                    <XCircle className="h-4 w-4" strokeWidth={1.5} />
                    <span>Hủy đơn</span>
                  </Button>
                </div>
              )}

              {order.order_status === "CONFIRMED" && (
                <div className="space-y-2.5">
                  <Button
                    className="w-full bg-cobalt text-white dark:bg-electric dark:text-white-100 hover:bg-cobalt/90 dark:hover:bg-electric/90"
                    disabled={updateStatusMutation.isPending}
                    onClick={() =>
                      updateStatusMutation.mutate({ status: "SHIPPING" })
                    }
                  >
                    {updateStatusMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Truck className="h-4 w-4" strokeWidth={1.5} />
                    )}
                    <span>Bàn giao vận chuyển</span>
                  </Button>

                  <Button
                    variant="destructive"
                    className="w-full"
                    disabled={updateStatusMutation.isPending}
                    onClick={() => openReasonDialog("CANCELLED")}
                  >
                    <XCircle className="h-4 w-4" strokeWidth={1.5} />
                    <span>Hủy đơn</span>
                  </Button>
                </div>
              )}

              {order.order_status === "SHIPPING" && (
                <div className="space-y-3">
                  <Button
                    className="w-full bg-teal text-white hover:bg-teal"
                    disabled={updateStatusMutation.isPending}
                    onClick={() =>
                      updateStatusMutation.mutate({ status: "DELIVERED" })
                    }
                  >
                    {updateStatusMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
                    )}
                    <span>Hoàn thành giao hàng</span>
                  </Button>

                  {order.payment_method === "COD" && (
                    <p className="rounded-lg border border-teal/40 bg-teal/20 px-3 py-2 text-xs text-teal dark:border-night-line dark:bg-night-raised dark:text-white-80">
                      Lưu ý: Hệ thống sẽ tự động đánh dấu{" "}
                      <strong>Đã thanh toán (PAID)</strong> cho đơn COD khi
                      hoàn thành giao hàng.
                    </p>
                  )}

                  <Button
                    variant="outline"
                    className="w-full border-border text-foreground/80 hover:bg-muted"
                    disabled={updateStatusMutation.isPending}
                    onClick={() => openReasonDialog("RETURNED")}
                  >
                    <RotateCcw className="h-4 w-4" strokeWidth={1.5} />
                    <span>Giao thất bại / Hoàn hàng</span>
                  </Button>
                </div>
              )}

              {isTerminal && (
                <div className="rounded-lg border border-border bg-secondary px-4 py-3 text-center text-sm font-medium text-muted-foreground">
                  Đơn hàng đã kết thúc
                </div>
              )}
            </CardContent>
          </Card>

          {/* Customer & Shipping Address Snapshot */}
          <Card className="border border-border bg-card ring-0">
            <CardHeader className="border-b border-border pb-4">
              <CardTitle className="text-base font-semibold text-foreground">
                Thông tin Khách hàng & Giao hàng
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-5 text-sm">
              <div className="flex items-start gap-3">
                <User
                  className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                  strokeWidth={1.5}
                />
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">
                    {order.customer_full_name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {order.customer_email}
                  </p>
                </div>
              </div>

              <div className="border-t border-border pt-4">
                <div className="flex items-start gap-3">
                  <MapPin
                    className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                    strokeWidth={1.5}
                  />
                  <div className="space-y-1">
                    <p className="font-semibold text-foreground">
                      {addr.recipient_name} •{" "}
                      <span className="font-mono text-xs tabular-nums">
                        {addr.phone}
                      </span>
                    </p>
                    <p className="leading-relaxed text-muted-foreground">
                      {addr.street_address}, {addr.ward}, {addr.district},{" "}
                      {addr.province}
                    </p>
                  </div>
                </div>
              </div>

              {order.note && (
                <div className="rounded-lg border border-border bg-muted/50 px-3 py-2.5 text-xs text-foreground/80">
                  <span className="font-semibold text-foreground">
                    Ghi chú của khách:{" "}
                  </span>
                  {order.note}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* AlertDialog for Online UNPAID confirmation */}
      <AlertDialog open={onlineWarnOpen} onOpenChange={setOnlineWarnOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Đơn thanh toán Online chưa thanh toán
            </AlertDialogTitle>
            <AlertDialogDescription>
              Đơn hàng này sử dụng phương thức <strong>ONLINE</strong> nhưng
              trạng thái thanh toán hiện tại vẫn là{" "}
              <strong>Chưa thanh toán (UNPAID)</strong>. Bạn có chắc chắn muốn
              xác nhận đơn hàng ngay không?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={updateStatusMutation.isPending}>
              Kiểm tra lại
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                updateStatusMutation.mutate({ status: "CONFIRMED" })
              }
              disabled={updateStatusMutation.isPending}
              className="bg-cobalt text-white dark:bg-electric dark:text-white-100 hover:bg-cobalt/90 dark:hover:bg-electric/90"
            >
              {updateStatusMutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              <span>Vẫn xác nhận đơn</span>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog for Cancel / Return Reason */}
      <Dialog
        open={reasonModal.open}
        onOpenChange={(open) =>
          setReasonModal((prev) => ({ ...prev, open }))
        }
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {reasonModal.targetStatus === "CANCELLED"
                ? "Hủy đơn hàng"
                : "Giao thất bại / Hoàn hàng"}
            </DialogTitle>
            <DialogDescription>
              {reasonModal.targetStatus === "CANCELLED"
                ? "Tồn kho các sản phẩm trong đơn sẽ được hệ thống tự động hoàn lại."
                : "Xác nhận chuyển đơn hàng sang trạng thái Hoàn hàng và tự động hoàn kho."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="order-cancel-reason">
              Lý do <span className="text-coral">*</span>
            </Label>
            <Textarea
              id="order-cancel-reason"
              rows={3}
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder={
                reasonModal.targetStatus === "CANCELLED"
                  ? "VD: Khách yêu cầu hủy đơn, hết hàng..."
                  : "VD: Không liên hệ được người nhận sau 3 lần giao..."
              }
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setReasonModal((prev) => ({ ...prev, open: false }))
              }
              disabled={updateStatusMutation.isPending}
            >
              Đóng
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleSubmitReason}
              disabled={updateStatusMutation.isPending}
            >
              {updateStatusMutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              <span>
                {reasonModal.targetStatus === "CANCELLED"
                  ? "Xác nhận hủy đơn"
                  : "Xác nhận hoàn hàng"}
              </span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog for Webhook Raw JSON Payload */}
      <Dialog
        open={Boolean(webhookTx)}
        onOpenChange={(open) => {
          if (!open) setWebhookTx(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Dữ liệu JSON Webhook</DialogTitle>
            <DialogDescription className="font-mono text-xs">
              Cổng: {webhookTx?.provider} • Mã GD:{" "}
              {webhookTx?.provider_tx_id || "—"}
            </DialogDescription>
          </DialogHeader>

          <pre className="max-h-[60vh] overflow-auto rounded-lg border border-border bg-ink p-4 font-mono text-xs leading-relaxed text-canvas">
            {webhookTx?.raw_webhook_payload != null
              ? JSON.stringify(webhookTx.raw_webhook_payload, null, 2)
              : "Chưa có dữ liệu raw_webhook_payload cho giao dịch này."}
          </pre>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setWebhookTx(null)}
            >
              Đóng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
