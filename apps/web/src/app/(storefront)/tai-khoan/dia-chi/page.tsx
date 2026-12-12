"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { api, extractApiError, type ApiSchemas } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

type AddressDto = ApiSchemas["AddressDto"];

const addrSchema = z.object({
  recipient_name: z.string().min(2, "Nhập tên người nhận"),
  phone: z.string().min(8, "Số điện thoại không hợp lệ"),
  province: z.string().min(1, "Nhập Tỉnh/Thành phố"),
  district: z.string().min(1, "Nhập Quận/Huyện"),
  ward: z.string().min(1, "Nhập Phường/Xã"),
  street_address: z.string().min(2, "Nhập địa chỉ cụ thể"),
  is_default: z.boolean(),
});

type AddrFormValues = z.infer<typeof addrSchema>;

export default function AddressesPage() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AddressDto | null>(null);

  const { data: addresses = [], isLoading } = useQuery<AddressDto[]>({
    queryKey: ["addresses"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/users/me/addresses");
      if (error || !data) throw new Error(extractApiError(error).message);
      return data.data;
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<AddrFormValues>({
    resolver: zodResolver(addrSchema),
    defaultValues: {
      recipient_name: "",
      phone: "",
      province: "",
      district: "",
      ward: "",
      street_address: "",
      is_default: false,
    },
  });

  const isDefaultValue = useWatch({ control, name: "is_default" });

  const openCreate = () => {
    setEditing(null);
    reset({
      recipient_name: "",
      phone: "",
      province: "",
      district: "",
      ward: "",
      street_address: "",
      is_default: addresses.length === 0,
    });
    setDialogOpen(true);
  };

  const openEdit = (addr: AddressDto) => {
    setEditing(addr);
    reset({
      recipient_name: addr.recipient_name,
      phone: addr.phone,
      province: addr.province,
      district: addr.district,
      ward: addr.ward,
      street_address: addr.street_address,
      is_default: addr.is_default,
    });
    setDialogOpen(true);
  };

  const onSubmit = async (values: AddrFormValues) => {
    if (editing) {
      const { error } = await api.PATCH("/api/v1/users/me/addresses/{id}", {
        params: { path: { id: editing.id } },
        body: values,
      });
      if (error) {
        toast.error(extractApiError(error).message);
        return;
      }
      toast.success("Đã cập nhật địa chỉ");
    } else {
      const { error } = await api.POST("/api/v1/users/me/addresses", {
        body: values,
      });
      if (error) {
        toast.error(extractApiError(error).message);
        return;
      }
      toast.success("Đã thêm địa chỉ mới");
    }
    setDialogOpen(false);
    queryClient.invalidateQueries({ queryKey: ["addresses"] });
  };

  const setDefaultMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.PATCH("/api/v1/users/me/addresses/{id}", {
        params: { path: { id } },
        body: { is_default: true },
      });
      if (error) throw new Error(extractApiError(error).message);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["addresses"] });
      toast.success("Đã đặt làm địa chỉ mặc định");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.DELETE("/api/v1/users/me/addresses/{id}", {
        params: { path: { id } },
      });
      if (error) throw new Error(extractApiError(error).message);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["addresses"] });
      toast.success("Đã xóa địa chỉ");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card className="border-border bg-card">
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <CardTitle className="text-xl font-medium text-foreground">
          Sổ địa chỉ giao hàng
        </CardTitle>
        <Button
          size="sm"
          onClick={openCreate}
          className="bg-cobalt text-white dark:bg-electric dark:text-white-100 hover:bg-cobalt/90 dark:hover:bg-electric/90"
        >
          <Plus className="h-4 w-4" />
          <span>Thêm địa chỉ mới</span>
        </Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-40 w-full rounded-xl" />
        ) : addresses.length === 0 ? (
          <EmptyState
            title="Chưa có địa chỉ giao hàng"
            description="Thêm địa chỉ để đặt hàng nhanh hơn khi thanh toán."
            ctaLabel="Thêm địa chỉ đầu tiên"
            onCtaClick={openCreate}
            icon={<MapPin className="h-12 w-12 text-muted-foreground/50" strokeWidth={1.5} />}
          />
        ) : (
          <div className="space-y-3">
            {addresses.map((addr) => (
              <div
                key={addr.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-border p-4 sm:flex-row sm:items-center"
              >
                <div className="text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">
                      {addr.recipient_name}
                    </span>
                    <span className="text-muted-foreground">• {addr.phone}</span>
                    {addr.is_default && (
                      <span className="rounded-full border border-teal/40 bg-canvas/60 px-2 py-0.5 text-xs font-medium text-ink dark:border-night-line dark:bg-night-raised/50 dark:text-white-100">
                        Mặc định
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    {addr.street_address}, {addr.ward}, {addr.district},{" "}
                    {addr.province}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!addr.is_default && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDefaultMutation.mutate(addr.id)}
                    >
                      <Star className="h-3.5 w-3.5" />
                      <span>Đặt mặc định</span>
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEdit(addr)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Sửa</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => deleteMutation.mutate(addr.id)}
                    className="text-muted-foreground hover:text-coral dark:hover:text-coral"
                    aria-label="Xóa địa chỉ"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Cập nhật địa chỉ" : "Thêm địa chỉ giao hàng mới"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label className="text-xs">Tên người nhận</Label>
                <Input className="mt-1" {...register("recipient_name")} />
                {errors.recipient_name && (
                  <p className="mt-1 text-xs text-coral">
                    {errors.recipient_name.message}
                  </p>
                )}
              </div>
              <div>
                <Label className="text-xs">Số điện thoại</Label>
                <Input className="mt-1" {...register("phone")} />
                {errors.phone && (
                  <p className="mt-1 text-xs text-coral">
                    {errors.phone.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <Label className="text-xs">Tỉnh / Thành phố</Label>
                <Input className="mt-1" {...register("province")} />
                {errors.province && (
                  <p className="mt-1 text-xs text-coral">
                    {errors.province.message}
                  </p>
                )}
              </div>
              <div>
                <Label className="text-xs">Quận / Huyện</Label>
                <Input className="mt-1" {...register("district")} />
                {errors.district && (
                  <p className="mt-1 text-xs text-coral">
                    {errors.district.message}
                  </p>
                )}
              </div>
              <div>
                <Label className="text-xs">Phường / Xã</Label>
                <Input className="mt-1" {...register("ward")} />
                {errors.ward && (
                  <p className="mt-1 text-xs text-coral">
                    {errors.ward.message}
                  </p>
                )}
              </div>
            </div>

            <div>
              <Label className="text-xs">Số nhà, tên đường</Label>
              <Input className="mt-1" {...register("street_address")} />
              {errors.street_address && (
                <p className="mt-1 text-xs text-coral">
                  {errors.street_address.message}
                </p>
              )}
            </div>

            <label className="flex items-center gap-2 pt-1 text-sm text-foreground/80">
              <Checkbox
                checked={isDefaultValue}
                onCheckedChange={(v) => setValue("is_default", Boolean(v))}
              />
              <span>Đặt làm địa chỉ mặc định</span>
            </label>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="bg-cobalt text-white dark:bg-electric dark:text-white-100 hover:bg-cobalt/90"
              >
                {isSubmitting ? "Đang lưu..." : "Lưu địa chỉ"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
