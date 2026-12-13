import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  ShieldCheck,
  Truck,
  Wallet,
  Award,
} from "lucide-react";
import { getServerApi } from "@/lib/server-api";
import { formatVnd } from "@/lib/format";
import { SITE_CONFIG } from "@/lib/site-config";
import { Button } from "@/components/ui/button";
import { ProductCard } from "@/components/shared/product-card";
import { HeroCanvas } from "@/components/storefront/hero-canvas";
import {
  HeadphonesIcon,
  LaptopIcon,
  SmartphoneIcon,
  TabletIcon,
} from "@/components/icons";

export const dynamic = "force-dynamic";

const QUICK_CATEGORY_ICONS: Record<string, React.ReactNode> = {
  laptop: <LaptopIcon className="h-5 w-5 text-muted-foreground" />,
  "dien-thoai": <SmartphoneIcon className="h-5 w-5 text-muted-foreground" />,
  "may-tinh-bang": <TabletIcon className="h-5 w-5 text-muted-foreground" />,
  "phu-kien": <HeadphonesIcon className="h-5 w-5 text-muted-foreground" />,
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
        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-card p-6 sm:p-8 lg:col-span-2">
          <HeroCanvas />
          <div className="relative max-w-xl">
            <h1 className="text-3xl font-medium tracking-tight text-balance text-foreground md:text-4xl">
              Chuẩn hiệu năng, minh bạch từng cấu hình SKU
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-pretty text-muted-foreground md:text-base">
              Khám phá MacBook M3/M4, Laptop AI Core Ultra, iPhone 16 Pro Max và
              phụ kiện chính hãng với thông số kỹ thuật chuẩn xác và giao hàng toàn quốc.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button nativeButton={false}
                size="lg"
                className="bg-cobalt px-5 text-white dark:bg-electric dark:text-white-100 hover:bg-cobalt/90"
                render={<Link href="/danh-muc/laptop" />}
              >
                <span>Khám phá Laptop</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={1.5} />
              </Button>
              <Button nativeButton={false}
                variant="outline"
                size="lg"
                className="border-border"
                render={<Link href="/danh-muc/dien-thoai" />}
              >
                Xem Điện thoại mới
              </Button>
            </div>
          </div>

          <div className="relative mt-8 grid grid-cols-3 gap-4 border-t border-border pt-5 text-xs sm:text-sm [&>*]:min-w-0">
            <div>
              <p className="font-semibold text-foreground tabular-nums">100%</p>
              <p className="text-muted-foreground">Hàng chính hãng VN/A</p>
            </div>
            <div>
              <p className="font-semibold text-foreground tabular-nums">Miễn phí ship</p>
              <p className="text-muted-foreground">
                Đơn từ {formatVnd(SITE_CONFIG.freeShippingThreshold)}
              </p>
            </div>
            <div>
              <p className="font-semibold text-foreground tabular-nums">COD hoặc QR</p>
              <p className="text-muted-foreground">Thanh toán linh hoạt</p>
            </div>
          </div>
        </div>

        {/* 1/3 Spotlight cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
          {spotlightProducts.map((item) => (
            <Link
              key={item.id}
              href={`/san-pham/${item.slug}`}
              className="group flex items-center gap-4 rounded-xl border border-border bg-card p-4 transition-[border-color,box-shadow] duration-150 ease-out hover:border-foreground/25 hover:shadow-xs"
            >
              <div className="h-24 w-24 shrink-0 rounded-lg bg-muted/50 p-2 dark:bg-night-raised/70">
                <Image
                  src={item.thumbnail_url}
                  alt={item.name}
                  width={96}
                  height={96}
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-xs font-medium text-muted-foreground">
                  Tiêu điểm · {item.brand.name}
                </span>
                <h2 className="mt-1 line-clamp-2 text-sm font-semibold text-foreground">
                  {item.name}
                </h2>
                <p className="mt-2 text-base font-semibold text-foreground tabular-nums">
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
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Danh mục sản phẩm
          </h2>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:gap-4">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/danh-muc/${cat.slug}`}
              className="group flex items-center gap-4 rounded-xl border border-border bg-card p-4 transition-colors duration-150 ease-out hover:border-foreground/25 hover:bg-muted/60"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 transition-transform duration-200 motion-safe:group-hover:scale-105">
                {QUICK_CATEGORY_ICONS[cat.slug] ?? (
                  <LaptopIcon className="h-5 w-5 text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground group-hover:text-ink dark:group-hover:text-cobalt md:text-base" title={cat.name}>
                  {cat.name}
                </p>
                <p className="text-xs text-muted-foreground">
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
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Sản phẩm nổi bật
          </h2>
          <Link
            href="/tim-kiem?featured=true"
            className="group inline-flex items-center gap-1 text-sm font-medium text-ink hover:text-ink dark:text-white-100 dark:hover:text-cobalt"
          >
            <span>Xem tất cả</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={1.5} />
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
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Sản phẩm mới ra mắt
          </h2>
          <Link
            href="/tim-kiem"
            className="group inline-flex items-center gap-1 text-sm font-medium text-ink hover:text-ink dark:text-white-100 dark:hover:text-cobalt"
          >
            <span>Xem tất cả</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={1.5} />
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          {newest.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* 5. Trust Bar */}
      <section className="grid grid-cols-1 gap-4 rounded-2xl border border-border bg-card p-6 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-start gap-3">
          <Award className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Hàng chính hãng 100%
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Nguyên seal, đầy đủ hóa đơn VAT và bảo hành hãng
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Bảo hành minh bạch
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Hỗ trợ 1 đổi 1 trong 30 ngày nếu có lỗi phần cứng
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Truck className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Giao hàng toàn quốc
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Miễn phí vận chuyển cho đơn từ{" "}
              {formatVnd(SITE_CONFIG.freeShippingThreshold)}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Wallet className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Thanh toán linh hoạt
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Hỗ trợ nhận hàng trả tiền (COD) hoặc chuyển khoản QR
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
