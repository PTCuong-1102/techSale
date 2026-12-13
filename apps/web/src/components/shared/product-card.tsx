import Link from "next/link";
import type { ApiSchemas } from "@/lib/api-client";
import { calcDiscountPercent } from "@/lib/format";
import { Price } from "@/components/shared/price";
import { ProductThumb } from "@/components/shared/product-thumb";
import { Reveal } from "@/components/shared/reveal";

type ProductCardItem = ApiSchemas["ProductListItemDto"];

export function ProductCard({ product }: { product: ProductCardItem }) {
  const discount = calcDiscountPercent(
    product.min_original_price,
    product.min_sale_price
  );
  const outOfStock = product.total_stock <= 0;

  return (
    <Reveal className="h-full">
    <Link
      href={`/san-pham/${product.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-[border-color,box-shadow,transform] duration-200 ease-out motion-safe:hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-xs focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-muted/50 p-4 dark:bg-night-raised/70">
        {discount > 0 && (
          <span className="absolute top-3 left-3 z-10 rounded-md bg-coral px-2 py-0.5 text-xs font-semibold text-white tabular-nums dark:text-void">
            -{discount}%
          </span>
        )}
        {outOfStock && (
          <span
            className={
              discount > 0
                ? "absolute top-11 left-3 z-10 rounded-full border border-coral/30 bg-coral/10 px-2 py-0.5 text-xs font-medium text-coral dark:border-coral/40 dark:bg-coral/30 dark:text-coral"
                : "absolute top-3 right-3 z-10 rounded-full border border-coral/30 bg-coral/10 px-2 py-0.5 text-xs font-medium text-coral dark:border-coral/40 dark:bg-coral/30 dark:text-coral"
            }
          >
            Hết hàng
          </span>
        )}
        <ProductThumb src={product.thumbnail_url} alt={product.name} />
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <p
            className="line-clamp-1 text-xs font-medium text-muted-foreground"
            title={product.brand.name}
          >
            {product.brand.name}
          </p>
          <h3 className="mt-1 line-clamp-2 min-h-11 text-sm font-semibold leading-snug break-words text-foreground [overflow-wrap:anywhere] md:text-base">
            {product.name.trim() || product.slug}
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
    </Reveal>
  );
}
