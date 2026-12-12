"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api, extractApiError } from "@/lib/api-client";
import { useGuestCartStore } from "@/stores/guest-cart.store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toast } from "sonner";

const registerSchema = z
  .object({
    full_name: z.string().min(2, "Họ tên tối thiểu 2 ký tự"),
    email: z.string().email("Email không hợp lệ"),
    password: z.string().min(8, "Mật khẩu phải có ít nhất 8 ký tự"),
    confirm_password: z.string().min(1, "Vui lòng xác nhận mật khẩu"),
  })
  .refine((d) => d.password === d.confirm_password, {
    message: "Mật khẩu xác nhận không khớp",
    path: ["confirm_password"],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

function RegisterFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const guestItems = useGuestCartStore((s) => s.items);
  const clearGuestCart = useGuestCartStore((s) => s.clear);

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const rawCallback = searchParams.get("callbackUrl") || "/";
  const callbackUrl =
    rawCallback.startsWith("/") &&
    !rawCallback.startsWith("//") &&
    !rawCallback.startsWith("/\\")
      ? rawCallback
      : "/";

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    const { data, error } = await api.POST("/api/v1/auth/register", {
      body: {
        email: values.email,
        password: values.password,
        full_name: values.full_name,
      },
    });

    if (error || !data) {
      setServerError(extractApiError(error, "Đăng ký thất bại.").message);
      return;
    }

    if (guestItems.length > 0) {
      const mergeRes = await api.POST("/api/v1/cart/merge", {
        body: { items: guestItems },
      });
      if (mergeRes.error || !mergeRes.data) {
        toast.warning(
          "Chưa thể đồng bộ giỏ hàng tạm. Giỏ hàng của bạn vẫn được giữ lại."
        );
      } else {
        clearGuestCart();
        for (const w of mergeRes.data.warnings ?? []) {
          toast.warning(w);
        }
      }
    }

    await queryClient.invalidateQueries({ queryKey: ["auth"] });
    await queryClient.invalidateQueries({ queryKey: ["cart"] });
    toast.success("Đã tạo tài khoản");
    router.push(callbackUrl);
    router.refresh();
  };

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl font-semibold text-foreground">
          Tạo tài khoản mới
        </CardTitle>
        <CardDescription>
          Đăng ký miễn phí để quản lý sổ địa chỉ và theo dõi đơn hàng techSale.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {serverError && (
            <div className="rounded-lg border border-coral/30 bg-coral/10 px-3 py-2 text-sm text-coral dark:border-coral/40 dark:bg-coral/20 dark:text-coral">
              {serverError}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="full_name">Họ và tên</Label>
            <Input
              id="full_name"
              placeholder="Nguyễn Văn A"
              {...register("full_name")}
            />
            {errors.full_name && (
              <p className="text-xs text-coral">
                {errors.full_name.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@example.com"
              {...register("email")}
            />
            {errors.email && (
              <p className="text-xs text-coral">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Mật khẩu (tối thiểu 8 ký tự)</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                className="pr-10"
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs text-coral">{errors.password.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirm_password">Xác nhận mật khẩu</Label>
            <Input
              id="confirm_password"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              {...register("confirm_password")}
            />
            {errors.confirm_password && (
              <p className="text-xs text-coral">
                {errors.confirm_password.message}
              </p>
            )}
          </div>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-10 w-full bg-cobalt font-medium text-white dark:bg-electric dark:text-white-100 hover:bg-cobalt/90"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Đang tạo tài khoản...</span>
              </>
            ) : (
              "Đăng ký"
            )}
          </Button>
        </form>

        <div className="mt-5 border-t border-border pt-4 text-center text-sm text-muted-foreground">
          Đã có tài khoản?{" "}
          <Link
            href={
              callbackUrl !== "/"
                ? `/dang-nhap?callbackUrl=${encodeURIComponent(callbackUrl)}`
                : "/dang-nhap"
            }
            className="font-semibold text-ink hover:underline dark:text-white-100"
          >
            Đăng nhập
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterFormInner />
    </Suspense>
  );
}
