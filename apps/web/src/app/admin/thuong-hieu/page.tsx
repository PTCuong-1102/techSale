"use client";

import Image from "next/image";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Award, Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { api, extractApiError, type ApiSchemas } from "@/lib/api-client";
import { slugifyVi } from "@/lib/slugify";
import { formatDateShort } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";

type AdminBrandDto = ApiSchemas["AdminBrandDto"];

const brandSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập tên thương hiệu.")
    .max(120, "Tên thương hiệu tối đa 120 ký tự."),
  slug: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập slug.")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug chỉ chứa chữ thường không dấu, số và dấu gạch ngang."
    ),
  logo_url: z.string().trim(),
  description: z.string().trim(),
});

type BrandFormValues = z.infer<typeof brandSchema>;

export default function AdminBrandsPage() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AdminBrandDto | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);

  const brandsQuery = useQuery({
    queryKey: ["admin", "brands"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/admin/brands");
      if (error) throw error;
      return data.data;
    },
  });

  const brands = brandsQuery.data ?? [];

  const form = useForm<BrandFormValues>({
    resolver: zodResolver(brandSchema),
    defaultValues: {
      name: "",
      slug: "",
      logo_url: "",
      description: "",
    },
  });

  const openCreateDialog = () => {
    setEditing(null);
    setSlugTouched(false);
    form.reset({
      name: "",
      slug: "",
      logo_url: "",
      description: "",
    });
    setDialogOpen(true);
  };

  const openEditDialog = (brand: AdminBrandDto) => {
    setEditing(brand);
    setSlugTouched(true);
    form.reset({
      name: brand.name,
      slug: brand.slug,
      logo_url: brand.logo_url ?? "",
      description: brand.description ?? "",
    });
    setDialogOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async (values: BrandFormValues) => {
      const logoUrl = values.logo_url.trim() || null;
      const description = values.description.trim() || null;

      if (!editing) {
        const { data, error } = await api.POST("/api/v1/admin/brands", {
          body: {
            name: values.name.trim(),
            slug: values.slug.trim(),
            logo_url: logoUrl,
            description,
          },
        });
        if (error) throw error;
        return data.data;
      }

      const { data, error } = await api.PATCH("/api/v1/admin/brands/{id}", {
        params: { path: { id: editing.id } },
        body: {
          name: values.name.trim(),
          slug: values.slug.trim(),
          logo_url: logoUrl,
          description,
        },
      });
      if (error) throw error;
      return data.data;
    },
    onSuccess: () => {
      toast.success(
        editing
          ? "Đã cập nhật thương hiệu thành công."
          : "Đã thêm thương hiệu mới thành công."
      );
      queryClient.invalidateQueries({ queryKey: ["admin", "brands"] });
      setDialogOpen(false);
    },
    onError: (err) => {
      const parsed = extractApiError(err, "Không thể lưu thương hiệu.");
      toast.error(parsed.message);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium tracking-tight text-foreground">
            Quản lý Thương hiệu
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Danh sách các hãng sản xuất thiết bị công nghệ phân phối tại
            techSale.
          </p>
        </div>
        <Button
          onClick={openCreateDialog}
          className="bg-cobalt text-white dark:bg-electric dark:text-white-100 hover:bg-cobalt/90 dark:hover:bg-electric/90"
        >
          <Plus className="h-4 w-4" strokeWidth={1.5} />
          <span>Thêm mới</span>
        </Button>
      </div>

      {brandsQuery.isLoading ? (
        <div className="space-y-3 rounded-xl border border-border bg-card p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      ) : brands.length === 0 ? (
        <EmptyState
          title="Chưa có thương hiệu nào"
          description="Hãy thêm các thương hiệu như Apple, Dell, Asus, Samsung để gắn cho sản phẩm."
          ctaLabel="+ Thêm mới"
          onCtaClick={openCreateDialog}
          icon={<Award className="h-12 w-12" strokeWidth={1.5} />}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-muted/50">
                <TableHead className="px-4 text-xs text-muted-foreground">
                  Thương hiệu
                </TableHead>
                <TableHead className="px-4 text-xs text-muted-foreground">
                  Slug
                </TableHead>
                <TableHead className="px-4 text-xs text-muted-foreground">
                  Mô tả
                </TableHead>
                <TableHead className="px-4 text-xs text-muted-foreground">
                  Ngày tạo
                </TableHead>
                <TableHead className="px-4 text-right text-xs text-muted-foreground">
                  Thao tác
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {brands.map((brand) => (
                <TableRow key={brand.id}>
                  <TableCell className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {brand.logo_url ? (
                        <Image
                          src={brand.logo_url}
                          alt={brand.name}
                          width={36}
                          height={36}
                          className="h-9 w-9 rounded-lg border border-border bg-muted/50 object-contain p-1 dark:bg-night-raised/70"
                        />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-xs font-medium text-secondary-foreground">
                          {brand.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span className="text-sm font-semibold text-foreground">
                        {brand.name}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-3 font-mono text-xs text-muted-foreground">
                    {brand.slug}
                  </TableCell>
                  <TableCell className="max-w-md px-4 py-3 text-sm text-muted-foreground whitespace-normal">
                    <p className="line-clamp-2">
                      {brand.description || (
                        <span className="text-xs text-muted-foreground/70">
                          Chưa có mô tả
                        </span>
                      )}
                    </p>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                    {formatDateShort(brand.created_at)}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => openEditDialog(brand)}
                      className="border-border"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Sửa</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Create / Edit Brand Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Chỉnh sửa thương hiệu" : "Thêm thương hiệu mới"}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? "Cập nhật thông tin thương hiệu."
                : "Nhập thông tin thương hiệu mới. Slug tự động sinh theo tên."}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={form.handleSubmit((values) => saveMutation.mutate(values))}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="brand-name">
                Tên thương hiệu <span className="text-coral">*</span>
              </Label>
              <Input
                id="brand-name"
                placeholder="VD: Apple"
                {...form.register("name", {
                  onChange: (e) => {
                    if (!editing && !slugTouched) {
                      form.setValue("slug", slugifyVi(e.target.value), {
                        shouldValidate: true,
                      });
                    }
                  },
                })}
              />
              {form.formState.errors.name && (
                <p className="text-xs text-coral">
                  {form.formState.errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="brand-slug">
                Đường dẫn (Slug) <span className="text-coral">*</span>
              </Label>
              <Input
                id="brand-slug"
                className="font-mono text-sm"
                placeholder="apple"
                {...form.register("slug", {
                  onChange: () => setSlugTouched(true),
                })}
              />
              {form.formState.errors.slug && (
                <p className="text-xs text-coral">
                  {form.formState.errors.slug.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="brand-logo">URL Logo (tùy chọn)</Label>
              <Input
                id="brand-logo"
                placeholder="https://..."
                {...form.register("logo_url")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="brand-desc">Mô tả ngắn (tùy chọn)</Label>
              <Textarea
                id="brand-desc"
                rows={3}
                placeholder="Thông tin giới thiệu thương hiệu..."
                {...form.register("description")}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={saveMutation.isPending}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={saveMutation.isPending}
                className="bg-cobalt text-white dark:bg-electric dark:text-white-100 hover:bg-cobalt/90 dark:hover:bg-electric/90"
              >
                {saveMutation.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                <span>
                  {saveMutation.isPending ? "Đang lưu..." : "Lưu thương hiệu"}
                </span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
