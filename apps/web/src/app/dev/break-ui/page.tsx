import { notFound } from "next/navigation";
import type { ApiSchemas } from "@/lib/api-client";
import { ProductCard } from "@/components/shared/product-card";

type Item = ApiSchemas["ProductListItemDto"];
type FixtureKey = "demo" | "worst" | "empty" | "one";

const SEGMENTS: { key: FixtureKey; label: string }[] = [
  { key: "demo", label: "Demo data" },
  { key: "worst", label: "Worst case" },
  { key: "empty", label: "Empty" },
  { key: "one", label: "One" },
];

const base = {
  category: { id: "cat-1", name: "Laptop", slug: "laptop" },
  created_at: "2026-12-12T00:00:00Z",
  is_featured: false,
  total_stock: 12,
} satisfies Partial<Item>;

const demo: Item[] = [
  {
    ...base,
    id: "demo-1",
    name: "Laptop ASUS Zenbook 14 OLED UX3405",
    slug: "asus-zenbook-14-oled-ux3405",
    thumbnail_url: "/images/products/asus-zenbook-14-oled-ux3405.svg",
    brand: { id: "brand-asus", name: "ASUS", slug: "asus" },
    min_sale_price: 21990000,
    min_original_price: 24990000,
  },
  {
    ...base,
    id: "demo-2",
    name: "Laptop Gaming ASUS ROG Strix G16 RTX 4060",
    slug: "asus-rog-strix-g16-rtx4060",
    thumbnail_url: "/images/products/asus-rog-strix-g16-rtx4060.svg",
    brand: { id: "brand-asus", name: "ASUS", slug: "asus" },
    min_sale_price: 38990000,
    min_original_price: 38990000,
  },
  {
    ...base,
    id: "demo-3",
    name: "Sạc nhanh Anker Prime 67W GaN 3 cổng",
    slug: "anker-prime-67w-gan-3-cong",
    thumbnail_url: "/images/products/anker-prime-67w-gan-3-cong.svg",
    brand: { id: "brand-anker", name: "Anker", slug: "anker" },
    min_sale_price: 1190000,
    min_original_price: 1490000,
    total_stock: 0,
  },
];

// Limits from schema: products.name VARCHAR(255), brands.name VARCHAR(100).
// Failures are spread across rows like real data, not stacked on row 1.
const worst: Item[] = [
  {
    ...base,
    id: "worst-1",
    name: "Laptop MSI Gaming GF63 Thin 11UCX Intel Core i7-11800H RTX 3050 4GB RAM 16GB SSD 512GB Màn hình 15.6 inch Full HD 144Hz IPS Chống lóa Windows 11 Home bản quyền vĩnh viễn bảo hành 24 tháng tại trung tâm ủy quyền toàn quốc",
    slug: "worst-long-name",
    thumbnail_url: "/images/products/asus-zenbook-14-oled-ux3405.svg",
    brand: { id: "brand-msi", name: "MSI", slug: "msi" },
    min_sale_price: 17990000,
    min_original_price: 18990000,
  },
  {
    ...base,
    id: "worst-2",
    name: "UltrabookXProMaxSuperSlimOLED240HzHDR1000BenachrichtigungseinstellungenEdition2026",
    slug: "worst-unbroken",
    thumbnail_url: "/images/products/asus-rog-strix-g16-rtx4060.svg",
    brand: { id: "brand-j", name: "J", slug: "j" },
    min_sale_price: 32990000,
    min_original_price: 32990000,
    total_stock: 1,
  },
  {
    ...base,
    id: "worst-3",
    name: "Điện thoại thông minh",
    slug: "worst-long-brand",
    thumbnail_url: "/images/products/anker-prime-67w-gan-3-cong.svg",
    brand: {
      id: "brand-long",
      name: "Công ty TNHH Thương mại Dịch vụ Công nghệ Thông tin Truyền thông Quốc tế Đại Dương Xanh Địa Cầu",
      slug: "cong-ty-dai-duong",
    },
    min_sale_price: 8990000,
    min_original_price: 9990000,
  },
  {
    ...base,
    id: "worst-4",
    name: "🦊 Đặng Thị Ngọc Hân Trần — Phiên bản giới hạn nhập khẩu nguyên chiếc từ Nhật Bản kèm chuột không dây",
    slug: "worst-price-badges-img",
    thumbnail_url: "/images/products/__missing-for-break-test__.svg",
    brand: { id: "brand-email", name: "bartholomew.fitzgerald@northwind-industries-holdings.example.com", slug: "long-brand" },
    min_sale_price: 9999999999,
    min_original_price: 12999999999,
    total_stock: 0,
  },
  {
    ...base,
    id: "worst-5",
    name: "",
    slug: "worst-empty-name",
    thumbnail_url: "/images/products/asus-zenbook-14-oled-ux3405.svg",
    brand: { id: "brand-a", name: "a", slug: "a" },
    min_sale_price: 0,
    min_original_price: 0,
  },
];

const fixtures: Record<FixtureKey, Item[]> = {
  demo,
  worst,
  empty: [],
  one: [demo[0]],
};

export default async function BreakUiPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const sp = await searchParams;
  const raw = typeof sp.data === "string" ? sp.data : "demo";
  const active = (SEGMENTS.some((s) => s.key === raw) ? raw : "demo") as FixtureKey;
  const items = fixtures[active];

  return (
    <main className="mx-auto min-h-screen w-full max-w-xl px-4 pt-10 pb-28">
      <p className="text-sm text-muted-foreground">
        Dev-only fixture viewer. Container width: 320px (phone viewport for a 2-column grid).
      </p>
      <div className="mt-4 w-[320px] max-w-full border border-dashed border-muted-foreground/50 p-2">
        {items.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
            Không có sản phẩm nào trong danh mục này.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {items.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </div>

      {/* Plain chrome, not part of the design under test. */}
      <nav
        aria-label="Break-ui fixture"
        className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 rounded-full bg-neutral-200 p-1 font-sans text-sm shadow"
        style={{ fontFamily: "system-ui, sans-serif" }}
      >
        {SEGMENTS.map((s) => (
          <a
            key={s.key}
            href={`/dev/break-ui?data=${s.key}`}
            aria-current={s.key === active ? "true" : undefined}
            className={
              s.key === active
                ? "rounded-full bg-white px-3 py-1.5 font-medium text-neutral-900 shadow-sm"
                : "rounded-full px-3 py-1.5 text-neutral-600"
            }
          >
            {s.label}
          </a>
        ))}
      </nav>
    </main>
  );
}