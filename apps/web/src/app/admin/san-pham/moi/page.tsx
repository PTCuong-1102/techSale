"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductForm } from "@/components/admin/product-form";

export default function AdminNewProductPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium tracking-tight text-foreground">
            Thêm sản phẩm mới
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Điền thông tin sản phẩm, thư viện ảnh, thông số kỹ thuật và ma trận
            biến thể SKU.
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

      <ProductForm />
    </div>
  );
}
