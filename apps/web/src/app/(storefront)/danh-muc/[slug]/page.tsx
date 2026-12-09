import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getServerApi } from "@/lib/server-api";
import type { ApiSchemas } from "@/lib/api-client";
import { CatalogBrowser } from "@/components/storefront/catalog-browser";

export const dynamic = "force-dynamic";

type CategoryDto = ApiSchemas["CategoryDto"];

function findCategoryPath(
  categories: CategoryDto[],
  slug: string
): CategoryDto[] | null {
  for (const cat of categories) {
    if (cat.slug === slug) return [cat];
    const childMatch = findCategoryPath(cat.children, slug);
    if (childMatch) return [cat, ...childMatch];
  }
  return null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const api = await getServerApi();
  const { data } = await api.GET("/api/v1/categories");
  const path = findCategoryPath(data?.data ?? [], slug);
  const current = path?.[path.length - 1];

  return {
    title: current ? current.name : "Danh mục sản phẩm",
    description: current
      ? `Mua ${current.name} chính hãng giá tốt tại techSale.`
      : "Danh mục thiết bị công nghệ chính hãng.",
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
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
  const [catsRes, brandsRes, productsRes] = await Promise.all([
    api.GET("/api/v1/categories"),
    api.GET("/api/v1/brands"),
    api.GET("/api/v1/products", {
      params: {
        query: {
          category: slug,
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

  const catPath = findCategoryPath(catsRes.data?.data ?? [], slug);
  if (!catPath) {
    notFound();
  }

  const currentCat = catPath[catPath.length - 1];
  const breadcrumbs = [
    { label: "Trang chủ", href: "/" },
    ...catPath.map((c, idx) => ({
      label: c.name,
      href: idx < catPath.length - 1 ? `/danh-muc/${c.slug}` : undefined,
    })),
  ];

  const initialQueryKey = JSON.stringify({
    category: slug,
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
        title={currentCat.name}
        breadcrumbs={breadcrumbs}
        categorySlug={slug}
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
