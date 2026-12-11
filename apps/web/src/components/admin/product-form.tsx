"use client";

import Image from "next/image";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertCircle,
  ImagePlus,
  Link2,
  Loader2,
  Plus,
  Star,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { api, extractApiError, type ApiSchemas } from "@/lib/api-client";
import { slugifyVi } from "@/lib/slugify";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

type AdminProductDetailDto = ApiSchemas["AdminProductDetailDto"];

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);
const MAX_IMAGE_BYTES = 5_242_880; // 5MB
const NONE_SKU = "__none__";

const imageItemSchema = z.object({
  image_url: z.string().trim().min(1, "Thiếu URL ảnh."),
  alt_text: z.string(),
  display_order: z.number().int().min(0),
  is_primary: z.boolean(),
  variant_sku: z.string(),
});

const specItemSchema = z.object({
  label: z.string().trim().min(1, "Vui lòng nhập tên thông số."),
  value: z.string().trim().min(1, "Vui lòng nhập giá trị thông số."),
});

const variantItemSchema = z.object({
  id: z.string().nullable().optional(),
  sku: z.string().trim().min(1, "Mã SKU không được để trống."),
  configuration: z.string(),
  color: z.string(),
  original_price: z
    .number({ error: "Giá niêm yết phải là số." })
    .int("Giá niêm yết phải là số nguyên.")
    .min(0, "Giá niêm yết phải ≥ 0."),
  sale_price: z
    .number({ error: "Giá bán phải là số." })
    .int("Giá bán phải là số nguyên.")
    .min(0, "Giá bán phải ≥ 0."),
  stock_quantity: z
    .number({ error: "Tồn kho phải là số." })
    .int("Tồn kho phải là số nguyên.")
    .min(0, "Tồn kho không được âm (< 0)."),
  is_active: z.boolean(),
});

const productFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Vui lòng nhập tên sản phẩm.")
      .max(200, "Tên sản phẩm tối đa 200 ký tự."),
    slug: z
      .string()
      .trim()
      .min(1, "Vui lòng nhập đường dẫn (slug).")
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Slug chỉ chứa chữ thường không dấu, số và dấu gạch ngang."
      ),
    category_id: z.string().min(1, "Vui lòng chọn danh mục."),
    brand_id: z.string().min(1, "Vui lòng chọn thương hiệu."),
    short_description: z.string(),
    description: z.string(),
    thumbnail_url: z
      .string()
      .trim()
      .min(1, "Vui lòng tải lên ít nhất 1 ảnh đại diện hoặc nhập URL ảnh."),
    is_featured: z.boolean(),
    is_active: z.boolean(),
    images: z.array(imageItemSchema),
    specifications: z.array(specItemSchema),
    variants: z
      .array(variantItemSchema)
      .min(1, "Sản phẩm phải có ít nhất 1 biến thể SKU."),
  })
  .superRefine((data, ctx) => {
    const seenSkus = new Map<string, number>();
    const seenCombos = new Map<string, number>();

    data.variants.forEach((v, idx) => {
      if (v.sale_price > v.original_price) {
        ctx.addIssue({
          code: "custom",
          path: ["variants", idx, "sale_price"],
          message: "Giá bán không được lớn hơn giá niêm yết.",
        });
      }

      const skuKey = v.sku.trim().toUpperCase();
      if (skuKey) {
        if (seenSkus.has(skuKey)) {
          const firstIdx = seenSkus.get(skuKey)!;
          ctx.addIssue({
            code: "custom",
            path: ["variants", idx, "sku"],
            message: `Trùng mã SKU với dòng ${firstIdx + 1}.`,
          });
        } else {
          seenSkus.set(skuKey, idx);
        }
      }

      const comboKey = `${v.color.trim().toLowerCase()}||${v.configuration
        .trim()
        .toLowerCase()}`;
      if (seenCombos.has(comboKey)) {
        const firstIdx = seenCombos.get(comboKey)!;
        ctx.addIssue({
          code: "custom",
          path: ["variants", idx, "color"],
          message: `Trùng tổ hợp (Màu sắc, Cấu hình) với dòng ${firstIdx + 1}.`,
        });
      } else {
        seenCombos.set(comboKey, idx);
      }
    });
  });

type ProductFormValues = z.infer<typeof productFormSchema>;

interface UploadingItem {
  tempId: string;
  fileName: string;
  error?: string;
}

function mapInitialValues(product?: AdminProductDetailDto): ProductFormValues {
  if (!product) {
    return {
      name: "",
      slug: "",
      category_id: "",
      brand_id: "",
      short_description: "",
      description: "",
      thumbnail_url: "",
      is_featured: false,
      is_active: true,
      images: [],
      specifications: [{ label: "", value: "" }],
      variants: [
        {
          id: null,
          sku: "",
          configuration: "",
          color: "",
          original_price: 0,
          sale_price: 0,
          stock_quantity: 0,
          is_active: true,
        },
      ],
    };
  }

  const variantIdToSku = new Map<string, string>();
  for (const v of product.variants) {
    variantIdToSku.set(v.id, v.sku);
  }

  return {
    name: product.name,
    slug: product.slug,
    category_id: product.category_id,
    brand_id: product.brand_id,
    short_description: product.short_description ?? "",
    description: product.description ?? "",
    thumbnail_url: product.thumbnail_url,
    is_featured: product.is_featured,
    is_active: product.is_active,
    images: product.images.map((img) => ({
      image_url: img.image_url,
      alt_text: img.alt_text ?? "",
      display_order: img.display_order,
      is_primary: img.is_primary,
      variant_sku: img.variant_id
        ? (variantIdToSku.get(img.variant_id) ?? "")
        : "",
    })),
    specifications: product.specifications.map((s) => ({
      label: s.label,
      value: s.value,
    })),
    variants: product.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      configuration: v.configuration ?? "",
      color: v.color ?? "",
      original_price: v.original_price,
      sale_price: v.sale_price,
      stock_quantity: v.stock_quantity,
      is_active: v.is_active,
    })),
  };
}

export function ProductForm({
  initialProduct,
}: {
  initialProduct?: AdminProductDetailDto;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isEdit = Boolean(initialProduct);

  // Stock values as loaded, used for optimistic concurrency control: the API
  // rejects the save with STOCK_CHANGED if a purchase changed them meanwhile.
  const expectedStockRef = useRef<Record<string, number>>(
    Object.fromEntries(
      (initialProduct?.variants ?? []).map((v) => [v.id, v.stock_quantity])
    )
  );

  const [slugTouched, setSlugTouched] = useState(isEdit);
  const [manualImageUrl, setManualImageUrl] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingItems, setUploadingItems] = useState<UploadingItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const categoriesQuery = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/admin/categories");
      if (error) throw error;
      return data.data;
    },
  });

  const brandsQuery = useQuery({
    queryKey: ["admin", "brands"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/admin/brands");
      if (error) throw error;
      return data.data;
    },
  });

  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data]
  );
  const brands = useMemo(() => brandsQuery.data ?? [], [brandsQuery.data]);

  const categoryNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of categories) map[c.id] = c.name;
    return map;
  }, [categories]);

  const brandNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const b of brands) map[b.id] = b.name;
    return map;
  }, [brands]);

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    mode: "onChange",
    reValidateMode: "onChange",
    defaultValues: mapInitialValues(initialProduct),
  });

  const imagesFieldArray = useFieldArray({
    control: form.control,
    name: "images",
  });

  const specsFieldArray = useFieldArray({
    control: form.control,
    name: "specifications",
  });

  const variantsFieldArray = useFieldArray({
    control: form.control,
    name: "variants",
  });

  const watchedVariants = useWatch({
    control: form.control,
    name: "variants",
  });
  const watchedImages = useWatch({
    control: form.control,
    name: "images",
  });
  const watchedThumbnailUrl = useWatch({
    control: form.control,
    name: "thumbnail_url",
  });

  const availableSkus = useMemo(() => {
    const skus: string[] = [];
    const seen = new Set<string>();
    for (const v of watchedVariants ?? []) {
      const trimmed = v.sku?.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        skus.push(trimmed);
      }
    }
    return skus;
  }, [watchedVariants]);

  // Compute inline combo/SKU duplicate hints synchronously for live table highlighting
  const variantLiveValidation = useMemo(() => {
    const rows = watchedVariants ?? [];
    const skuCount = new Map<string, number>();
    const comboCount = new Map<string, number>();

    for (const v of rows) {
      const skuKey = (v.sku ?? "").trim().toUpperCase();
      if (skuKey) skuCount.set(skuKey, (skuCount.get(skuKey) ?? 0) + 1);

      const comboKey = `${(v.color ?? "").trim().toLowerCase()}||${(
        v.configuration ?? ""
      )
        .trim()
        .toLowerCase()}`;
      comboCount.set(comboKey, (comboCount.get(comboKey) ?? 0) + 1);
    }

    return rows.map((v) => {
      const skuKey = (v.sku ?? "").trim().toUpperCase();
      const comboKey = `${(v.color ?? "").trim().toLowerCase()}||${(
        v.configuration ?? ""
      )
        .trim()
        .toLowerCase()}`;
      const orig = Number(v.original_price);
      const sale = Number(v.sale_price);
      const stock = Number(v.stock_quantity);

      return {
        missingSku: !skuKey,
        duplicateSku: Boolean(skuKey && (skuCount.get(skuKey) ?? 0) > 1),
        duplicateCombo: (comboCount.get(comboKey) ?? 0) > 1,
        invalidOriginal: Number.isNaN(orig) || orig < 0,
        invalidSale: Number.isNaN(sale) || sale < 0 || sale > orig,
        invalidStock: Number.isNaN(stock) || stock < 0,
      };
    });
  }, [watchedVariants]);

  const setPrimaryImage = (targetIdx: number) => {
    const currentImages = form.getValues("images");
    currentImages.forEach((_, idx) => {
      form.setValue(`images.${idx}.is_primary`, idx === targetIdx, {
        shouldDirty: true,
      });
    });
    const chosen = currentImages[targetIdx];
    if (chosen?.image_url) {
      form.setValue("thumbnail_url", chosen.image_url, {
        shouldValidate: true,
        shouldDirty: true,
      });
    }
  };

  const handleRemoveImage = (targetIdx: number) => {
    const current = form.getValues("images");
    const removedWasPrimary = current[targetIdx]?.is_primary;
    imagesFieldArray.remove(targetIdx);

    const remaining = form.getValues("images");
    if (removedWasPrimary) {
      if (remaining.length > 0) {
        form.setValue("images.0.is_primary", true, { shouldDirty: true });
        form.setValue("thumbnail_url", remaining[0].image_url, {
          shouldValidate: true,
        });
      } else {
        form.setValue("thumbnail_url", "", { shouldValidate: true });
      }
    }
  };

  const appendNewImage = (imageUrl: string, altText = "") => {
    const existing = form.getValues("images");
    const shouldBePrimary =
      existing.length === 0 || !existing.some((img) => img.is_primary);
    imagesFieldArray.append({
      image_url: imageUrl,
      alt_text: altText,
      display_order: existing.length,
      is_primary: shouldBePrimary,
      variant_sku: "",
    });
    if (shouldBePrimary) {
      form.setValue("thumbnail_url", imageUrl, { shouldValidate: true });
    }
  };

  const handleFilesUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    for (const file of files) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        toast.error(
          `File "${file.name}" không đúng định dạng (chỉ hỗ trợ JPEG, PNG, WebP, AVIF).`
        );
        continue;
      }
      if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
        toast.error(`File "${file.name}" vượt quá dung lượng tối đa 5MB.`);
        continue;
      }

      const tempId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      setUploadingItems((prev) => [...prev, { tempId, fileName: file.name }]);

      try {
        const { data, error } = await api.POST(
          "/api/v1/admin/uploads/presign",
          {
            body: {
              file_name: file.name,
              content_type: file.type,
              file_size: file.size,
            },
          }
        );

        if (error || !data?.data) {
          const parsed = extractApiError(
            error,
            "Không thể cấp URL tải ảnh lên."
          );
          throw new Error(parsed.message);
        }

        const { upload_url, public_url } = data.data;
        const isLocalUpload =
          upload_url.startsWith("/api/v1/") || upload_url.includes("/api/v1/");

        const uploadRes = await fetch(upload_url, {
          method: "PUT",
          headers: {
            "Content-Type": file.type,
          },
          body: file,
          credentials: isLocalUpload ? "include" : "omit",
        });

        if (!uploadRes.ok) {
          throw new Error(`Tải ảnh thất bại (HTTP ${uploadRes.status}).`);
        }

        appendNewImage(public_url, form.getValues("name") || file.name);
        setUploadingItems((prev) => prev.filter((item) => item.tempId !== tempId));
        toast.success(`Đã tải lên ảnh "${file.name}".`);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Lỗi tải ảnh lên máy chủ.";
        setUploadingItems((prev) =>
          prev.map((item) =>
            item.tempId === tempId ? { ...item, error: message } : item
          )
        );
        toast.error(`${file.name}: ${message}`);
      }
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleAddManualUrl = () => {
    const trimmed = manualImageUrl.trim();
    if (!trimmed) return;
    appendNewImage(trimmed, form.getValues("name"));
    setManualImageUrl("");
  };

  const saveMutation = useMutation({
    mutationFn: async (values: ProductFormValues) => {
      const cleanedImages = values.images.map((img, idx) => ({
        image_url: img.image_url.trim(),
        alt_text: img.alt_text.trim() || null,
        display_order: idx,
        is_primary: img.is_primary,
        variant_sku: img.variant_sku.trim() || null,
      }));

      // Ensure at least one primary if images exist
      if (
        cleanedImages.length > 0 &&
        !cleanedImages.some((i) => i.is_primary)
      ) {
        cleanedImages[0].is_primary = true;
      }

      const payload: ApiSchemas["UpsertProductRequest"] = {
        name: values.name.trim(),
        slug: values.slug.trim(),
        category_id: values.category_id,
        brand_id: values.brand_id,
        short_description: values.short_description.trim() || null,
        description: values.description.trim() || null,
        thumbnail_url: values.thumbnail_url.trim(),
        is_featured: values.is_featured,
        is_active: values.is_active,
        specifications: values.specifications
          .filter((s) => s.label.trim() && s.value.trim())
          .map((s) => ({
            label: s.label.trim(),
            value: s.value.trim(),
          })),
        images: cleanedImages,
        variants: values.variants.map((v) => ({
          id: v.id ?? null,
          sku: v.sku.trim(),
          configuration: v.configuration.trim() || null,
          color: v.color.trim() || null,
          original_price: Math.trunc(v.original_price),
          sale_price: Math.trunc(v.sale_price),
          stock_quantity: Math.trunc(v.stock_quantity),
          expected_stock_quantity:
            v.id !== null && v.id !== undefined
              ? (expectedStockRef.current[v.id] ?? null)
              : null,
          is_active: v.is_active,
        })),
      };

      if (initialProduct) {
        const { data, error } = await api.PUT("/api/v1/admin/products/{id}", {
          params: { path: { id: initialProduct.id } },
          body: payload,
        });
        if (error) throw error;
        return data.data;
      }

      const { data, error } = await api.POST("/api/v1/admin/products", {
        body: payload,
      });
      if (error) throw error;
      return data.data;
    },
    onSuccess: (saved) => {
      expectedStockRef.current = Object.fromEntries(
        saved.variants.map((v) => [v.id, v.stock_quantity])
      );
      toast.success(
        isEdit
          ? `Đã cập nhật sản phẩm "${saved.name}".`
          : `Đã tạo sản phẩm "${saved.name}".`
      );
      queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
      if (!isEdit) {
        router.push(`/admin/san-pham/${saved.id}`);
      } else {
        queryClient.invalidateQueries({
          queryKey: ["admin", "product", saved.id],
        });
        form.reset(mapInitialValues(saved));
      }
    },
    onError: (err) => {
      const parsed = extractApiError(err, "Không thể lưu sản phẩm.");
      toast.error(parsed.message);
      for (const detail of parsed.details) {
        toast.error(`${detail.field}: ${detail.reason}`);
      }
    },
  });

  const isUploading = uploadingItems.some((u) => !u.error);

  return (
    <form
      onSubmit={form.handleSubmit((values) => saveMutation.mutate(values))}
      className="space-y-6 pb-24"
    >
      {/* Card 1: Thông tin chung */}
      <Card className="border border-border bg-card ring-0">
        <CardHeader className="border-b border-border pb-4">
          <CardTitle className="text-base font-semibold text-foreground">
            1. Thông tin chung
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5 pt-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prod-name">
                Tên sản phẩm <span className="text-red-600 dark:text-red-400">*</span>
              </Label>
              <Input
                id="prod-name"
                placeholder="VD: MacBook Air M3 13 inch 2024"
                {...form.register("name", {
                  onChange: (e) => {
                    if (!isEdit && !slugTouched) {
                      form.setValue("slug", slugifyVi(e.target.value), {
                        shouldValidate: true,
                      });
                    }
                  },
                })}
              />
              {form.formState.errors.name && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {form.formState.errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-slug">
                Đường dẫn (Slug) <span className="text-red-600 dark:text-red-400">*</span>
              </Label>
              <Input
                id="prod-slug"
                className="font-mono text-sm"
                placeholder="macbook-air-m3-13-inch-2024"
                {...form.register("slug", {
                  onChange: () => setSlugTouched(true),
                })}
              />
              {form.formState.errors.slug && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {form.formState.errors.slug.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label>
                Danh mục <span className="text-red-600 dark:text-red-400">*</span>
              </Label>
              <Controller
                control={form.control}
                name="category_id"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(val) => {
                      if (val) field.onChange(val);
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue>
                        {(val: string | null) =>
                          val
                            ? (categoryNameMap[val] ?? "Chọn danh mục")
                            : "Chọn danh mục sản phẩm"
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.parent_id ? `↳ ${c.name}` : c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {form.formState.errors.category_id && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {form.formState.errors.category_id.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>
                Thương hiệu <span className="text-red-600 dark:text-red-400">*</span>
              </Label>
              <Controller
                control={form.control}
                name="brand_id"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(val) => {
                      if (val) field.onChange(val);
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue>
                        {(val: string | null) =>
                          val
                            ? (brandNameMap[val] ?? "Chọn thương hiệu")
                            : "Chọn thương hiệu"
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {brands.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {form.formState.errors.brand_id && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {form.formState.errors.brand_id.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prod-short-desc">Mô tả ngắn</Label>
            <Input
              id="prod-short-desc"
              placeholder="Tóm tắt điểm nổi bật của sản phẩm (1–2 câu)"
              {...form.register("short_description")}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prod-desc">Bài viết mô tả chi tiết</Label>
            <Textarea
              id="prod-desc"
              rows={5}
              placeholder="Mô tả chi tiết thiết kế, hiệu năng, pin, cổng kết nối..."
              {...form.register("description")}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/50 px-4 py-3">
              <div>
                <p className="text-sm font-medium text-foreground">
                  Sản phẩm nổi bật
                </p>
                <p className="text-xs text-muted-foreground">
                  Hiển thị ở khu vực Sản phẩm nổi bật trên Trang chủ.
                </p>
              </div>
              <Controller
                control={form.control}
                name="is_featured"
                render={({ field }) => (
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/50 px-4 py-3">
              <div>
                <p className="text-sm font-medium text-foreground">
                  Trạng thái kinh doanh
                </p>
                <p className="text-xs text-muted-foreground">
                  Bật để khách hàng có thể tìm và mua sản phẩm.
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
          </div>
        </CardContent>
      </Card>

      {/* Card 2: Thư viện Ảnh */}
      <Card className="border border-border bg-card ring-0">
        <CardHeader className="border-b border-border pb-4">
          <CardTitle className="text-base font-semibold text-foreground">
            2. Thư viện Ảnh
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5 pt-5">
          {/* Drag & Drop Upload Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              void handleFilesUpload(e.dataTransfer.files);
            }}
            className={cn(
              "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors",
              isDragging
                ? "border-blue-500 bg-blue-50/70 dark:bg-blue-950/40"
                : "border-border bg-muted/40 hover:border-foreground/30"
            )}
          >
            <UploadCloud
              className="mb-2 h-9 w-9 text-blue-600 dark:text-blue-400"
              strokeWidth={1.5}
            />
            <p className="text-sm font-semibold text-foreground">
              Kéo thả ảnh vào đây hoặc chọn từ máy tính
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Hỗ trợ JPEG, PNG, WebP, AVIF (tối đa 5MB / ảnh).
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              multiple
              className="hidden"
              onChange={(e) => void handleFilesUpload(e.target.files)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4 border-border bg-card"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus className="h-4 w-4" strokeWidth={1.5} />
              <span>Chọn tệp ảnh</span>
            </Button>
          </div>

          {/* Uploading Progress Items */}
          {uploadingItems.length > 0 && (
            <div className="space-y-2">
              {uploadingItems.map((item) => (
                <div
                  key={item.tempId}
                  className={cn(
                    "flex items-center justify-between rounded-lg border px-3 py-2 text-xs",
                    item.error
                      ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
                      : "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-300"
                  )}
                >
                  <div className="flex items-center gap-2">
                    {!item.error ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5" />
                    )}
                    <span className="font-medium">{item.fileName}</span>
                    <span>{item.error ? `— ${item.error}` : "— Đang tải lên..."}</span>
                  </div>
                  {item.error && (
                    <button
                      type="button"
                      onClick={() =>
                        setUploadingItems((prev) =>
                          prev.filter((u) => u.tempId !== item.tempId)
                        )
                      }
                      className="font-semibold underline"
                    >
                      Đóng
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Direct URL Adder + Thumbnail URL field */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="manual-image-url">Thêm ảnh bằng URL trực tiếp</Label>
              <div className="flex gap-2">
                <Input
                  id="manual-image-url"
                  value={manualImageUrl}
                  onChange={(e) => setManualImageUrl(e.target.value)}
                  placeholder="https://... hoặc /uploads/..."
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddManualUrl}
                  disabled={!manualImageUrl.trim()}
                >
                  <Link2 className="h-4 w-4" strokeWidth={1.5} />
                  <span>Thêm URL</span>
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-thumbnail-url">
                URL ảnh đại diện chính (`thumbnail_url`){" "}
                <span className="text-red-600 dark:text-red-400">*</span>
              </Label>
              <Input
                id="prod-thumbnail-url"
                placeholder="Tự động cập nhật khi chọn Ảnh đại diện bên dưới"
                {...form.register("thumbnail_url")}
              />
              {form.formState.errors.thumbnail_url && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {form.formState.errors.thumbnail_url.message}
                </p>
              )}
            </div>
          </div>

          {/* Uploaded / Added Gallery Grid */}
          {imagesFieldArray.fields.length > 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {imagesFieldArray.fields.map((field, idx) => {
                const currentImg = watchedImages?.[idx] ?? field;
                const isPrimary = Boolean(currentImg.is_primary);
                return (
                  <div
                    key={field.id}
                    className={cn(
                      "flex flex-col overflow-hidden rounded-xl border bg-card",
                      isPrimary
                        ? "border-blue-500 ring-2 ring-blue-500/20"
                        : "border-border"
                    )}
                  >
                    <div className="relative aspect-square bg-muted/50 p-3 dark:bg-slate-900/70">
                      <Image
                        src={currentImg.image_url}
                        alt={currentImg.alt_text || "Ảnh sản phẩm"}
                        width={400}
                        height={400}
                        className="h-full w-full object-contain"
                      />
                      {isPrimary && (
                        <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-blue-600 px-2 py-0.5 text-xs font-semibold text-white">
                          <Star className="h-3 w-3 fill-current" />
                          Ảnh đại diện
                        </span>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-xs"
                        onClick={() => handleRemoveImage(idx)}
                        className="absolute top-2 right-2 border-border bg-card text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/50"
                        aria-label="Xóa ảnh"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>

                    <div className="space-y-2 border-t border-border p-3">
                      <Button
                        type="button"
                        variant={isPrimary ? "secondary" : "outline"}
                        size="xs"
                        className="w-full"
                        onClick={() => setPrimaryImage(idx)}
                        disabled={isPrimary && watchedThumbnailUrl === currentImg.image_url}
                      >
                        <Star
                          className={cn(
                            "h-3.5 w-3.5",
                            isPrimary && "fill-blue-600 text-blue-600"
                          )}
                        />
                        <span>
                          {isPrimary ? "Đang là ảnh đại diện" : "Đặt làm ảnh đại diện"}
                        </span>
                      </Button>

                      <div className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">
                          Gắn với SKU biến thể
                        </span>
                        <Controller
                          control={form.control}
                          name={`images.${idx}.variant_sku`}
                          render={({ field: skuField }) => (
                            <Select
                              value={skuField.value || NONE_SKU}
                              onValueChange={(val) => {
                                if (!val) return;
                                skuField.onChange(val === NONE_SKU ? "" : val);
                              }}
                            >
                              <SelectTrigger size="sm" className="w-full font-mono text-xs">
                                <SelectValue>
                                  {(val: string | null) =>
                                    !val || val === NONE_SKU
                                      ? "Chung cho sản phẩm"
                                      : val
                                  }
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={NONE_SKU}>
                                  Chung cho sản phẩm
                                </SelectItem>
                                {availableSkus.map((sku) => (
                                  <SelectItem
                                    key={sku}
                                    value={sku}
                                    className="font-mono text-xs"
                                  >
                                    {sku}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Card 3: Thông số Kỹ thuật */}
      <Card className="border border-border bg-card ring-0">
        <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border pb-4">
          <div>
            <CardTitle className="text-base font-semibold text-foreground">
              3. Bảng Thông số Kỹ thuật
            </CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Các cặp thông số hiển thị dạng bảng trên trang chi tiết sản phẩm.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => specsFieldArray.append({ label: "", value: "" })}
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            <span>Thêm dòng thông số</span>
          </Button>
        </CardHeader>
        <CardContent className="space-y-3 pt-5">
          {specsFieldArray.fields.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              Chưa có thông số kỹ thuật nào. Bấm &ldquo;+ Thêm dòng thông số&rdquo; để
              thêm.
            </p>
          ) : (
            specsFieldArray.fields.map((field, idx) => {
              const rowErrors = form.formState.errors.specifications?.[idx];
              return (
                <div
                  key={field.id}
                  className="grid grid-cols-1 items-start gap-3 rounded-lg border border-border bg-muted/40 p-3 sm:grid-cols-12"
                >
                  <div className="space-y-1 sm:col-span-4">
                    <Input
                      placeholder="Tên thông số (VD: CPU)"
                      className="bg-card"
                      {...form.register(`specifications.${idx}.label`)}
                    />
                    {rowErrors?.label && (
                      <p className="text-xs text-red-600 dark:text-red-400">
                        {rowErrors.label.message}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1 sm:col-span-7">
                    <Input
                      placeholder="Giá trị (VD: Apple M3 8 nhân)"
                      className="bg-card"
                      {...form.register(`specifications.${idx}.value`)}
                    />
                    {rowErrors?.value && (
                      <p className="text-xs text-red-600 dark:text-red-400">
                        {rowErrors.value.message}
                      </p>
                    )}
                  </div>
                  <div className="flex justify-end sm:col-span-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => specsFieldArray.remove(idx)}
                      className="text-muted-foreground hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                      aria-label="Xóa thông số"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Card 4: Bảng Quản lý Biến thể SKU Matrix */}
      <Card className="border border-border bg-card ring-0">
        <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border pb-4">
          <div>
            <CardTitle className="text-base font-semibold text-foreground">
              4. Bảng Quản lý Biến thể (SKU Matrix)
            </CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Mỗi biến thể đại diện cho 1 mã SKU, cấu hình, màu sắc, giá bán và
              tồn kho riêng.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              variantsFieldArray.append({
                id: null,
                sku: "",
                configuration: "",
                color: "",
                original_price: 0,
                sale_price: 0,
                stock_quantity: 0,
                is_active: true,
              })
            }
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            <span>Thêm biến thể</span>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {form.formState.errors.variants?.root && (
            <div className="border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300">
              {form.formState.errors.variants.root.message}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[928px] border-collapse text-sm">
              <thead className="border-b border-border bg-muted/50 text-left text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-3 py-3">
                    Mã SKU <span className="text-red-600 dark:text-red-400">*</span>
                  </th>
                  <th className="px-3 py-3">Cấu hình</th>
                  <th className="px-3 py-3">Màu sắc</th>
                  <th className="px-3 py-3">
                    Giá niêm yết (₫) <span className="text-red-600 dark:text-red-400">*</span>
                  </th>
                  <th className="px-3 py-3">
                    Giá bán (₫) <span className="text-red-600 dark:text-red-400">*</span>
                  </th>
                  <th className="px-3 py-3">
                    Tồn kho <span className="text-red-600 dark:text-red-400">*</span>
                  </th>
                  <th className="px-3 py-3 text-center">Bán</th>
                  <th className="px-3 py-3 text-right">Xóa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {variantsFieldArray.fields.map((field, idx) => {
                  const rowErrors = form.formState.errors.variants?.[idx];
                  const live = variantLiveValidation[idx];

                  const skuErrorMsg =
                    rowErrors?.sku?.message ||
                    (live?.duplicateSku ? "Mã SKU bị trùng lặp." : undefined);
                  const comboErrorMsg =
                    rowErrors?.color?.message ||
                    (live?.duplicateCombo
                      ? "Trùng tổ hợp (Màu sắc, Cấu hình)."
                      : undefined);
                  const saleErrorMsg =
                    rowErrors?.sale_price?.message ||
                    (live?.invalidSale
                      ? "Giá bán không được lớn hơn giá niêm yết."
                      : undefined);
                  const origErrorMsg =
                    rowErrors?.original_price?.message ||
                    (live?.invalidOriginal ? "Giá niêm yết phải ≥ 0." : undefined);
                  const stockErrorMsg =
                    rowErrors?.stock_quantity?.message ||
                    (live?.invalidStock ? "Tồn kho không được âm." : undefined);

                  return (
                    <tr key={field.id} className="align-top">
                      <td className="p-3">
                        <Input
                          placeholder="MBA-M3-16-256-SLV"
                          aria-invalid={Boolean(skuErrorMsg)}
                          className={cn(
                            "font-mono text-xs",
                            skuErrorMsg && "border-red-500"
                          )}
                          {...form.register(`variants.${idx}.sku`, {
                            onChange: () => {
                              void form.trigger("variants");
                            },
                          })}
                        />
                        {skuErrorMsg && (
                          <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                            {skuErrorMsg}
                          </p>
                        )}
                      </td>

                      <td className="p-3">
                        <Input
                          placeholder="16GB / 256GB"
                          aria-invalid={Boolean(comboErrorMsg)}
                          className={cn(
                            "text-xs",
                            comboErrorMsg && "border-red-500"
                          )}
                          {...form.register(`variants.${idx}.configuration`, {
                            onChange: () => {
                              void form.trigger("variants");
                            },
                          })}
                        />
                      </td>

                      <td className="p-3">
                        <Input
                          placeholder="Bạc"
                          aria-invalid={Boolean(comboErrorMsg)}
                          className={cn(
                            "text-xs",
                            comboErrorMsg && "border-red-500"
                          )}
                          {...form.register(`variants.${idx}.color`, {
                            onChange: () => {
                              void form.trigger("variants");
                            },
                          })}
                        />
                        {comboErrorMsg && (
                          <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                            {comboErrorMsg}
                          </p>
                        )}
                      </td>

                      <td className="p-3">
                        <Input
                          type="number"
                          min={0}
                          step={1000}
                          aria-invalid={Boolean(origErrorMsg)}
                          className={cn(
                            "text-right text-xs tabular-nums",
                            origErrorMsg && "border-red-500"
                          )}
                          {...form.register(`variants.${idx}.original_price`, {
                            valueAsNumber: true,
                            onChange: () => {
                              void form.trigger("variants");
                            },
                          })}
                        />
                        {origErrorMsg && (
                          <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                            {origErrorMsg}
                          </p>
                        )}
                      </td>

                      <td className="p-3">
                        <Input
                          type="number"
                          min={0}
                          step={1000}
                          aria-invalid={Boolean(saleErrorMsg)}
                          className={cn(
                            "text-right text-xs font-semibold text-red-600 dark:text-red-400 tabular-nums",
                            saleErrorMsg && "border-red-500"
                          )}
                          {...form.register(`variants.${idx}.sale_price`, {
                            valueAsNumber: true,
                            onChange: () => {
                              void form.trigger("variants");
                            },
                          })}
                        />
                        {saleErrorMsg && (
                          <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                            {saleErrorMsg}
                          </p>
                        )}
                      </td>

                      <td className="p-3">
                        <Input
                          type="number"
                          min={0}
                          aria-invalid={Boolean(stockErrorMsg)}
                          className={cn(
                            "w-24 text-right text-xs tabular-nums",
                            stockErrorMsg && "border-red-500"
                          )}
                          {...form.register(`variants.${idx}.stock_quantity`, {
                            valueAsNumber: true,
                            onChange: () => {
                              void form.trigger("variants");
                            },
                          })}
                        />
                        {stockErrorMsg && (
                          <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                            {stockErrorMsg}
                          </p>
                        )}
                      </td>

                      <td className="p-3 pt-4 text-center">
                        <Controller
                          control={form.control}
                          name={`variants.${idx}.is_active`}
                          render={({ field: activeField }) => (
                            <Switch
                              checked={activeField.value}
                              onCheckedChange={activeField.onChange}
                              aria-label="Kích hoạt biến thể"
                            />
                          )}
                        />
                      </td>

                      <td className="p-3 pt-3.5 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={variantsFieldArray.fields.length <= 1}
                          onClick={() => variantsFieldArray.remove(idx)}
                          className="text-muted-foreground hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                          aria-label="Xóa biến thể"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Sticky Action Bar */}
      <div className="sticky bottom-4 z-20 flex flex-col gap-3 rounded-xl border border-border bg-card/95 px-5 py-3.5 shadow-sm backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">
          {isEdit
            ? "Các thay đổi sẽ được áp dụng ngay sau khi bấm Lưu sản phẩm."
            : "Kiểm tra kỹ thông tin SKU, giá bán và tồn kho trước khi lưu."}
        </p>
        <div className="flex items-center justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            nativeButton={false}
            render={<Link href="/admin/san-pham" />}
            disabled={saveMutation.isPending}
          >
            Hủy
          </Button>
          <Button
            type="submit"
            disabled={saveMutation.isPending || isUploading}
            className="bg-blue-600 text-white hover:bg-blue-700"
          >
            {saveMutation.isPending && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
            <span>
              {saveMutation.isPending
                ? "Đang lưu..."
                : isUploading
                  ? "Đang tải ảnh..."
                  : "Lưu sản phẩm"}
            </span>
          </Button>
        </div>
      </div>
    </form>
  );
}
