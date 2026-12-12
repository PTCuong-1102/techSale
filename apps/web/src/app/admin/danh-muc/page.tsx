"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FolderTree, Loader2, Pencil, Plus } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";

type AdminCategoryDto = ApiSchemas["AdminCategoryDto"];

const NONE_PARENT_VALUE = "__none__";

const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập tên danh mục.")
    .max(120, "Tên danh mục tối đa 120 ký tự."),
  slug: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập slug.")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug chỉ chứa chữ thường không dấu, số và dấu gạch ngang."
    ),
  parent_id: z.string(),
  display_order: z
    .number({ error: "Thứ tự phải là số nguyên." })
    .int("Thứ tự phải là số nguyên.")
    .min(0, "Thứ tự không được âm."),
  image_url: z.string().trim(),
  is_active: z.boolean(),
});

type CategoryFormValues = z.infer<typeof categorySchema>;

export default function AdminCategoriesPage() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AdminCategoryDto | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/admin/categories");
      if (error) throw error;
      return data.data;
    },
  });

  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data]
  );

  const categoryNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of categories) {
      map[c.id] = c.name;
    }
    return map;
  }, [categories]);

  const sortedCategories = useMemo(() => {
    const roots = categories.filter((c) => !c.parent_id);
    const childrenMap = new Map<string, AdminCategoryDto[]>();
    for (const c of categories) {
      if (c.parent_id) {
        const list = childrenMap.get(c.parent_id) ?? [];
        list.push(c);
        childrenMap.set(c.parent_id, list);
      }
    }
    const ordered: AdminCategoryDto[] = [];
    for (const root of roots) {
      ordered.push(root);
      const children = childrenMap.get(root.id) ?? [];
      ordered.push(...children);
    }
    // Include any orphans whose parent wasn't found in roots
    const seen = new Set(ordered.map((c) => c.id));
    for (const c of categories) {
      if (!seen.has(c.id)) ordered.push(c);
    }
    return ordered;
  }, [categories]);

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: "",
      slug: "",
      parent_id: NONE_PARENT_VALUE,
      display_order: 0,
      image_url: "",
      is_active: true,
    },
  });

  const openCreateDialog = () => {
    setEditing(null);
    setSlugTouched(false);
    form.reset({
      name: "",
      slug: "",
      parent_id: NONE_PARENT_VALUE,
      display_order: categories.length,
      image_url: "",
      is_active: true,
    });
    setDialogOpen(true);
  };

  const openEditDialog = (cat: AdminCategoryDto) => {
    setEditing(cat);
    setSlugTouched(true);
    form.reset({
      name: cat.name,
      slug: cat.slug,
      parent_id: cat.parent_id ?? NONE_PARENT_VALUE,
      display_order: cat.display_order,
      image_url: cat.image_url ?? "",
      is_active: cat.is_active,
    });
    setDialogOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async (values: CategoryFormValues) => {
      const cleanImage = values.image_url.trim() || null;

      if (!editing) {
        const { data, error } = await api.POST("/api/v1/admin/categories", {
          body: {
            name: values.name.trim(),
            slug: values.slug.trim(),
            parent_id:
              values.parent_id === NONE_PARENT_VALUE ? null : values.parent_id,
            display_order: values.display_order,
            image_url: cleanImage,
            is_active: values.is_active,
          },
        });
        if (error) throw error;
        return data.data;
      }

      const resolvedParentId =
        values.parent_id === NONE_PARENT_VALUE
          ? editing.parent_id
            ? editing.id
            : null
          : values.parent_id;

      const { data, error } = await api.PATCH("/api/v1/admin/categories/{id}", {
        params: { path: { id: editing.id } },
        body: {
          name: values.name.trim(),
          slug: values.slug.trim(),
          parent_id: resolvedParentId,
          display_order: values.display_order,
          image_url: cleanImage,
          is_active: values.is_active,
        },
      });
      if (error) throw error;
      return data.data;
    },
    onSuccess: () => {
      toast.success(
        editing
          ? "Đã cập nhật danh mục thành công."
          : "Đã tạo danh mục mới thành công."
      );
      queryClient.invalidateQueries({ queryKey: ["admin", "categories"] });
      setDialogOpen(false);
    },
    onError: (err) => {
      const parsed = extractApiError(err, "Không thể lưu danh mục.");
      toast.error(parsed.message);
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async ({
      id,
      is_active,
    }: {
      id: string;
      is_active: boolean;
    }) => {
      setTogglingId(id);
      const { data, error } = await api.PATCH("/api/v1/admin/categories/{id}", {
        params: { path: { id } },
        body: { is_active },
      });
      if (error) throw error;
      return data.data;
    },
    onSuccess: (updated) => {
      toast.success(
        updated.is_active
          ? `Đã bật hiển thị danh mục "${updated.name}".`
          : `Đã ẩn danh mục "${updated.name}".`
      );
      queryClient.invalidateQueries({ queryKey: ["admin", "categories"] });
    },
    onError: (err) => {
      const parsed = extractApiError(err, "Không thể cập nhật trạng thái.");
      toast.error(parsed.message);
    },
    onSettled: () => {
      setTogglingId(null);
    },
  });

  const availableParents = categories.filter(
    (c) => !c.parent_id && c.id !== editing?.id
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium tracking-tight text-foreground">
            Quản lý Danh mục
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tổ chức cây danh mục sản phẩm và thứ tự hiển thị trên cửa hàng.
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

      {categoriesQuery.isLoading ? (
        <div className="space-y-3 rounded-xl border border-border bg-card p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      ) : sortedCategories.length === 0 ? (
        <EmptyState
          title="Chưa có danh mục nào"
          description="Hãy tạo danh mục sản phẩm đầu tiên để bắt đầu phân loại hàng hóa."
          ctaLabel="+ Thêm mới"
          onCtaClick={openCreateDialog}
          icon={<FolderTree className="h-12 w-12" strokeWidth={1.5} />}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-muted/50">
                <TableHead className="px-4 text-xs text-muted-foreground">
                  Tên danh mục
                </TableHead>
                <TableHead className="px-4 text-xs text-muted-foreground">
                  Slug
                </TableHead>
                <TableHead className="px-4 text-xs text-muted-foreground">
                  Danh mục cha
                </TableHead>
                <TableHead className="px-4 text-right text-xs text-muted-foreground">
                  Thứ tự
                </TableHead>
                <TableHead className="px-4 text-center text-xs text-muted-foreground">
                  Hiển thị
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
              {sortedCategories.map((cat) => {
                const isChild = Boolean(cat.parent_id);
                const parentName = cat.parent_id
                  ? categoryNameById[cat.parent_id]
                  : null;
                return (
                  <TableRow key={cat.id}>
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {isChild && (
                          <span className="ml-3 text-muted-foreground">↳</span>
                        )}
                        <span
                          className={
                            isChild
                              ? "text-sm font-medium text-foreground/85"
                              : "text-sm font-semibold text-foreground"
                          }
                        >
                          {cat.name}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {cat.slug}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-sm text-muted-foreground">
                      {parentName ? (
                        <span className="inline-flex items-center rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs font-medium text-foreground/80">
                          {parentName}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground/70">
                          Danh mục gốc
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right text-sm text-foreground/80 tabular-nums">
                      {cat.display_order}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-center">
                      <div className="inline-flex items-center justify-center">
                        <Switch
                          checked={cat.is_active}
                          disabled={togglingId === cat.id}
                          onCheckedChange={(checked) =>
                            toggleActiveMutation.mutate({
                              id: cat.id,
                              is_active: checked,
                            })
                          }
                          aria-label={`Bật hoặc tắt danh mục ${cat.name}`}
                        />
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                      {formatDateShort(cat.created_at)}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => openEditDialog(cat)}
                        className="border-border"
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Sửa</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Create / Edit Category Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Chỉnh sửa danh mục" : "Thêm danh mục mới"}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? "Cập nhật thông tin danh mục sản phẩm."
                : "Nhập thông tin danh mục mới. Slug sẽ tự động tạo theo tên."}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={form.handleSubmit((values) => saveMutation.mutate(values))}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="cat-name">
                Tên danh mục <span className="text-coral">*</span>
              </Label>
              <Input
                id="cat-name"
                placeholder="VD: Laptop Gaming"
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
              <Label htmlFor="cat-slug">
                Đường dẫn (Slug) <span className="text-coral">*</span>
              </Label>
              <Input
                id="cat-slug"
                className="font-mono text-sm"
                placeholder="laptop-gaming"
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Danh mục cha</Label>
                <Controller
                  control={form.control}
                  name="parent_id"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(val) => {
                        if (val) field.onChange(val);
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {(val: string | null) => {
                            if (!val || val === NONE_PARENT_VALUE) {
                              return "Không có (Danh mục gốc)";
                            }
                            return categoryNameById[val] ?? "Chọn danh mục cha";
                          }}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE_PARENT_VALUE}>
                          Không có (Danh mục gốc)
                        </SelectItem>
                        {availableParents.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cat-order">Thứ tự hiển thị</Label>
                <Input
                  id="cat-order"
                  type="number"
                  min={0}
                  className="tabular-nums"
                  {...form.register("display_order", { valueAsNumber: true })}
                />
                {form.formState.errors.display_order && (
                  <p className="text-xs text-coral">
                    {form.formState.errors.display_order.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-image">URL ảnh đại diện (tùy chọn)</Label>
              <Input
                id="cat-image"
                placeholder="https://..."
                {...form.register("image_url")}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/50 px-3 py-2.5">
              <div>
                <p className="text-sm font-medium text-foreground">
                  Hiển thị danh mục
                </p>
                <p className="text-xs text-muted-foreground">
                  Bật để hiển thị danh mục trên menu cửa hàng.
                </p>
              </div>
              <Controller
                control={form.control}
                name="is_active"
                render={({ field }) => (
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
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
                  {saveMutation.isPending ? "Đang lưu..." : "Lưu danh mục"}
                </span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
