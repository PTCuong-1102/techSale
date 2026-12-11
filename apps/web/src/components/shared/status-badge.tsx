import { cn } from "@/lib/utils";

const ORDER_STATUS_MAP: Record<string, { label: string; dot: string }> = {
  PENDING: { label: "Chờ xác nhận", dot: "bg-amber-500" },
  CONFIRMED: { label: "Đã xác nhận", dot: "bg-sky-500" },
  SHIPPING: { label: "Đang giao", dot: "bg-sky-500" },
  DELIVERED: { label: "Hoàn thành", dot: "bg-emerald-500" },
  CANCELLED: { label: "Đã hủy", dot: "bg-rose-500" },
  RETURNED: { label: "Hoàn hàng", dot: "bg-muted-foreground" },
};

const PAYMENT_STATUS_MAP: Record<string, { label: string; dot: string }> = {
  UNPAID: { label: "Chưa thanh toán", dot: "bg-amber-500" },
  PAID: { label: "Đã thanh toán", dot: "bg-emerald-500" },
  FAILED: { label: "Thanh toán lỗi", dot: "bg-rose-500" },
  REFUNDED: { label: "Đã hoàn tiền", dot: "bg-muted-foreground" },
};

function StatusLabel({
  label,
  dot,
}: {
  label: string;
  dot: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-foreground/80">
      <span className={cn("h-1.5 w-1.5 rounded-full", dot)} aria-hidden />
      {label}
    </span>
  );
}

const FALLBACK = { label: "", dot: "bg-muted-foreground" };

export function OrderStatusBadge({ status }: { status: string }) {
  const info = ORDER_STATUS_MAP[status] ?? { ...FALLBACK, label: status };
  return <StatusLabel {...info} />;
}

export function PaymentStatusBadge({ status }: { status: string }) {
  const info = PAYMENT_STATUS_MAP[status] ?? { ...FALLBACK, label: status };
  return <StatusLabel {...info} />;
}

export function StockBadge({ stock }: { stock: number }) {
  if (stock <= 0) {
    return <StatusLabel label="Tạm hết hàng" dot="bg-rose-500" />;
  }
  if (stock <= 5) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-xs font-medium text-foreground/80 tabular-nums">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden />
        Sắp hết ({stock})
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-xs font-medium text-foreground/80 tabular-nums">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
      Còn hàng ({stock})
    </span>
  );
}