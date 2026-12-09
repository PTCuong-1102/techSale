import Link from "next/link";

export function StorefrontFooter() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <div className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-xs font-bold text-white">
              tS
            </span>
            <span>
              tech<span className="text-blue-600">Sale</span>
            </span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Hệ thống bán lẻ thiết bị điện tử chính hãng — minh bạch thông số kỹ
            thuật, giá chuẩn theo từng mã SKU và giao hàng toàn quốc.
          </p>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-slate-900">
            Danh mục nổi bật
          </h4>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li>
              <Link href="/danh-muc/laptop" className="hover:text-blue-600">
                Laptop & MacBook
              </Link>
            </li>
            <li>
              <Link href="/danh-muc/dien-thoai" className="hover:text-blue-600">
                Điện thoại Smartphone
              </Link>
            </li>
            <li>
              <Link href="/danh-muc/may-tinh-bang" className="hover:text-blue-600">
                Máy tính bảng iPad & Android
              </Link>
            </li>
            <li>
              <Link href="/danh-muc/phu-kien" className="hover:text-blue-600">
                Phụ kiện công nghệ
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-slate-900">
            Hỗ trợ & Chính sách
          </h4>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li>Hotline tư vấn: 1900 6868 (08:30 – 21:30)</li>
            <li>Email: support@techsale.vn</li>
            <li>Miễn phí giao hàng cho đơn từ 2.000.000 ₫</li>
            <li>Bảo hành chính hãng 12–24 tháng</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-100 py-4 text-center text-xs text-slate-500">
        © 2026 techSale. Nền tảng thương mại điện tử thiết bị công nghệ.
      </div>
    </footer>
  );
}
