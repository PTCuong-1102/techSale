import { cn } from "@/lib/utils";

const ORDER_STATUS_MAP: Record<
  string,
  { label: string; className: string }
> = {
  PENDING: {
    label: "Chờ xác nhận",
    className:
      "border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300",
  },
  CONFIRMED: {
    label: "Đã xác nhận",
    className:
      "border border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-300",
  },
  SHIPPING: {
    label: "Đang giao",
    className:
      "border border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-300",
  },
  DELIVERED: {
    label: "Hoàn thành",
    className:
      "border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300",
  },
  CANCELLED: {
    label: "Đã hủy",
    className:
      "border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300",
  },
  RETURNED: {
    label: "Hoàn hàng",
    className: "border border-border bg-secondary text-secondary-foreground",
  },
};

const PAYMENT_STATUS_MAP: Record<
  string,
  { label: string; className: string }
> = {
  UNPAID: {
    label: "Chưa thanh toán",
    className:
      "border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300",
  },
  PAID: {
    label: "Đã thanh toán",
    className:
      "border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300",
  },
  FAILED: {
    label: "Thanh toán lỗi",
    className:
      "border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300",
  },
  REFUNDED: {
    label: "Đã hoàn tiền",
    className: "border border-border bg-secondary text-secondary-foreground",
  },
};

export function OrderStatusBadge({ status }: { status: string }) {
  const info = ORDER_STATUS_MAP[status] ?? {
    label: status,
    className: "border border-border bg-secondary text-secondary-foreground",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        info.className
      )}
    >
      {info.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: string }) {
  const info = PAYMENT_STATUS_MAP[status] ?? {
    label: status,
    className: "border border-border bg-secondary text-secondary-foreground",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        info.className
      )}
    >
      {info.label}
    </span>
  );
}

export function StockBadge({ stock }: { stock: number }) {
  if (stock <= 0) {
    return (
      <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300">
        Tạm hết hàng
      </span>
    );
  }
  if (stock <= 5) {
    return (
      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 tabular-nums dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300">
        Sắp hết ({stock} sản phẩm)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 tabular-nums dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
      Còn hàng ({stock} sản phẩm)
    </span>
  );
}
