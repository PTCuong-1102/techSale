import Link from "next/link";
import {
  ArrowRight,
  Headphones,
  Laptop,
  ShieldCheck,
  Smartphone,
  Tablet,
  Truck,
  Wallet,
  Award,
} from "lucide-react";
import { getServerApi } from "@/lib/server-api";
import { formatVnd } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { ProductCard } from "@/components/shared/product-card";

export const dynamic = "force-dynamic";

const QUICK_CATEGORY_ICONS: Record<string, React.ReactNode> = {
  laptop: <Laptop className="h-6 w-6 text-blue-600" strokeWidth={1.75} />,
  "dien-thoai": <Smartphone className="h-6 w-6 text-blue-600" strokeWidth={1.75} />,
  "may-tinh-bang": <Tablet className="h-6 w-6 text-blue-600" strokeWidth={1.75} />,
  "phu-kien": <Headphones className="h-6 w-6 text-blue-600" strokeWidth={1.75} />,
};

export default async function HomePage() {
  const api = await getServerApi();
  const [catsRes, featuredRes, newestRes] = await Promise.all([
    api.GET("/api/v1/categories"),
    api.GET("/api/v1/products", {
      params: { query: { featured: true, limit: 8, sort: "newest" } },
    }),
    api.GET("/api/v1/products", {
      params: { query: { limit: 8, sort: "newest" } },
    }),
  ]);

  const categories = catsRes.data?.data ?? [];
  const featured = featuredRes.data?.data ?? [];
  const newest = newestRes.data?.data ?? [];
  const spotlightProducts = featured.slice(0, 2);

  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-6 sm:px-6 md:py-8 lg:space-y-14 lg:px-8">
      {/* 1. Hero Section (2/3 Banner + 1/3 2 Spotlight Cards) */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-2">
          <div className="max-w-xl">
            <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              Bộ sưu tập Công nghệ 2026
            </span>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
              Chuẩn hiệu năng. Minh bạch từng cấu hình SKU.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 md:text-base">
              Khám phá MacBook M3/M4, Laptop AI Core Ultra, iPhone 16 Pro Max và
              phụ kiện chính hãng với thông số kỹ thuật chuẩn xác và giao hàng toàn quốc.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                size="lg"
                className="bg-blue-600 px-5 hover:bg-blue-700"
                render={<Link href="/danh-muc/laptop" />}
              >
                <span>Khám phá Laptop</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="border-slate-200"
                render={<Link href="/danh-muc/dien-thoai" />}
              >
                Xem Điện thoại mới
              </Button>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-3 gap-4 border-t border-slate-100 pt-5 text-xs sm:text-sm">
            <div>
              <p className="font-bold text-slate-900 tabular-nums">100%</p>
              <p className="text-slate-500">Hàng chính hãng VN/A</p>
            </div>
            <div>
              <p className="font-bold text-slate-900 tabular-nums">0đ Ship</p>
              <p className="text-slate-500">Đơn từ 2.000.000 ₫</p>
            </div>
            <div>
              <p className="font-bold text-slate-900 tabular-nums">COD & QR</p>
              <p className="text-slate-500">Thanh toán linh hoạt</p>
            </div>
          </div>
        </div>

        {/* 1/3 Spotlight cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
          {spotlightProducts.map((item) => (
            <Link
              key={item.id}
              href={`/san-pham/${item.slug}`}
              className="group flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 transition-all duration-200 hover:border-blue-300 hover:shadow-md"
            >
              <div className="h-24 w-24 shrink-0 rounded-lg bg-slate-50 p-2">
                <img
                  src={item.thumbnail_url}
                  alt={item.name}
                  className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-semibold tracking-wider text-blue-600 uppercase">
                  Tiêu điểm • {item.brand.name}
                </span>
                <h2 className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900">
                  {item.name}
                </h2>
                <p className="mt-2 text-base font-bold text-red-600 tabular-nums">
                  {formatVnd(item.min_sale_price)}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 2. Quick Categories */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Danh mục sản phẩm
          </h2>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:gap-4">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/danh-muc/${cat.slug}`}
              className="group flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white p-4 transition-all duration-150 hover:border-blue-300 hover:bg-blue-50/30"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-blue-50">
                {QUICK_CATEGORY_ICONS[cat.slug] ?? (
                  <Laptop className="h-6 w-6 text-blue-600" strokeWidth={1.75} />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-blue-600 md:text-base">
                  {cat.name}
                </p>
                <p className="text-xs text-slate-500">
                  {cat.children.length > 0
                    ? `${cat.children.length} nhóm sản phẩm`
                    : "Xem tất cả"}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Featured Products */}
      <section>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Sản phẩm nổi bật
          </h2>
          <Link
            href="/tim-kiem?featured=true"
            className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            <span>Xem tất cả</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          {featured.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* 4. Newest Products */}
      <section>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Sản phẩm mới ra mắt
          </h2>
          <Link
            href="/tim-kiem"
            className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            <span>Xem tất cả</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          {newest.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* 5. Trust Bar */}
      <section className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
            <Award className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Hàng chính hãng 100%
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Nguyên seal, đầy đủ hóa đơn VAT và bảo hành hãng.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
            <ShieldCheck className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Bảo hành minh bạch
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Hỗ trợ 1 đổi 1 trong 30 ngày nếu có lỗi phần cứng.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
            <Truck className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Giao hàng toàn quốc
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Miễn phí vận chuyển cho đơn từ 2.000.000 ₫.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
            <Wallet className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Thanh toán linh hoạt
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Hỗ trợ nhận hàng trả tiền (COD) hoặc chuyển khoản QR.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
