"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowLeft,
  Banknote,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  Plus,
  QrCode,
} from "lucide-react";
import { api, extractApiError, type ApiSchemas } from "@/lib/api-client";
import { useCart } from "@/hooks/use-cart";
import { formatVariantLabel, formatVnd } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";

type AddressDto = ApiSchemas["AddressDto"];

const addressSchema = z.object({
  recipient_name: z.string().min(2, "Vui lòng nhập tên người nhận"),
  phone: z.string().min(9, "Số điện thoại không hợp lệ"),
  province: z.string().min(1, "Vui lòng nhập Tỉnh / Thành phố"),
  district: z.string().min(1, "Vui lòng nhập Quận / Huyện"),
  ward: z.string().min(1, "Vui lòng nhập Phường / Xã"),
  street_address: z.string().min(2, "Vui lòng nhập địa chỉ cụ thể"),
});

type AddressFormValues = z.infer<typeof addressSchema>;

const FREE_SHIPPING_THRESHOLD = 2_000_000;
const SHIPPING_FEE = 30_000;

export default function CheckoutPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { cart, isLoading: cartLoading } = useCart();

  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"COD" | "ONLINE">("COD");
  const [note, setNote] = useState("");
  const [stockErrorMsg, setStockErrorMsg] = useState<string | null>(null);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  const addressesQuery = useQuery<AddressDto[]>({
    queryKey: ["addresses"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/users/me/addresses");
      if (error || !data) throw new Error("Không tải được sổ địa chỉ");
      return data.data;
    },
  });

  const addresses = useMemo(
    () => addressesQuery.data ?? [],
    [addressesQuery.data]
  );

  const effectiveAddressId = useMemo(() => {
    if (selectedAddressId) return selectedAddressId;
    const def = addresses.find((a) => a.is_default) ?? addresses[0];
    return def?.id ?? "";
  }, [addresses, selectedAddressId]);

  const effectiveShowNewAddress =
    showNewAddress || (!addressesQuery.isLoading && addresses.length === 0);

  const {
    register,
    handleSubmit: handleAddressSubmit,
    reset: resetAddressForm,
    formState: { errors: addrErrors, isSubmitting: savingAddr },
  } = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
  });

  const onCreateAddress = async (values: AddressFormValues) => {
    const { data, error } = await api.POST("/api/v1/users/me/addresses", {
      body: { ...values, is_default: addresses.length === 0 },
    });
    if (error || !data) {
      toast.error(extractApiError(error).message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["addresses"] });
    setSelectedAddressId(data.data.id);
    setShowNewAddress(false);
    resetAddressForm();
    toast.success("Đã lưu địa chỉ giao hàng mới");
  };

  const placeOrderMutation = useMutation({
    mutationFn: async () => {
      if (!effectiveAddressId) {
        throw new Error("Vui lòng chọn hoặc thêm địa chỉ giao hàng.");
      }
      const { data, error, response } = await api.POST("/api/v1/orders", {
        body: {
          address_id: effectiveAddressId,
          payment_method: paymentMethod,
          note: note.trim() || null,
        },
      });
      if (response.status === 409) {
        const msg = extractApiError(
          error,
          "Một số sản phẩm trong giỏ hàng không đủ tồn kho."
        ).message;
        setStockErrorMsg(msg);
        throw new Error("STOCK_CONFLICT");
      }
      if (error || !data) {
        throw new Error(extractApiError(error).message);
      }
      return data.data;
    },
    onSuccess: (order) => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });

      if (order.payment_method === "ONLINE" && order.payment_url) {
        window.location.href = order.payment_url;
      } else {
        router.push(`/dat-hang-thanh-cong/${order.order_code}`);
      }
    },
    onError: (err: Error) => {
      if (err.message !== "STOCK_CONFLICT") {
        toast.error(err.message);
      }
    },
  });

  const shippingFee =
    cart.subtotal === 0 || cart.subtotal >= FREE_SHIPPING_THRESHOLD
      ? 0
      : SHIPPING_FEE;
  const totalAmount = cart.subtotal + shippingFee;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Minimal Distraction-free Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex items-center gap-2 text-lg font-bold text-slate-900"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
              tS
            </span>
            <span>
              tech<span className="text-blue-600">Sale</span>
            </span>
          </Link>
          <div className="flex items-center gap-4">
            <span className="hidden items-center gap-1.5 text-xs font-medium text-emerald-700 sm:inline-flex">
              <Lock className="h-3.5 w-3.5" />
              <span>Thanh toán an toàn</span>
            </span>
            <Link
              href="/gio-hang"
              className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-blue-600"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Quay lại giỏ hàng</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="mb-6 text-2xl font-bold tracking-tight text-slate-900">
          Thanh toán & Đặt hàng
        </h1>

        {cartLoading ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <Skeleton className="h-96 rounded-xl lg:col-span-3" />
            <Skeleton className="h-72 rounded-xl lg:col-span-2" />
          </div>
        ) : cart.items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-base font-semibold text-slate-900">
              Giỏ hàng của bạn đang trống
            </p>
            <Button
              className="mt-4 bg-blue-600 hover:bg-blue-700"
              render={<Link href="/" />}
            >
              Tiếp tục mua sắm
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-5">
            {/* Mobile Collapsible Summary */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileSummaryOpen((v) => !v)}
                className="flex w-full items-center justify-between text-sm font-semibold text-slate-900"
              >
                <span>Tóm tắt đơn hàng ({cart.total_items} sản phẩm)</span>
                <span className="shrink-0 whitespace-nowrap flex items-center gap-1.5 text-red-600 tabular-nums">
                  {formatVnd(totalAmount)}
                  {mobileSummaryOpen ? (
                    <ChevronUp className="h-4 w-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-500" />
                  )}
                </span>
              </button>
              {mobileSummaryOpen && (
                <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
                  {cart.items.map((item) => (
                    <div
                      key={item.variant_id}
                      className="flex justify-between gap-2"
                    >
                      <span className="text-slate-700">
                        {item.product_name} × {item.quantity}
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatVnd(item.line_total)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Left Column (60%) */}
            <div className="space-y-6 lg:col-span-3">
              {/* Block 1: Shipping Address */}
              <section className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">
                    1. Thông tin giao hàng
                  </h2>
                  {addresses.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowNewAddress((v) => !v)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>
                        {showNewAddress ? "Đóng form" : "Thêm địa chỉ mới"}
                      </span>
                    </Button>
                  )}
                </div>

                {addresses.length > 0 && (
                  <RadioGroup
                    value={effectiveAddressId}
                    onValueChange={(v) => setSelectedAddressId(String(v))}
                    className="space-y-3"
                  >
                    {addresses.map((addr) => (
                      <label
                        key={addr.id}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                          effectiveAddressId === addr.id
                            ? "border-2 border-blue-600 bg-blue-50/40"
                            : "border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <RadioGroupItem value={addr.id} className="mt-0.5" />
                        <div className="min-w-0 flex-1 text-sm">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-900">
                              {addr.recipient_name}
                            </span>
                            <span className="text-slate-500">• {addr.phone}</span>
                            {addr.is_default && (
                              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                                Mặc định
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-slate-600">
                            {addr.street_address}, {addr.ward}, {addr.district},{" "}
                            {addr.province}
                          </p>
                        </div>
                      </label>
                    ))}
                  </RadioGroup>
                )}

                {effectiveShowNewAddress && (
                  <form
                    onSubmit={handleAddressSubmit(onCreateAddress)}
                    className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <p className="text-sm font-semibold text-slate-900">
                      Địa chỉ giao hàng mới
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <Label className="text-xs">Họ tên người nhận</Label>
                        <Input
                          className="mt-1 bg-white"
                          placeholder="Nguyễn Văn A"
                          {...register("recipient_name")}
                        />
                        {addrErrors.recipient_name && (
                          <p className="mt-1 text-xs text-rose-600">
                            {addrErrors.recipient_name.message}
                          </p>
                        )}
                      </div>
                      <div>
                        <Label className="text-xs">Số điện thoại</Label>
                        <Input
                          className="mt-1 bg-white"
                          placeholder="0905123456"
                          {...register("phone")}
                        />
                        {addrErrors.phone && (
                          <p className="mt-1 text-xs text-rose-600">
                            {addrErrors.phone.message}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <Label className="text-xs">Tỉnh / Thành phố</Label>
                        <Input
                          className="mt-1 bg-white"
                          placeholder="TP. Hồ Chí Minh"
                          {...register("province")}
                        />
                        {addrErrors.province && (
                          <p className="mt-1 text-xs text-rose-600">
                            {addrErrors.province.message}
                          </p>
                        )}
                      </div>
                      <div>
                        <Label className="text-xs">Quận / Huyện</Label>
                        <Input
                          className="mt-1 bg-white"
                          placeholder="Quận 1"
                          {...register("district")}
                        />
                        {addrErrors.district && (
                          <p className="mt-1 text-xs text-rose-600">
                            {addrErrors.district.message}
                          </p>
                        )}
                      </div>
                      <div>
                        <Label className="text-xs">Phường / Xã</Label>
                        <Input
                          className="mt-1 bg-white"
                          placeholder="Phường Bến Nghé"
                          {...register("ward")}
                        />
                        {addrErrors.ward && (
                          <p className="mt-1 text-xs text-rose-600">
                            {addrErrors.ward.message}
                          </p>
                        )}
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs">Số nhà, tên đường</Label>
                      <Input
                        className="mt-1 bg-white"
                        placeholder="68 Nguyễn Huệ"
                        {...register("street_address")}
                      />
                      {addrErrors.street_address && (
                        <p className="mt-1 text-xs text-rose-600">
                          {addrErrors.street_address.message}
                        </p>
                      )}
                    </div>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={savingAddr}
                      className="bg-blue-600 hover:bg-blue-700"
                    >
                      {savingAddr ? "Đang lưu..." : "Lưu và chọn địa chỉ này"}
                    </Button>
                  </form>
                )}
              </section>

              {/* Block 2: Note */}
              <section className="rounded-xl border border-slate-200 bg-white p-6">
                <Label
                  htmlFor="order-note"
                  className="text-base font-semibold text-slate-900"
                >
                  2. Ghi chú giao hàng (tùy chọn)
                </Label>
                <Textarea
                  id="order-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ví dụ: Giao giờ hành chính, gọi trước khi giao 15 phút..."
                  className="mt-3"
                  rows={3}
                />
              </section>

              {/* Block 3: Payment Method */}
              <section className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="mb-4 text-base font-semibold text-slate-900">
                  3. Phương thức thanh toán
                </h2>
                <RadioGroup
                  value={paymentMethod}
                  onValueChange={(v) =>
                    setPaymentMethod(v === "ONLINE" ? "ONLINE" : "COD")
                  }
                  className="space-y-3"
                >
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                      paymentMethod === "COD"
                        ? "border-2 border-blue-600 bg-blue-50/40"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <RadioGroupItem value="COD" className="mt-1" />
                    <Banknote
                      className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
                      strokeWidth={1.75}
                    />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        Thanh toán khi nhận hàng (COD)
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Thanh toán tiền mặt trực tiếp khi kiểm tra và nhận thiết bị.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                      paymentMethod === "ONLINE"
                        ? "border-2 border-blue-600 bg-blue-50/40"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <RadioGroupItem value="ONLINE" className="mt-1" />
                    <QrCode
                      className="mt-0.5 h-5 w-5 shrink-0 text-blue-600"
                      strokeWidth={1.75}
                    />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        Thanh toán Online (VietQR / Cổng thanh toán)
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Chuyển khoản nhanh qua mã QR, tự động xác nhận đơn hàng trong 15 phút.
                      </p>
                    </div>
                  </label>
                </RadioGroup>
              </section>
            </div>

            {/* Right Column: Sticky Order Summary (40%) */}
            <div className="lg:col-span-2">
              <div className="sticky top-6 rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="text-lg font-semibold text-slate-900">
                  Đơn hàng của bạn
                </h2>

                <div className="mt-4 max-h-72 divide-y divide-slate-100 overflow-y-auto pr-1">
                  {cart.items.map((item) => (
                    <div
                      key={item.variant_id}
                      className="flex items-center gap-3 py-3"
                    >
                      <img
                        src={item.thumbnail_url}
                        alt={item.product_name}
                        className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 bg-slate-50 object-contain p-1"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {item.product_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatVariantLabel(item.configuration, item.color)} ×{" "}
                          <span className="font-semibold tabular-nums">
                            {item.quantity}
                          </span>
                        </p>
                      </div>
                      <span className="text-sm font-semibold text-slate-900 tabular-nums">
                        {formatVnd(item.line_total)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 space-y-2.5 border-t border-slate-200 pt-4 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Tạm tính</span>
                    <span className="font-medium text-slate-900 tabular-nums">
                      {formatVnd(cart.subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Phí vận chuyển</span>
                    <span className="font-medium text-slate-900 tabular-nums">
                      {shippingFee === 0 ? "Miễn phí" : formatVnd(shippingFee)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
                    <span>Tổng thanh toán</span>
                    <span className="text-xl text-red-600 tabular-nums">
                      {formatVnd(totalAmount)}
                    </span>
                  </div>
                </div>

                <Button
                  type="button"
                  disabled={
                    placeOrderMutation.isPending ||
                    !effectiveAddressId ||
                    cart.has_unavailable_items
                  }
                  onClick={() => placeOrderMutation.mutate()}
                  className="mt-6 h-11 w-full bg-blue-600 text-sm font-semibold hover:bg-blue-700"
                >
                  {placeOrderMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Đang xử lý...</span>
                    </>
                  ) : paymentMethod === "ONLINE" ? (
                    "Tiếp tục thanh toán Online"
                  ) : (
                    "Xác nhận Đặt hàng"
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>

      <AlertDialog
        open={Boolean(stockErrorMsg)}
        onOpenChange={(o) => !o && setStockErrorMsg(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Không đủ tồn kho</AlertDialogTitle>
            <AlertDialogDescription>{stockErrorMsg}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => router.push("/gio-hang")}>
              Quay lại giỏ hàng để điều chỉnh
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
