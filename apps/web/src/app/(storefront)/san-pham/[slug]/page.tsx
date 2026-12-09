import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getServerApi } from "@/lib/server-api";
import { PdpClient } from "@/components/storefront/pdp-client";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const api = await getServerApi();
  const { data } = await api.GET("/api/v1/products/{slug}", {
    params: { path: { slug } },
  });

  const product = data?.data;
  if (!product) {
    return { title: "Không tìm thấy sản phẩm" };
  }

  return {
    title: product.name,
    description:
      product.short_description ||
      `Mua ${product.name} chính hãng tại techSale.`,
    openGraph: {
      title: product.name,
      description: product.short_description || undefined,
      images: product.thumbnail_url ? [{ url: product.thumbnail_url }] : undefined,
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const api = await getServerApi();
  const { data, response } = await api.GET("/api/v1/products/{slug}", {
    params: { path: { slug } },
  });

  if (response.status === 404 || !data?.data) {
    notFound();
  }

  return <PdpClient product={data.data} />;
}
