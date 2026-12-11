"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { ProductForm } from "@/components/admin/product-form";

export default function AdminEditProductPage() {
  const params = useParams<{ id: string }>();
  const productId = params?.id;

  const productQuery = useQuery({
    queryKey: ["admin", "product", productId],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/admin/products/{id}", {
        params: { path: { id: productId } },
      });
      if (error) throw error;
      return data.data;
    },
    enabled: Boolean(productId),
  });

  const product = productQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium tracking-tight text-foreground">
            {product ? `Chỉnh sửa: ${product.name}` : "Chỉnh sửa sản phẩm"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Cập nhật thông tin sản phẩm, ảnh đại diện, thông số và số lượng tồn
            kho từng SKU.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link href="/admin/san-pham" />}
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          <span>Quay lại danh sách</span>
        </Button>
      </div>

      {productQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-72 w-full rounded-xl" />
          <Skeleton className="h-56 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      ) : productQuery.isError || !product ? (
        <EmptyState
          title="Không tìm thấy sản phẩm"
          description="Sản phẩm không tồn tại hoặc bạn không có quyền truy cập."
          ctaLabel="Quay lại danh sách sản phẩm"
          ctaHref="/admin/san-pham"
        />
      ) : (
        <ProductForm key={product.id} initialProduct={product} />
      )}
    </div>
  );
}
