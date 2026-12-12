"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { api, type ApiSchemas } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type OrderPoll = ApiSchemas["OrderStatusPollDto"];

function PaymentResultInner() {
  const searchParams = useSearchParams();
  const orderCode = searchParams.get("code") || "";

  const [statusData, setStatusData] = useState<OrderPoll | null>(null);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (!orderCode) return;
    let cancelled = false;
    let attempts = 0;

    const poll = async () => {
      attempts += 1;
      const { data } = await api.GET(
        "/api/v1/orders/code/{order_code}/status",
        {
          params: { path: { order_code: orderCode } },
        }
      );
      if (cancelled) return;
      if (data?.data) {
        setStatusData(data.data);
        if (
          data.data.payment_status === "PAID" ||
          data.data.payment_status === "FAILED"
        ) {
          return;
        }
      }
      if (attempts >= 6) {
        setTimedOut(true);
        return;
      }
      setTimeout(poll, 2500);
    };

    poll();
    return () => {
      cancelled = true;
    };
  }, [orderCode]);

  const paymentStatus = statusData?.payment_status;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <Card className="w-full max-w-lg border-border bg-card">
        <CardContent className="p-8 text-center">
          {paymentStatus === "PAID" ? (
            <>
              <CheckCircle2 className="mx-auto h-14 w-14 text-ink dark:text-white-80" strokeWidth={1.5} />
              <h1 className="mt-4 text-2xl font-semibold text-foreground">
                Thanh toán thành công
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Đơn hàng{" "}
                <span className="font-mono font-semibold text-foreground">
                  {orderCode}
                </span>{" "}
                đã được xác nhận thanh toán{" "}
                <span className="font-semibold text-foreground tabular-nums">
                  {statusData ? formatVnd(statusData.total_amount) : ""}
                </span>
                .
              </p>
            </>
          ) : paymentStatus === "FAILED" ? (
            <>
              <XCircle className="mx-auto h-14 w-14 text-coral dark:text-coral" />
              <h1 className="mt-4 text-2xl font-medium text-foreground">
                Thanh toán chưa hoàn tất
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Giao dịch cho đơn hàng{" "}
                <span className="font-mono font-semibold">{orderCode}</span> đã bị hủy hoặc thất bại.
              </p>
            </>
          ) : timedOut ? (
            <>
              <Clock className="mx-auto h-14 w-14 text-cobalt dark:text-white-100" />
              <h1 className="mt-4 text-2xl font-medium text-foreground">
                Đơn hàng đang chờ xác nhận thanh toán
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Hệ thống đang tiếp tục đối soát giao dịch cho đơn{" "}
                <span className="font-mono font-semibold">{orderCode}</span>. Bạn
                có thể kiểm tra lại trạng thái trong mục Đơn hàng của tôi.
              </p>
            </>
          ) : (
            <>
              <Loader2 className="mx-auto h-12 w-12 animate-spin text-ink dark:text-white-100" />
              <h1 className="mt-4 text-xl font-medium text-foreground">
                Đang xác nhận giao dịch thanh toán...
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Vui lòng đợi trong giây lát, hệ thống đang kiểm tra Webhook cho đơn{" "}
                <span className="font-mono font-semibold">{orderCode}</span>.
              </p>
            </>
          )}

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {statusData?.order_id && (
              <Button nativeButton={false}
                className="bg-cobalt text-white dark:bg-electric dark:text-white-100 hover:bg-cobalt/90"
                render={<Link href={`/tai-khoan/don-hang/${statusData.order_id}`} />}
              >
                Xem chi tiết đơn hàng
              </Button>
            )}
            <Button nativeButton={false} variant="outline" render={<Link href="/tai-khoan/don-hang" />}>
              Lịch sử đơn hàng
            </Button>
            <Button nativeButton={false} variant="ghost" render={<Link href="/" />}>
              Tiếp tục mua sắm
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function PaymentResultPage() {
  return (
    <Suspense>
      <PaymentResultInner />
    </Suspense>
  );
}
