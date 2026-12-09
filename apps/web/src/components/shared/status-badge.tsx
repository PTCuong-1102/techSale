import { cn } from "@/lib/utils";

const ORDER_STATUS_MAP: Record<
  string,
  { label: string; className: string }
> = {
  PENDING: {
    label: "Chờ xác nhận",
    className: "bg-amber-50 text-amber-700 border border-amber-200",
  },
  CONFIRMED: {
    label: "Đã xác nhận",
    className: "bg-sky-50 text-sky-700 border border-sky-200",
  },
  SHIPPING: {
    label: "Đang giao",
    className: "bg-sky-50 text-sky-700 border border-sky-200",
  },
  DELIVERED: {
    label: "Hoàn thành",
    className: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  },
  CANCELLED: {
    label: "Đã hủy",
    className: "bg-rose-50 text-rose-700 border border-rose-200",
  },
  RETURNED: {
    label: "Hoàn hàng",
    className: "bg-slate-100 text-slate-700 border border-slate-200",
  },
};

const PAYMENT_STATUS_MAP: Record<
  string,
  { label: string; className: string }
> = {
  UNPAID: {
    label: "Chưa thanh toán",
    className: "bg-amber-50 text-amber-700 border border-amber-200",
  },
  PAID: {
    label: "Đã thanh toán",
    className: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  },
  FAILED: {
    label: "Thanh toán lỗi",
    className: "bg-rose-50 text-rose-700 border border-rose-200",
  },
  REFUNDED: {
    label: "Đã hoàn tiền",
    className: "bg-slate-100 text-slate-700 border border-slate-200",
  },
};

export function OrderStatusBadge({ status }: { status: string }) {
  const info = ORDER_STATUS_MAP[status] ?? {
    label: status,
    className: "bg-slate-100 text-slate-700 border border-slate-200",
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
    className: "bg-slate-100 text-slate-700 border border-slate-200",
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
      <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
        Tạm hết hàng
      </span>
    );
  }
  if (stock <= 5) {
    return (
      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 tabular-nums">
        Sắp hết ({stock} sản phẩm)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 tabular-nums">
      Còn hàng ({stock} sản phẩm)
    </span>
  );
}
