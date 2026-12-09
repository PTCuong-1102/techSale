import type { Metadata } from "next";
import { Suspense } from "react";
import { getServerApi } from "@/lib/server-api";
import { CatalogBrowser } from "@/components/storefront/catalog-browser";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  return {
    title: q ? `Tìm kiếm: ${q}` : "Tất cả sản phẩm",
  };
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const brand = typeof sp.brand === "string" ? sp.brand : "";
  const min_price =
    typeof sp.min_price === "string" && sp.min_price ? Number(sp.min_price) : null;
  const max_price =
    typeof sp.max_price === "string" && sp.max_price ? Number(sp.max_price) : null;
  const in_stock = sp.in_stock === "true";
  const featured = sp.featured === "true";
  const sort = typeof sp.sort === "string" ? sp.sort : "newest";
  const page = typeof sp.page === "string" && sp.page ? Number(sp.page) : 1;

  const api = await getServerApi();
  const [brandsRes, productsRes] = await Promise.all([
    api.GET("/api/v1/brands"),
    api.GET("/api/v1/products", {
      params: {
        query: {
          q: q || undefined,
          brand: brand || undefined,
          min_price: min_price ?? undefined,
          max_price: max_price ?? undefined,
          in_stock: in_stock ? true : undefined,
          featured: featured ? true : undefined,
          sort,
          page,
          limit: 12,
        },
      },
    }),
  ]);

  const title = q
    ? `Kết quả tìm kiếm cho "${q}"`
    : featured
    ? "Sản phẩm nổi bật"
    : "Tất cả sản phẩm";

  const initialQueryKey = JSON.stringify({
    category: "",
    q,
    brand,
    min_price,
    max_price,
    in_stock,
    featured,
    sort,
    page,
  });

  return (
    <Suspense>
      <CatalogBrowser
        title={title}
        breadcrumbs={[{ label: "Trang chủ", href: "/" }, { label: title }]}
        brands={brandsRes.data?.data ?? []}
        initialProducts={productsRes.data?.data ?? []}
        initialPagination={
          productsRes.data?.pagination ?? {
            page: 1,
            limit: 12,
            total: 0,
            total_pages: 0,
          }
        }
        initialQueryKey={initialQueryKey}
      />
    </Suspense>
  );
}
