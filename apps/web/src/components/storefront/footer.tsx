import Link from "next/link";
import type { ApiSchemas } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import { SITE_CONFIG } from "@/lib/site-config";

type CategoryDto = ApiSchemas["CategoryDto"];

export function StorefrontFooter({
  categories = [],
}: {
  categories?: CategoryDto[];
}) {
  const featuredCategories = categories.slice(0, 6);
  const currentYear = new Date().getFullYear();

  return (
    <footer className="mt-16 border-t border-border bg-card">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <div className="flex items-center gap-2 text-lg font-medium text-foreground">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-xs font-medium text-white">
              tS
            </span>
            <span>
              tech<span className="text-blue-600 dark:text-blue-400">Sale</span>
            </span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Hệ thống bán lẻ thiết bị điện tử chính hãng — minh bạch thông số kỹ
            thuật, giá chuẩn theo từng mã SKU và giao hàng toàn quốc.
          </p>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-foreground">
            Danh mục nổi bật
          </h4>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            {featuredCategories.length > 0 ? (
              featuredCategories.map((cat) => (
                <li key={cat.id}>
                  <Link
                    href={`/danh-muc/${cat.slug}`}
                    className="transition-colors hover:text-blue-600 dark:hover:text-blue-400"
                  >
                    {cat.name}
                  </Link>
                </li>
              ))
            ) : (
              <li>Đang cập nhật danh mục</li>
            )}
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-foreground">
            Hỗ trợ & Chính sách
          </h4>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>
              Hotline tư vấn: {SITE_CONFIG.hotline} ({SITE_CONFIG.supportHours})
            </li>
            <li>Email: {SITE_CONFIG.supportEmail}</li>
            <li>
              Miễn phí giao hàng cho đơn từ{" "}
              {formatVnd(SITE_CONFIG.freeShippingThreshold)}
            </li>
            <li>Bảo hành chính hãng 12–24 tháng</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border py-4 text-center text-xs text-muted-foreground">
        © {currentYear} {SITE_CONFIG.name}. Nền tảng thương mại điện tử thiết bị
        công nghệ.
      </div>
    </footer>
  );
}
