"use client";

import Image from "next/image";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Loader2, ShoppingCart, Zap } from "lucide-react";
import type { ApiSchemas } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useCart } from "@/hooks/use-cart";
import { formatVnd } from "@/lib/format";
import { SITE_CONFIG } from "@/lib/site-config";
import { Button } from "@/components/ui/button";
import { Price } from "@/components/shared/price";
import { StockBadge } from "@/components/shared/status-badge";
import { VariantPill } from "@/components/shared/variant-pill";
import { QuantityStepper } from "@/components/shared/quantity-stepper";
import { SpecTable } from "@/components/shared/spec-table";

type ProductDetail = ApiSchemas["ProductDetailDto"];

const ALLOWED_TAGS = new Set([
  "P", "BR", "STRONG", "B", "EM", "I", "U", "S", "UL", "OL", "LI",
  "H2", "H3", "H4", "H5", "H6", "TABLE", "THEAD", "TBODY", "TR", "TH",
  "TD", "BLOCKQUOTE", "SPAN", "DIV", "A", "HR", "IMG", "FIGURE", "FIGCAPTION",
]);

const ALLOWED_ATTRS = new Set([
  "href", "title", "alt", "src", "width", "height", "colspan", "rowspan",
  "target", "rel", "class",
]);

const SAFE_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

/**
 * Allow-list HTML sanitizer based on the DOM parser. Regex sanitizers can be
 * bypassed with entity-encoded schemes such as `jav&#x61;script:`, so we parse
 * the markup, drop everything outside the allow-list and re-check every URL.
 */
function initialDescriptionHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeProductHtml(html: string): string {
  if (!html) return "";
  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return html.replace(/<[^>]*>/g, "").trim();
  }

  const doc = new DOMParser().parseFromString(
    `<div id="sanitize-root">${html}</div>`,
    "text/html"
  );
  const root = doc.getElementById("sanitize-root");
  if (!root) return "";

  const disallowed: Element[] = [];
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  let node = walker.nextNode() as Element | null;

  while (node) {
    if (!ALLOWED_TAGS.has(node.tagName)) {
      disallowed.push(node);
    } else {
      for (const attr of Array.from(node.attributes)) {
        const name = attr.name.toLowerCase();
        if (!ALLOWED_ATTRS.has(name)) {
          node.removeAttribute(attr.name);
          continue;
        }
        if (name === "href" || name === "src") {
          try {
            const url = new URL(attr.value.trim(), window.location.origin);
            if (!SAFE_PROTOCOLS.has(url.protocol)) {
              node.removeAttribute(attr.name);
            }
          } catch {
            node.removeAttribute(attr.name);
          }
        }
      }
      if (node.tagName === "A") {
        node.setAttribute("rel", "noopener noreferrer nofollow");
      }
    }
    node = walker.nextNode() as Element | null;
  }

  // Keep the text content of unknown tags (e.g. <custom>) instead of dropping it.
  for (const el of disallowed) {
    el.replaceWith(...Array.from(el.childNodes));
  }

  return root.innerHTML;
}

export function PdpClient({ product }: { product: ProductDetail }) {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { addItem, isAdding } = useCart();
  const [justAdded, setJustAdded] = useState(false);
  const justAddedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  const descRef = useRef<HTMLDivElement>(null);
  const descriptionHtml =
    product.description ||
    `<p>${(product.short_description || "Đang cập nhật mô tả chi tiết.").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>`;

  useEffect(() => {
    if (descRef.current) {
      descRef.current.innerHTML = sanitizeProductHtml(descriptionHtml);
    }
  }, [descriptionHtml]);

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
    try {
      await addItem({
        variant_id: selectedVariant.id,
        quantity,
        maxStock: selectedVariant.stock_quantity,
      });
      setJustAdded(true);
      if (justAddedTimer.current) clearTimeout(justAddedTimer.current);
      justAddedTimer.current = setTimeout(() => setJustAdded(false), 1600);
    } catch {
      setJustAdded(false);
    }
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
      <nav className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <Link href="/" className="hover:text-ink dark:hover:text-cobalt">
          Trang chủ
        </Link>
        <span>/</span>
        <Link
          href={`/danh-muc/${product.category.slug}`}
          className="hover:text-ink dark:hover:text-cobalt"
        >
          {product.category.name}
        </Link>
        <span>/</span>
        <span className="font-medium text-foreground">{product.name}</span>
      </nav>

      {/* Above the fold: 50% Gallery / 50% Buy Box */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {/* Media Gallery */}
        <div className="space-y-3">
          <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-border bg-card p-6 dark:bg-night-raised/70">
            <Image
              src={activeImageUrl}
              alt={product.name}
              width={800}
              height={800}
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
                    className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border bg-card p-1.5 transition-colors duration-150 ease-out dark:bg-night-raised/70 ${
                      active
                        ? "border-2 border-ink ring-2 ring-teal/20"
                        : "border-border hover:border-foreground/30"
                    }`}
                  >
                    <Image
                      src={img.image_url}
                      alt={img.alt_text || product.name}
                      width={64}
                      height={64}
                      className="h-full w-full object-contain"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Buy Box */}
        <div className="flex flex-col rounded-2xl border border-border bg-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href={`/tim-kiem?brand=${product.brand.slug}`}
              className="rounded-full border border-border bg-muted/60 px-3 py-0.5 text-xs font-medium text-muted-foreground hover:border-teal hover:text-ink dark:hover:text-cobalt"
            >
              {product.brand.name}
            </Link>
            {selectedVariant && (
              <span className="font-mono text-xs text-muted-foreground">
                SKU: {selectedVariant.sku}
              </span>
            )}
          </div>

          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
            {product.name}
          </h1>

          {product.short_description && (
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {product.short_description}
            </p>
          )}

          {/* Price & Stock */}
          {selectedVariant && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/50 p-4">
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
              <p className="mb-2.5 text-xs font-medium text-muted-foreground">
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
              <p className="mb-2.5 text-xs font-medium text-muted-foreground">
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
          <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-border pt-5">
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-foreground/80">
                Số lượng
              </span>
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
              className="h-11 bg-ink text-sm font-semibold hover:bg-cobalt/90 dark:hover:bg-electric/90"
            >
              {isAdding ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang xử lý...</span>
                </>
              ) : justAdded ? (
                <>
                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
                  <span>Đã thêm vào giỏ</span>
                </>
              ) : outOfStock ? (
                <span>Tạm hết hàng</span>
              ) : (
                <>
                  <ShoppingCart className="h-4 w-4" strokeWidth={1.5} />
                  <span>Thêm vào giỏ hàng</span>
                </>
              )}
            </Button>

            <Button
              size="lg"
              variant="outline"
              disabled={outOfStock || isAdding}
              onClick={handleBuyNow}
              className="h-11 border-ink text-sm font-semibold text-ink hover:bg-canvas/60 dark:border-night-line dark:text-white-100 dark:hover:bg-ink/40"
            >
              <Zap className="h-4 w-4" strokeWidth={1.5} />
              <span>{outOfStock ? "Tạm hết hàng" : "Mua ngay"}</span>
            </Button>
          </div>

          <div className="mt-6 space-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
            <p className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-ink dark:text-white-80" strokeWidth={1.5} />
              <span>Cam kết hàng chính hãng 100%, nguyên seal, VAT đầy đủ.</span>
            </p>
            <p className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-ink dark:text-white-80" strokeWidth={1.5} />
              <span>
                Miễn phí giao hàng toàn quốc cho đơn từ{" "}
                {formatVnd(SITE_CONFIG.freeShippingThreshold)}.
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Below the fold: 60% Description / 40% Sticky SpecTable */}
      <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <h2 className="mb-4 text-xl font-semibold tracking-tight text-foreground">
            Đặc điểm nổi bật & Mô tả sản phẩm
          </h2>
          <div className="rounded-xl border border-border bg-card p-6">
            <div
              ref={descRef}
              className={`prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed text-foreground/85 ${
                !descExpanded ? "max-h-96 overflow-hidden" : ""
              }`}
              dangerouslySetInnerHTML={{
                __html: initialDescriptionHtml(descriptionHtml),
              }}
            />
            {product.description && product.description.length > 260 && (
              <div className="mt-4 border-t border-border pt-3 text-center">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDescExpanded((v) => !v)}
                  className="text-ink dark:text-white-100"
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
            <h2 className="mb-4 text-xl font-semibold tracking-tight text-foreground">
              Thông số kỹ thuật
            </h2>
            <SpecTable specifications={product.specifications} />
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Bar */}
      {selectedVariant && (
        <div className="fixed right-0 bottom-0 left-0 z-30 flex items-center justify-between gap-3 border-t border-border bg-card px-4 py-3 shadow-sm md:hidden">
          <div>
            <p className="text-xs text-muted-foreground">Giá bán</p>
            <p className="text-base font-semibold text-foreground tabular-nums">
              {formatVnd(selectedVariant.sale_price)}
            </p>
          </div>
          <Button
            disabled={outOfStock || isAdding}
            onClick={handleAddToCart}
            className="flex-1 bg-cobalt text-white dark:bg-electric dark:text-white-100 hover:bg-cobalt/90"
          >
            {outOfStock ? "Tạm hết hàng" : "Thêm vào giỏ hàng"}
          </Button>
        </div>
      )}
    </div>
  );
}
