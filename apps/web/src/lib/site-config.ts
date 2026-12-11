function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

/** Cấu hình cửa hàng và chính sách hiển thị tập trung, có thể ghi đè qua biến môi trường NEXT_PUBLIC_*. */
export const SITE_CONFIG = {
  name: process.env.NEXT_PUBLIC_SITE_NAME || "techSale",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  hotline: process.env.NEXT_PUBLIC_SUPPORT_HOTLINE || "1900 6868",
  supportHours: process.env.NEXT_PUBLIC_SUPPORT_HOURS || "08:30 – 21:30",
  supportEmail:
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@techsale.vn",
  freeShippingThreshold: parsePositiveInt(
    process.env.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD,
    2_000_000
  ),
  shippingFee: parsePositiveInt(process.env.NEXT_PUBLIC_SHIPPING_FEE, 30_000),
  paymentExpiryMinutes: parsePositiveInt(
    process.env.NEXT_PUBLIC_PAYMENT_EXPIRY_MINUTES,
    15
  ),
  lowStockThreshold: parsePositiveInt(
    process.env.NEXT_PUBLIC_LOW_STOCK_THRESHOLD,
    5
  ),
  queryStaleTimeMs: parsePositiveInt(
    process.env.NEXT_PUBLIC_QUERY_STALE_TIME_MS,
    30_000
  ),
} as const;
