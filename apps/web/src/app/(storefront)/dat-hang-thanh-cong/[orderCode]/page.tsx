import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { getServerApi } from "@/lib/server-api";
import { formatVnd } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function OrderSuccessPage({
  params,
}: {
  params: Promise<{ orderCode: string }>;
}) {
  const { orderCode } = await params;
  const api = await getServerApi();
  const { data } = await api.GET("/api/v1/orders/code/{order_code}/status", {
    params: { path: { order_code: orderCode } },
  });
  const order = data?.data;

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <Card className="w-full max-w-lg border-slate-200 bg-white">
        <CardContent className="p-8 text-center">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" strokeWidth={1.5} />
          <h1 className="mt-4 text-2xl font-semibold text-slate-900">
            Đặt hàng thành công
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Cảm ơn bạn đã tin tưởng mua sắm tại techSale. Mã đơn hàng của bạn là:
          </p>
          <p className="mt-2 inline-block rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 font-mono text-lg font-semibold text-slate-900">
            {orderCode}
          </p>

          {order && (
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Phương thức:</span>
                <span className="font-medium text-slate-900">
                  {order.payment_method === "COD"
                    ? "Thanh toán khi nhận hàng (COD)"
                    : "Thanh toán Online"}
                </span>
              </div>
              <div className="mt-2 flex justify-between">
                <span className="text-slate-600">Số tiền cần thanh toán:</span>
                <span className="whitespace-nowrap font-semibold text-red-600 tabular-nums">
                  {formatVnd(order.total_amount)}
                </span>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {order?.order_id && (
              <Button
                className="bg-blue-600 hover:bg-blue-700"
                render={<Link href={`/tai-khoan/don-hang/${order.order_id}`} />}
              >
                Xem chi tiết đơn hàng
              </Button>
            )}
            <Button variant="outline" render={<Link href="/" />}>
              Tiếp tục mua sắm
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
