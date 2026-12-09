"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Loader2, ShoppingCart, Zap } from "lucide-react";
import type { ApiSchemas } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useCart } from "@/hooks/use-cart";
import { formatVnd } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Price } from "@/components/shared/price";
import { StockBadge } from "@/components/shared/status-badge";
import { VariantPill } from "@/components/shared/variant-pill";
import { QuantityStepper } from "@/components/shared/quantity-stepper";
import { SpecTable } from "@/components/shared/spec-table";

type ProductDetail = ApiSchemas["ProductDetailDto"];

function sanitizeProductHtml(html: string): string {
  return html
    .replace(/<(script|iframe|object|embed|style|svg|math|form)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|iframe|object|embed|style|svg|math|form|link|meta)[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)[^"']*\2/gi, ' $1="#"');
}

export function PdpClient({ product }: { product: ProductDetail }) {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { addItem, isAdding } = useCart();

  // Default to first in-stock variant, else first variant
  const defaultVariant = useMemo(
    () =>
      product.variants.find((v) => v.stock_quantity > 0) ?? product.variants[0],
    [product.variants]
  );

  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    defaultVariant?.id ?? ""
  );
  const [quantity, setQuantity] = useState(1);
  const [activeImageUrl, setActiveImageUrl] = useState<string>(
    () => {
      const varImg = product.images.find(
        (img) => img.variant_id === defaultVariant?.id
      );
      return varImg?.image_url ?? product.images[0]?.image_url ?? product.thumbnail_url;
    }
  );
  const [descExpanded, setDescExpanded] = useState(false);

  const selectedVariant = useMemo(
    () =>
      product.variants.find((v) => v.id === selectedVariantId) ?? defaultVariant,
    [product.variants, selectedVariantId, defaultVariant]
  );

  const configurations = useMemo(() => {
    const set = new Set<string>();
    for (const v of product.variants) {
      if (v.configuration) set.add(v.configuration);
    }
    return Array.from(set);
  }, [product.variants]);

  const colors = useMemo(() => {
    const set = new Set<string>();
    for (const v of product.variants) {
      if (v.color) set.add(v.color);
    }
    return Array.from(set);
  }, [product.variants]);

  const gallery = useMemo(() => {
    if (product.images.length > 0) return product.images;
    return [
      {
        id: "thumb",
        variant_id: null,
        image_url: product.thumbnail_url,
        alt_text: product.name,
        display_order: 0,
        is_primary: true,
      },
    ];
  }, [product.images, product.thumbnail_url, product.name]);

  const selectVariant = (next: ApiSchemas["ProductVariantDto"]) => {
    setSelectedVariantId(next.id);
    setQuantity(1);
    const matchingImage = product.images.find((img) => img.variant_id === next.id);
    if (matchingImage) {
      setActiveImageUrl(matchingImage.image_url);
    }
  };

  const handleSelectConfig = (cfg: string) => {
    const exactMatch = product.variants.find(
      (v) =>
        v.configuration === cfg &&
        v.color === (selectedVariant?.color ?? null)
    );
    if (exactMatch) {
      selectVariant(exactMatch);
      return;
    }
    const fallback =
      product.variants.find((v) => v.configuration === cfg && v.stock_quantity > 0) ??
      product.variants.find((v) => v.configuration === cfg);
    if (fallback) selectVariant(fallback);
  };

  const handleSelectColor = (clr: string) => {
    const exactMatch = product.variants.find(
      (v) =>
        v.color === clr &&
        v.configuration === (selectedVariant?.configuration ?? null)
    );
    if (exactMatch) {
      selectVariant(exactMatch);
      return;
    }
    const fallback =
      product.variants.find((v) => v.color === clr && v.stock_quantity > 0) ??
      product.variants.find((v) => v.color === clr);
    if (fallback) selectVariant(fallback);
  };

  const handleAddToCart = async () => {
    if (!selectedVariant || selectedVariant.stock_quantity <= 0) return;
    await addItem({
      variant_id: selectedVariant.id,
      quantity,
      maxStock: selectedVariant.stock_quantity,
    });
  };

  const handleBuyNow = async () => {
    if (!selectedVariant || selectedVariant.stock_quantity <= 0) return;
    await addItem({
      variant_id: selectedVariant.id,
      quantity,
      maxStock: selectedVariant.stock_quantity,
    });
    router.push(isAuthenticated ? "/thanh-toan" : "/gio-hang");
  };

  const outOfStock = !selectedVariant || selectedVariant.stock_quantity <= 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 pb-24 sm:px-6 md:pb-10 lg:px-8">
      {/* Breadcrumb */}
      <nav className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
        <Link href="/" className="hover:text-blue-600">
          Trang chủ
        </Link>
        <span>/</span>
        <Link
          href={`/danh-muc/${product.category.slug}`}
          className="hover:text-blue-600"
        >
          {product.category.name}
        </Link>
        <span>/</span>
        <span className="font-medium text-slate-800">{product.name}</span>
      </nav>

      {/* Above the fold: 50% Gallery / 50% Buy Box */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {/* Media Gallery */}
        <div className="space-y-3">
          <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white p-6">
            <img
              src={activeImageUrl}
              alt={product.name}
              className="h-full w-full object-contain"
            />
          </div>
          {gallery.length > 1 && (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {gallery.map((img) => {
                const active = img.image_url === activeImageUrl;
                return (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveImageUrl(img.image_url)}
                    className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border bg-white p-1.5 transition-all ${
                      active
                        ? "border-2 border-blue-600 ring-2 ring-blue-100"
                        : "border-slate-200 hover:border-slate-400"
                    }`}
                  >
                    <img
                      src={img.image_url}
                      alt={img.alt_text || product.name}
                      className="h-full w-full object-contain"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Buy Box */}
        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href={`/tim-kiem?brand=${product.brand.slug}`}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-0.5 text-xs font-semibold tracking-wider text-slate-700 uppercase hover:border-blue-300 hover:text-blue-600"
            >
              {product.brand.name}
            </Link>
            {selectedVariant && (
              <span className="font-mono text-xs text-slate-500">
                SKU: {selectedVariant.sku}
              </span>
            )}
          </div>

          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
            {product.name}
          </h1>

          {product.short_description && (
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {product.short_description}
            </p>
          )}

          {/* Price & Stock */}
          {selectedVariant && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4">
              <Price
                salePrice={selectedVariant.sale_price}
                originalPrice={selectedVariant.original_price}
                size="lg"
              />
              <StockBadge stock={selectedVariant.stock_quantity} />
            </div>
          )}

          {/* Variant Selector: Configuration */}
          {configurations.length > 0 && (
            <div className="mt-6">
              <p className="mb-2.5 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                Cấu hình
              </p>
              <div className="flex flex-wrap gap-2">
                {configurations.map((cfg) => {
                  const matchingVariants = product.variants.filter(
                    (v) => v.configuration === cfg
                  );
                  const hasAnyStock = matchingVariants.some(
                    (v) => v.stock_quantity > 0
                  );
                  return (
                    <VariantPill
                      key={cfg}
                      label={cfg}
                      selected={selectedVariant?.configuration === cfg}
                      outOfStock={!hasAnyStock}
                      onClick={() => handleSelectConfig(cfg)}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Variant Selector: Color */}
          {colors.length > 0 && (
            <div className="mt-5">
              <p className="mb-2.5 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                Màu sắc
              </p>
              <div className="flex flex-wrap gap-2">
                {colors.map((clr) => {
                  const comboVariant =
                    configurations.length > 0
                      ? product.variants.find(
                          (v) =>
                            v.color === clr &&
                            v.configuration === selectedVariant?.configuration
                        )
                      : product.variants.find((v) => v.color === clr);

                  const existsForConfig = Boolean(comboVariant);
                  const hasStock = comboVariant
                    ? comboVariant.stock_quantity > 0
                    : product.variants.some(
                        (v) => v.color === clr && v.stock_quantity > 0
                      );

                  return (
                    <VariantPill
                      key={clr}
                      label={clr}
                      selected={selectedVariant?.color === clr}
                      disabled={configurations.length > 0 && !existsForConfig}
                      outOfStock={existsForConfig && !hasStock}
                      onClick={() => handleSelectColor(clr)}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity & Actions */}
          <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-5">
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-slate-700">Số lượng</span>
              <QuantityStepper
                value={quantity}
                max={Math.max(1, selectedVariant?.stock_quantity ?? 1)}
                disabled={outOfStock}
                onChange={setQuantity}
              />
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Button
              size="lg"
              disabled={outOfStock || isAdding}
              onClick={handleAddToCart}
              className="h-11 bg-blue-600 text-sm font-semibold hover:bg-blue-700"
            >
              {isAdding ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang xử lý...</span>
                </>
              ) : outOfStock ? (
                <span>Tạm hết hàng</span>
              ) : (
                <>
                  <ShoppingCart className="h-4 w-4" strokeWidth={1.75} />
                  <span>Thêm vào giỏ hàng</span>
                </>
              )}
            </Button>

            <Button
              size="lg"
              variant="outline"
              disabled={outOfStock || isAdding}
              onClick={handleBuyNow}
              className="h-11 border-blue-600 text-sm font-semibold text-blue-600 hover:bg-blue-50"
            >
              <Zap className="h-4 w-4" strokeWidth={1.75} />
              <span>{outOfStock ? "Tạm hết hàng" : "Mua ngay"}</span>
            </Button>
          </div>

          <div className="mt-6 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
            <p className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />
              <span>Cam kết hàng chính hãng 100%, nguyên seal, VAT đầy đủ.</span>
            </p>
            <p className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />
              <span>Miễn phí giao hàng toàn quốc cho đơn từ 2.000.000 ₫.</span>
            </p>
          </div>
        </div>
      </div>

      {/* Below the fold: 60% Description / 40% Sticky SpecTable */}
      <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <h2 className="mb-4 text-xl font-semibold tracking-tight text-slate-900">
            Đặc điểm nổi bật & Mô tả sản phẩm
          </h2>
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div
              className={`prose prose-slate max-w-none text-sm leading-relaxed text-slate-700 ${
                !descExpanded ? "max-h-[420px] overflow-hidden" : ""
              }`}
              dangerouslySetInnerHTML={{
                __html: sanitizeProductHtml(
                  product.description ||
                    `<p>${(product.short_description || "Đang cập nhật mô tả chi tiết.").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>`
                ),
              }}
            />
            {product.description && product.description.length > 260 && (
              <div className="mt-4 border-t border-slate-100 pt-3 text-center">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDescExpanded((v) => !v)}
                  className="text-blue-600"
                >
                  {descExpanded ? (
                    <>
                      <span>Thu gọn nội dung</span>
                      <ChevronUp className="h-4 w-4" />
                    </>
                  ) : (
                    <>
                      <span>Xem thêm nội dung</span>
                      <ChevronDown className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="lg:sticky lg:top-20">
            <h2 className="mb-4 text-xl font-semibold tracking-tight text-slate-900">
              Thông số kỹ thuật
            </h2>
            <SpecTable specifications={product.specifications} />
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Bar */}
      {selectedVariant && (
        <div className="fixed right-0 bottom-0 left-0 z-30 flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 shadow-lg md:hidden">
          <div>
            <p className="text-xs text-slate-500">Giá bán</p>
            <p className="text-base font-bold text-red-600 tabular-nums">
              {formatVnd(selectedVariant.sale_price)}
            </p>
          </div>
          <Button
            disabled={outOfStock || isAdding}
            onClick={handleAddToCart}
            className="flex-1 bg-blue-600 hover:bg-blue-700"
          >
            {outOfStock ? "Tạm hết hàng" : "Thêm vào giỏ hàng"}
          </Button>
        </div>
      )}
    </div>
  );
}
