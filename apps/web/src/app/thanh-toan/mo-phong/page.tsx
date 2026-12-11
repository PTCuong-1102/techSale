"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Loader2, QrCode, XCircle } from "lucide-react";
import { api, extractApiError } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toast } from "sonner";

function MockGatewayInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orderCode = searchParams.get("code") || "";
  const [submitting, setSubmitting] = useState<"success" | "failed" | null>(
    null
  );

  const statusQuery = useQuery({
    queryKey: ["order-status-poll", orderCode],
    enabled: Boolean(orderCode),
    queryFn: async () => {
      const { data, error } = await api.GET(
        "/api/v1/orders/code/{order_code}/status",
        {
          params: { path: { order_code: orderCode } },
        }
      );
      if (error || !data) throw new Error(extractApiError(error).message);
      return data.data;
    },
  });

  const handleAction = async (result: "success" | "failed") => {
    if (!orderCode) return;
    setSubmitting(result);
    try {
      const { data, error } = await api.POST(
        "/api/v1/dev/mock-payment/{order_code}",
        {
          params: { path: { order_code: orderCode } },
          body: { result },
        }
      );
      if (error || !data) {
        toast.error(extractApiError(error).message);
        setSubmitting(null);
        return;
      }
      router.push(data.data.redirect_url);
    } catch {
      toast.error("Không kết nối được cổng thanh toán mô phỏng.");
      setSubmitting(null);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <Card className="w-full max-w-md border-border bg-card">
        <CardHeader className="border-b border-border text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
            <QrCode className="h-6 w-6" strokeWidth={1.5} />
          </div>
          <CardTitle className="text-lg font-bold text-foreground">
            Cổng Thanh toán VietQR Mô phỏng
          </CardTitle>
          <CardDescription>
            Môi trường Sandbox nội bộ — tự động ký HMAC-SHA256 và gửi Webhook về Backend.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 pt-5">
          <div className="rounded-xl border border-border bg-muted/50 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Mã đơn hàng:</span>
              <span className="font-mono font-semibold text-foreground">
                {orderCode || "—"}
              </span>
            </div>
            <div className="mt-2 flex justify-between">
              <span className="text-muted-foreground">Số tiền thanh toán:</span>
              <span className="text-lg font-bold text-red-600 tabular-nums dark:text-red-400">
                {statusQuery.data
                  ? formatVnd(statusQuery.data.total_amount)
                  : "Đang tải..."}
              </span>
            </div>
          </div>

          {/* Placeholder QR visual */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card py-8">
            <QrCode className="h-28 w-28 text-foreground/85" strokeWidth={1.25} />
            <p className="mt-2 text-xs text-muted-foreground">
              Quét mã QR hoặc bấm nút bên dưới để mô phỏng kết quả
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Button
              disabled={Boolean(submitting) || !orderCode}
              onClick={() => handleAction("success")}
              className="h-10 bg-emerald-600 font-semibold text-white hover:bg-emerald-700"
            >
              {submitting === "success" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>Thanh toán thành công</span>
            </Button>

            <Button
              variant="outline"
              disabled={Boolean(submitting) || !orderCode}
              onClick={() => handleAction("failed")}
              className="h-10 border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-800/60 dark:text-rose-300 dark:hover:bg-rose-950/40"
            >
              {submitting === "failed" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              <span>Hủy thanh toán</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function MockGatewayPage() {
  return (
    <Suspense>
      <MockGatewayInner />
    </Suspense>
  );
}
