"use client";

import Image from "next/image";

import Link from "next/link";
import { AlertTriangle, ArrowRight, ShoppingCart, Trash2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useCart } from "@/hooks/use-cart";
import { formatVariantLabel, formatVnd } from "@/lib/format";
import { SITE_CONFIG } from "@/lib/site-config";
import { Button } from "@/components/ui/button";
import { QuantityStepper } from "@/components/shared/quantity-stepper";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

export default function CartPage() {
  const { isAuthenticated } = useAuth();
  const { cart, isLoading, updateQuantity, removeItem } = useCart();

  const shippingFee =
    cart.subtotal === 0 || cart.subtotal >= SITE_CONFIG.freeShippingThreshold
      ? 0
      : SITE_CONFIG.shippingFee;
  const total = cart.subtotal + shippingFee;

  const checkoutHref = isAuthenticated
    ? "/thanh-toan"
    : "/dang-nhap?callbackUrl=/thanh-toan";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-6 text-2xl font-bold tracking-tight text-foreground md:text-3xl">
        Giỏ hàng của bạn
      </h1>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
          </div>
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      ) : cart.items.length === 0 ? (
        <EmptyState
          title="Giỏ hàng đang trống"
          description="Bạn chưa thêm sản phẩm nào vào giỏ hàng. Hãy khám phá các thiết bị công nghệ chính hãng ngay hôm nay."
          ctaLabel="Khám phá sản phẩm ngay"
          ctaHref="/danh-muc/laptop"
          icon={<ShoppingCart className="h-12 w-12 text-muted-foreground/50" strokeWidth={1.5} />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          {/* Left: Cart Items */}
          <div className="space-y-4 lg:col-span-2">
            {cart.has_unavailable_items && (
              <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                <div>
                  <p className="font-semibold">
                    Có sản phẩm đã hết hàng hoặc vượt tồn kho hiện có
                  </p>
                  <p className="mt-0.5 text-xs text-rose-700 dark:text-rose-300">
                    Vui lòng điều chỉnh số lượng hoặc xóa các mục được đánh dấu đỏ trước khi tiến hành thanh toán.
                  </p>
                </div>
              </div>
            )}

            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {cart.items.map((item) => {
                const invalid =
                  !item.is_available || item.quantity > item.stock_quantity;

                return (
                  <div
                    key={item.variant_id}
                    className={`flex flex-col gap-4 p-4 sm:flex-row sm:items-center ${
                      invalid ? "bg-rose-50/60 dark:bg-rose-950/30" : ""
                    }`}
                  >
                    <Link
                      href={`/san-pham/${item.slug}`}
                      className="h-20 w-20 shrink-0 rounded-lg border border-border bg-muted/50 p-2 dark:bg-slate-900/70"
                    >
                      <Image
                        src={item.thumbnail_url}
                        alt={item.product_name}
                        width={80}
                        height={80}
                        className="h-full w-full object-contain"
                      />
                    </Link>

                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/san-pham/${item.slug}`}
                        className="font-semibold text-foreground hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        {item.product_name}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatVariantLabel(item.configuration, item.color)} •{" "}
                        <span className="font-mono">{item.sku}</span>
                      </p>
                      <p className="mt-1 text-sm font-semibold text-foreground tabular-nums">
                        {formatVnd(item.sale_price)}
                      </p>
                      {invalid && (
                        <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                          {!item.is_available
                            ? "Sản phẩm đã hết hàng / ngừng kinh doanh"
                            : `Chỉ còn ${item.stock_quantity} sản phẩm trong kho`}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:justify-end">
                      <QuantityStepper
                        value={item.quantity}
                        max={Math.max(1, item.stock_quantity)}
                        disabled={!item.is_available}
                        onChange={(qty) =>
                          updateQuantity({
                            variant_id: item.variant_id,
                            quantity: qty,
                          })
                        }
                      />

                      <div className="shrink-0 text-right">
                        <p className="whitespace-nowrap text-base font-bold text-red-600 tabular-nums dark:text-red-400">
                          {formatVnd(item.line_total)}
                        </p>
                      </div>

                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => removeItem(item.variant_id)}
                        aria-label="Xóa khỏi giỏ"
                        className="text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Sticky Summary */}
          <div>
            <div className="sticky top-20 rounded-xl border border-border bg-card p-6">
              <h2 className="text-lg font-semibold text-foreground">
                Tóm tắt đơn hàng
              </h2>
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>Tạm tính ({cart.total_items} sản phẩm)</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {formatVnd(cart.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Phí vận chuyển dự kiến</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {shippingFee === 0 ? "Miễn phí" : formatVnd(shippingFee)}
                  </span>
                </div>
                {cart.subtotal > 0 &&
                  cart.subtotal < SITE_CONFIG.freeShippingThreshold && (
                    <p className="rounded-lg bg-blue-50 p-2.5 text-xs text-blue-700 tabular-nums dark:bg-blue-950/50 dark:text-blue-300">
                      Mua thêm{" "}
                      {formatVnd(
                        SITE_CONFIG.freeShippingThreshold - cart.subtotal
                      )}{" "}
                      để được miễn phí vận chuyển.
                    </p>
                  )}
                <div className="flex justify-between border-t border-border pt-3 text-base font-bold text-foreground">
                  <span>Tổng cộng</span>
                  <span className="text-xl text-red-600 tabular-nums dark:text-red-400">
                    {formatVnd(total)}
                  </span>
                </div>
              </div>

              {cart.has_unavailable_items ? (
                <Button disabled className="mt-6 h-11 w-full">
                  Vui lòng xóa sản phẩm lỗi để tiếp tục
                </Button>
              ) : (
                <Button
                  className="mt-6 h-11 w-full bg-blue-600 font-semibold text-white hover:bg-blue-700"
                  render={<Link href={checkoutHref} />}
                >
                  <span>Tiến hành thanh toán</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                </Button>
              )}

              {!isAuthenticated && (
                <p className="mt-3 text-center text-xs text-muted-foreground">
                  Bạn sẽ được mời đăng nhập để lưu và theo dõi đơn hàng.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
