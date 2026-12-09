"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, ShoppingCart, Trash2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useCart } from "@/hooks/use-cart";
import { formatVariantLabel, formatVnd } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { QuantityStepper } from "@/components/shared/quantity-stepper";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

const FREE_SHIPPING_THRESHOLD = 2_000_000;
const SHIPPING_FEE = 30_000;

export default function CartPage() {
  const { isAuthenticated } = useAuth();
  const { cart, isLoading, updateQuantity, removeItem } = useCart();

  const shippingFee =
    cart.subtotal === 0 || cart.subtotal >= FREE_SHIPPING_THRESHOLD
      ? 0
      : SHIPPING_FEE;
  const total = cart.subtotal + shippingFee;

  const checkoutHref = isAuthenticated
    ? "/thanh-toan"
    : "/dang-nhap?callbackUrl=/thanh-toan";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-6 text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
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
          icon={<ShoppingCart className="h-12 w-12 text-slate-300" strokeWidth={1.5} />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          {/* Left: Cart Items */}
          <div className="space-y-4 lg:col-span-2">
            {cart.has_unavailable_items && (
              <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div>
                  <p className="font-semibold">
                    Có sản phẩm đã hết hàng hoặc vượt tồn kho hiện có
                  </p>
                  <p className="mt-0.5 text-xs text-rose-700">
                    Vui lòng điều chỉnh số lượng hoặc xóa các mục được đánh dấu đỏ trước khi tiến hành thanh toán.
                  </p>
                </div>
              </div>
            )}

            <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
              {cart.items.map((item) => {
                const invalid =
                  !item.is_available || item.quantity > item.stock_quantity;

                return (
                  <div
                    key={item.variant_id}
                    className={`flex flex-col gap-4 p-4 sm:flex-row sm:items-center ${
                      invalid ? "bg-rose-50/60" : ""
                    }`}
                  >
                    <Link
                      href={`/san-pham/${item.slug}`}
                      className="h-20 w-20 shrink-0 rounded-lg border border-slate-200 bg-slate-50 p-2"
                    >
                      <img
                        src={item.thumbnail_url}
                        alt={item.product_name}
                        className="h-full w-full object-contain"
                      />
                    </Link>

                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/san-pham/${item.slug}`}
                        className="font-semibold text-slate-900 hover:text-blue-600"
                      >
                        {item.product_name}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatVariantLabel(item.configuration, item.color)} •{" "}
                        <span className="font-mono">{item.sku}</span>
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-900 tabular-nums">
                        {formatVnd(item.sale_price)}
                      </p>
                      {invalid && (
                        <p className="mt-1 text-xs font-semibold text-rose-600">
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
                        <p className="whitespace-nowrap text-base font-bold text-red-600 tabular-nums">
                          {formatVnd(item.line_total)}
                        </p>
                      </div>

                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => removeItem(item.variant_id)}
                        aria-label="Xóa khỏi giỏ"
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Sticky Summary */}
          <div>
            <div className="sticky top-20 rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-semibold text-slate-900">
                Tóm tắt đơn hàng
              </h2>
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Tạm tính ({cart.total_items} sản phẩm)</span>
                  <span className="font-medium text-slate-900 tabular-nums">
                    {formatVnd(cart.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Phí vận chuyển dự kiến</span>
                  <span className="font-medium text-slate-900 tabular-nums">
                    {shippingFee === 0 ? "Miễn phí" : formatVnd(shippingFee)}
                  </span>
                </div>
                {cart.subtotal > 0 && cart.subtotal < FREE_SHIPPING_THRESHOLD && (
                  <p className="rounded-lg bg-blue-50 p-2.5 text-xs text-blue-700 tabular-nums">
                    Mua thêm {formatVnd(FREE_SHIPPING_THRESHOLD - cart.subtotal)} để
                    được miễn phí vận chuyển.
                  </p>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
                  <span>Tổng cộng</span>
                  <span className="text-xl text-red-600 tabular-nums">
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
                  className="mt-6 h-11 w-full bg-blue-600 font-semibold hover:bg-blue-700"
                  render={<Link href={checkoutHref} />}
                >
                  <span>Tiến hành thanh toán</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                </Button>
              )}

              {!isAuthenticated && (
                <p className="mt-3 text-center text-xs text-slate-500">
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
