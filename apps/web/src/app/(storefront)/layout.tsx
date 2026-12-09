import { getServerApi } from "@/lib/server-api";
import { StorefrontHeader } from "@/components/storefront/header";
import { StorefrontFooter } from "@/components/storefront/footer";

export const dynamic = "force-dynamic";

export default async function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const api = await getServerApi();
  const { data } = await api.GET("/api/v1/categories");
  const categories = data?.data ?? [];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <StorefrontHeader categories={categories} />
      <main className="flex-1">{children}</main>
      <StorefrontFooter />
    </div>
  );
}
