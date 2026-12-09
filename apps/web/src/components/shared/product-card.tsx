import Link from "next/link";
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
      className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-all duration-200 hover:border-blue-300 hover:shadow-md focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 focus-visible:outline-none"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-slate-50 p-4">
        {discount > 0 && (
          <span className="absolute top-3 left-3 z-10 rounded-md bg-red-600 px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
            -{discount}%
          </span>
        )}
        {outOfStock && (
          <span className="absolute top-3 right-3 z-10 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
            Hết hàng
          </span>
        )}
        <img
          src={product.thumbnail_url}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
        />
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <p className="text-xs font-medium tracking-wider text-slate-500 uppercase">
            {product.brand.name}
          </p>
          <h3 className="mt-1 line-clamp-2 min-h-[2.75rem] text-sm font-semibold leading-snug text-slate-900 md:text-base">
            {product.name}
          </h3>
        </div>

        <div className="mt-3 pt-2 border-t border-slate-100">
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
