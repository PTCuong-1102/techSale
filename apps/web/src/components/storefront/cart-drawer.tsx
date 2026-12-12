"use client";

import Image from "next/image";

import Link from "next/link";
import { ShoppingBag, Trash2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useCart } from "@/hooks/use-cart";
import { formatVariantLabel, formatVnd } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { QuantityStepper } from "@/components/shared/quantity-stepper";

export function CartDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { isAuthenticated } = useAuth();
  const { cart, updateQuantity, removeItem } = useCart();

  const checkoutHref = isAuthenticated
    ? "/thanh-toan"
    : "/dang-nhap?callbackUrl=/thanh-toan";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col p-0 sm:max-w-md">
        <SheetHeader className="border-b border-border px-5 py-4">
          <SheetTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
            <ShoppingBag className="h-5 w-5 text-ink dark:text-white-100" strokeWidth={1.5} />
            <span>Giỏ hàng ({cart.total_items})</span>
          </SheetTitle>
        </SheetHeader>

        {cart.items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <ShoppingBag className="h-12 w-12 text-muted-foreground/50" strokeWidth={1.5} />
            <p className="mt-3 text-sm font-medium text-foreground">
              Giỏ hàng của bạn đang trống
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Hãy chọn laptop, điện thoại hoặc phụ kiện ưng ý để thêm vào giỏ.
            </p>
            <Button
              className="mt-5 bg-cobalt text-white dark:bg-electric dark:text-white-100 hover:bg-cobalt/90 dark:hover:bg-electric/90"
              onClick={() => onOpenChange(false)}
              render={<Link href="/danh-muc/laptop" />}
            >
              Khám phá sản phẩm
            </Button>
          </div>
        ) : (
          <>
            <div className="flex-1 divide-y divide-border overflow-y-auto px-5">
              {cart.items.map((item) => {
                const invalid =
                  !item.is_available || item.quantity > item.stock_quantity;
                return (
                  <div key={item.variant_id} className="flex gap-3 py-4">
                    <Link
                      href={`/san-pham/${item.slug}`}
                      onClick={() => onOpenChange(false)}
                      className="h-16 w-16 shrink-0 rounded-lg border border-border bg-muted/50 p-1.5 dark:bg-night-raised/70"
                    >
                      <Image
                        src={item.thumbnail_url}
                        alt={item.product_name}
                        width={64}
                        height={64}
                        className="h-full w-full object-contain"
                      />
                    </Link>

                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/san-pham/${item.slug}`}
                        onClick={() => onOpenChange(false)}
                        className="line-clamp-1 text-sm font-semibold text-foreground hover:text-ink dark:hover:text-cobalt"
                      >
                        {item.product_name}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatVariantLabel(item.configuration, item.color)}
                      </p>
                      {invalid && (
                        <p className="mt-1 text-xs font-medium text-coral dark:text-coral">
                          Sản phẩm đã hết hàng / vượt tồn kho ({item.stock_quantity})
                        </p>
                      )}
                      <div className="mt-2 flex items-center justify-between gap-2">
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
                        <span className="text-sm font-semibold text-foreground tabular-nums">
                          {formatVnd(item.line_total)}
                        </span>
                      </div>
                    </div>

                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => removeItem(item.variant_id)}
                      aria-label="Xóa sản phẩm"
                      className="text-muted-foreground hover:text-coral dark:hover:text-coral"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                    </Button>
                  </div>
                );
              })}
            </div>

            <SheetFooter className="border-t border-border bg-muted/40 p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-medium text-muted-foreground">
                  Tạm tính
                </span>
                <span className="text-lg font-semibold text-foreground tabular-nums">
                  {formatVnd(cart.subtotal)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  render={<Link href="/gio-hang" />}
                >
                  Xem giỏ hàng
                </Button>
                <Button
                  className="bg-cobalt text-white dark:bg-electric dark:text-white-100 hover:bg-cobalt/90 dark:hover:bg-electric/90"
                  disabled={cart.has_unavailable_items}
                  onClick={() => onOpenChange(false)}
                  render={<Link href={checkoutHref} />}
                >
                  Thanh toán
                </Button>
              </div>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
