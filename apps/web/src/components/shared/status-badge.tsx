import { cn } from "@/lib/utils";

const ORDER_STATUS_MAP: Record<string, { label: string; dot: string }> = {
  PENDING: { label: "Chờ xác nhận", dot: "bg-cobalt/200" },
  CONFIRMED: { label: "Đã xác nhận", dot: "bg-teal" },
  SHIPPING: { label: "Đang giao", dot: "bg-teal" },
  DELIVERED: { label: "Hoàn thành", dot: "bg-teal/200" },
  CANCELLED: { label: "Đã hủy", dot: "bg-coral/100" },
  RETURNED: { label: "Hoàn hàng", dot: "bg-muted-foreground" },
};

const PAYMENT_STATUS_MAP: Record<string, { label: string; dot: string }> = {
  UNPAID: { label: "Chưa thanh toán", dot: "bg-cobalt/200" },
  PAID: { label: "Đã thanh toán", dot: "bg-teal/200" },
  FAILED: { label: "Thanh toán lỗi", dot: "bg-coral/100" },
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
    return <StatusLabel label="Tạm hết hàng" dot="bg-coral/100" />;
  }
  if (stock <= 5) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-xs font-medium text-foreground/80 tabular-nums">
        <span className="h-1.5 w-1.5 rounded-full bg-cobalt/200" aria-hidden />
        Sắp hết ({stock})
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-xs font-medium text-foreground/80 tabular-nums">
      <span className="h-1.5 w-1.5 rounded-full bg-teal/200" aria-hidden />
      Còn hàng ({stock})
    </span>
  );
}