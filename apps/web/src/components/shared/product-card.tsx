import Link from "next/link";
import Image from "next/image";
import type { ApiSchemas } from "@/lib/api-client";
import { calcDiscountPercent } from "@/lib/format";
import { Price } from "@/components/shared/price";

type ProductCardItem = ApiSchemas["ProductListItemDto"];

export function ProductCard({ product }: { product: ProductCardItem }) {
  const discount = calcDiscountPercent(
    product.min_original_price,
    product.min_sale_price
  );
  const outOfStock = product.total_stock <= 0;

  return (
    <Link
      href={`/san-pham/${product.slug}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-[border-color,box-shadow] duration-150 ease-out hover:border-foreground/25 hover:shadow-xs focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-muted/50 p-4 dark:bg-slate-900/70">
        {discount > 0 && (
          <span className="absolute top-3 left-3 z-10 rounded-md bg-red-600 px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
            -{discount}%
          </span>
        )}
        {outOfStock && (
          <span className="absolute top-3 right-3 z-10 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300">
            Hết hàng
          </span>
        )}
        <Image
          src={product.thumbnail_url}
          alt={product.name}
          width={400}
          height={400}
          className="h-full w-full object-contain"
        />
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            {product.brand.name}
          </p>
          <h3 className="mt-1 line-clamp-2 min-h-11 text-sm font-semibold leading-snug text-foreground md:text-base">
            {product.name}
          </h3>
        </div>

        <div className="mt-3 border-t border-border pt-2">
          <Price
            salePrice={product.min_sale_price}
            originalPrice={product.min_original_price}
            size="md"
          />
        </div>
      </div>
    </Link>
  );
}
