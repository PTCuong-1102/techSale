# DESIGN.md — HỆ THỐNG THIẾT KẾ & PHONG CÁCH GIAO DIỆN

## Dự án: techSale — Electronics E-Commerce Platform

Tài liệu này định nghĩa bản sắc thị giác, bảng màu, kiểu chữ, quy chuẩn bố cục và nguyên tắc thiết kế component cho toàn bộ nền tảng **techSale** (cả Storefront và Admin Dashboard), được tối ưu để triển khai trực tiếp với **Tailwind CSS** và **`shadcn/ui`**.

---

## 1. Triết lý & Phong cách Thiết kế (Design Philosophy)

**techSale** theo đuổi phong cách **"Precision Tech Minimalism"** (Tối giản Công nghệ Sắc nét) — lấy cảm hứng từ sự tinh gọn, chuẩn xác của phần cứng hiện đại, kết hợp với tính thực dụng dữ liệu cao của các trang thương mại điện tử công nghệ.

### 3 Nguyên tắc Cốt lõi
1. **Sản phẩm là Trung tâm (Product-First Canvas):** Sử dụng nền sáng tinh khiết (`#FFFFFF` và `#F8FAFC`) để hình ảnh thiết bị điện tử (vốn có nhiều chi tiết kim loại, màn hình, màu sắc) nổi bật tuyệt đối mà không bị nhiễu thị giác.
2. **Thông số & Giá cả Minh bạch (Spec & Price Clarity):** Người mua đồ công nghệ so sánh rất kỹ về giá, mã SKU và thông số kỹ thuật. Mọi con số phải sử dụng chữ số thẳng hàng (`tabular-nums`), phân cấp đậm nhạt rõ ràng, dễ quét mắt trong 2 giây.
3. **Đường nét Sắc gọn thay vì Đổ bóng nặng (Crisp Borders over Heavy Shadows):** Ưu tiên đường viền mảnh `1px` sắc nét (`border-slate-200`) kết hợp khoảng trắng hợp lý để tách khối, giúp giao diện trông hiện đại, nhẹ mắt và chuẩn xác như một ứng dụng kỹ thuật.

*Chế độ màu cho MVP:* **Light Mode làm chủ đạo (Light-first)** nhằm tối đa hóa độ tin cậy khi mua sắm, thanh toán và độ dễ đọc của bảng thông số kỹ thuật dài.

---

## 2. Hệ thống Màu sắc (Color System)

### 2.1. Bảng Màu Nền & Trung tính (Surfaces & Neutrals — Slate Scale)
| Vai trò | Tên Token | Mã Hex | Tailwind Class | Ứng dụng |
| :--- | :--- | :--- | :--- | :--- |
| **Background chính** | `--background` | `#FFFFFF` | `bg-white` | Nền trang chi tiết sản phẩm, nền Card, nền Modal |
| **Background phụ** | `--muted` / Surface | `#F8FAFC` | `bg-slate-50` | Nền tổng thể Storefront & Admin, nền bảng Zebra striping |
| **Surface nhấn nhẹ** | `--secondary` | `#F1F5F9` | `bg-slate-100` | Nền ô ảnh sản phẩm, nền nút phụ, hover row |
| **Đường viền chuẩn** | `--border` | `#E2E8F0` | `border-slate-200` | Viền Card, Input, Bảng thông số, Divider |
| **Chữ chính (Heading/Body)** | `--foreground` | `#0F172A` | `text-slate-900` | Tiêu đề, tên sản phẩm, văn bản chính |
| **Chữ phụ (Meta/Label)** | `--muted-foreground` | `#475569` | `text-slate-600` | Nhãn thông số kỹ thuật, mô tả ngắn, breadcrumb |
| **Chữ mờ / Disabled** | — | `#94A3B8` | `text-slate-400` | Placeholder, giá gốc gạch ngang, biến thể hết hàng |

### 2.2. Màu Thương hiệu & Nhấn Giá (Brand & Commercial Accents)
| Vai trò | Mã Hex | Tailwind Class | Ứng dụng |
| :--- | :--- | :--- | :--- |
| **Primary (Tech Cobalt)** | `#2563EB` | `bg-blue-600` / `text-blue-600` | Nút CTA chính (*Thêm vào giỏ, Đặt hàng*), trạng thái chọn biến thể, link active |
| **Primary Hover** | `#1D4ED8` | `hover:bg-blue-700` | Trạng thái di chuột lên nút Primary |
| **Primary Soft Tint** | `#EFF6FF` | `bg-blue-50` | Nền nhẹ cho biến thể đang được chọn, mục menu active |
| **Price / Deal Accent** | `#DC2626` | `text-red-600` / `bg-red-600` | **Dành riêng cho Giá bán khuyến mãi** và Badge `-%` (tạo điểm neo thị giác quen thuộc khi mua hàng công nghệ) |

### 2.3. Bảng Màu Ngữ nghĩa & Ánh xạ Trạng thái (Semantic & Status Badges)
Tất cả Badge trạng thái sử dụng phong cách **Soft Pill** (nền nhạt + chữ đậm + viền mảnh cùng tông) để dễ đọc mà không chói mắt:

| Trạng thái (`order_status` / `payment_status` / Kho) | Tông màu | Tailwind Classes chuẩn |
| :--- | :--- | :--- |
| `PENDING` (Chờ xác nhận) / `UNPAID` / Tồn kho thấp ($\le 5$) | **Amber (Cảnh báo)** | `bg-amber-50 text-amber-700 border border-amber-200` |
| `CONFIRMED` (Đã xác nhận) / `SHIPPING` (Đang giao) | **Blue / Sky (Đang xử lý)** | `bg-sky-50 text-sky-700 border border-sky-200` |
| `DELIVERED` (Hoàn thành) / `PAID` (Đã thanh toán) / Còn hàng | **Emerald (Thành công)** | `bg-emerald-50 text-emerald-700 border border-emerald-200` |
| `CANCELLED` (Đã hủy) / `FAILED` / Hết hàng (`stock = 0`) | **Rose (Lỗi / Hủy)** | `bg-rose-50 text-rose-700 border border-rose-200` |
| `RETURNED` (Hoàn hàng) / `REFUNDED` / Sản phẩm ẩn | **Slate (Trung tính)** | `bg-slate-100 text-slate-700 border border-slate-200` |

---

## 3. Hệ thống Kiểu chữ (Typography)

### 3.1. Bộ Font chữ (Tải qua `next/font/google`)
* **Font chính (UI, Tiêu đề, Nội dung):** **`Be Vietnam Pro`** hoặc **`Inter`** (tích hợp sẵn `subset: ['vietnamese']` để hiển thị dấu tiếng Việt sắc nét, không bị lệch chiều cao dòng).
* **Font kỹ thuật (SKU, Mã đơn hàng, JSON Webhook):** **`JetBrains Mono`** — tạo cảm giác chuẩn xác về mặt kỹ thuật khi hiển thị mã sản phẩm (`MBA-M3-16-256-SLV`) và mã đơn (`TS-20261209-8492`).

### 3.2. Quy tắc Bắt buộc cho Con số (`tabular-nums`)
Mọi thành phần hiển thị **Giá tiền VNĐ**, **Số lượng tồn kho**, **Số đếm KPI** và **Tổng thanh toán** bắt buộc gắn class `tabular-nums` (`font-variant-numeric: tabular-nums`) để các chữ số có chiều rộng bằng nhau, thẳng hàng dọc trong bảng và không bị giật giao diện khi người dùng chuyển đổi biến thể trên PDP.

### 3.3. Thang đo Kiểu chữ (Type Scale)
| Cấp độ | Kích thước / Line-height | Độ đậm | Tailwind Classes | Ứng dụng |
| :--- | :--- | :--- | :--- | :--- |
| **Display / Hero** | `36px / 44px` | `700` | `text-3xl md:text-4xl font-bold tracking-tight` | Tiêu đề Banner chính Trang chủ |
| **Page Title (`H1`)** | `24px–30px / 32px` | `700` | `text-2xl md:text-3xl font-bold tracking-tight` | Tên sản phẩm trên PDP, Tiêu đề trang Danh mục |
| **Section Title (`H2`)** | `20px / 28px` | `600` | `text-xl font-semibold tracking-tight` | Tiêu đề khu vực (*Sản phẩm nổi bật, Thông số kỹ thuật*) |
| **Card Title (`H3`)** | `15px–16px / 22px` | `600` | `text-sm md:text-base font-semibold leading-snug` | Tên sản phẩm trên Product Card, Tiêu đề Card Admin |
| **Body chuẩn** | `14px / 22px` | `400` | `text-sm leading-relaxed` | Mô tả sản phẩm, nội dung bảng, label form |
| **Caption / Meta** | `12px / 16px` | `500` | `text-xs font-medium text-slate-500` | Mã SKU, tên hãng nhỏ, nhãn trạng thái, thời gian |
| **Price PDP (Lớn)** | `28px / 36px` | `700` | `text-2xl md:text-3xl font-bold text-red-600 tabular-nums` | Giá bán chính trên Trang Chi tiết Sản phẩm |
| **Price Card** | `16px–18px / 24px` | `700` | `text-base md:text-lg font-bold text-red-600 tabular-nums` | Giá bán trên Product Card |

---

## 4. Không gian, Lưới & Hình khối (Layout, Spacing & Geometry)

* **Chiều rộng tối đa (Container):**
  * Storefront: `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8` (`1280px`).
  * Admin Dashboard: Full-width fluid layout (`max-w-[1600px]`), khoảng đệm nội dung `p-6`.
* **Hệ thống khoảng cách (8px Base Grid):**
  * Khoảng cách giữa các Section lớn trên Storefront: `48px–64px` (`space-y-12` / `space-y-16`).
  * Khoảng cách giữa các Card trong Grid: `16px` trên Desktop (`gap-4` hoặc `gap-5`), `12px` trên Mobile (`gap-3`).
  * Padding bên trong Card: `16px` (`p-4`) cho Product Card, `24px` (`p-6`) cho Form Card & Checkout Card.
* **Độ bo góc (Border Radius):**
  * Nút bấm, ô Input, Select: `8px` (`rounded-lg`).
  * Product Card, Admin Card, Dialog/Modal: `12px` (`rounded-xl`).
  * Banner lớn: `16px` (`rounded-2xl`).
  * Badge trạng thái, Chip bộ lọc: `9999px` (`rounded-full`).
* **Đổ bóng (Elevation):**
  * Mặc định Card: Không shadow hoặc `shadow-xs` kết hợp `border border-slate-200`.
  * Product Card khi Hover: `hover:border-blue-300 hover:shadow-md transition-all duration-200`.
  * Dropdown / Popover / Modal: `shadow-lg border border-slate-200`.

---

## 5. Quy chuẩn các Component Đặc thù cho techSale

### 5.1. Product Card (Thẻ Sản phẩm)
Cấu trúc thống nhất trên toàn bộ Trang chủ, Danh mục và Tìm kiếm để giữ các hàng luôn bằng phẳng tuyệt đối:
* **Khung ảnh:** Tỷ lệ cố định `aspect-square` (`1:1`), nền trắng hoặc `bg-slate-50`, padding `p-4`, ảnh dùng `object-contain` (không cắt xén góc của Laptop/Điện thoại). Hiệu ứng hover phóng nhẹ ảnh `group-hover:scale-105 transition-transform duration-300`.
* **Góc trên ảnh:** Badge `-%` nền đỏ (`bg-red-600 text-white text-xs font-semibold px-2 py-0.5 rounded-md`) ở góc trên trái nếu `sale_price < original_price`.
* **Tên Thương hiệu:** `text-xs text-slate-500 uppercase tracking-wider`.
* **Tên Sản phẩm:** Giới hạn tối đa 2 dòng (`line-clamp-2 min-h-[2.75rem]`) để giá bán của mọi thẻ trên cùng một hàng luôn thẳng hàng ngang.
* **Khối Giá:** `sale_price` màu đỏ đậm (`tabular-nums`) nằm cạnh `original_price` màu xám gạch ngang (`line-through text-xs text-slate-400`).

### 5.2. Variant Selector Pills (Bộ chọn Cấu hình & Màu sắc)
* **Mặc định (Unselected):** `border border-slate-200 bg-white text-slate-700 hover:border-slate-400 rounded-lg px-3.5 py-2 text-sm font-medium`.
* **Đang chọn (Selected):** `border-2 border-blue-600 bg-blue-50/60 text-blue-700 font-semibold` (có thể gắn icon check nhỏ ở góc hoặc viền đậm rõ ràng).
* **Hết hàng / Không khả dụng (Disabled):** `border border-dashed border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed line-through opacity-70`.

### 5.3. Bảng Thông số Kỹ thuật (Specifications Table)
* Bo góc `rounded-xl border border-slate-200 overflow-hidden`.
* Các dòng xen kẽ màu nền nhẹ (`odd:bg-slate-50/70 even:bg-white`).
* Cột nhãn (`label`): Rộng `38%`, chữ `text-slate-600 font-medium`.
* Cột giá trị (`value`): Rộng `62%`, chữ `text-slate-900`.

### 5.4. Iconography (Biểu tượng)
* Sử dụng đồng bộ bộ **`Lucide React`** (`strokeWidth={1.75}` cho cảm giác thanh mảnh, hiện đại).
* Kích thước chuẩn: `16px` (`w-4 h-4`) bên trong nút/input/badge; `20px` (`w-5 h-5`) trên thanh điều hướng Header/Sidebar.

---

## 6. Chuyển động, Trạng thái & Khả năng Tiếp cận (Motion, States & A11y)

1. **Chuyển động tiết chế (Functional Motion):**
   * Thời lượng chuyển đổi hover/focus: `150ms–200ms ease-out`.
   * Không sử dụng hiệu ứng bay nhảy rườm rà làm chậm thao tác mua sắm; chỉ dùng hiệu ứng mượt cho Drawer (Cart/Filter Sheet), Dialog và Skeleton shimmer.
2. **Trạng thái Tải dữ liệu (Loading States):**
   * Trang danh sách & PDP: Dùng **Skeleton UI** khớp đúng hình dáng Card/Bảng để tránh nhảy layout (CLS $\approx 0$).
   * Nút hành động quan trọng (*Đăng nhập, Đặt hàng, Lưu sản phẩm, Hủy đơn*): Khi đang gửi API bắt buộc đổi sang trạng thái `disabled` + icon `Loader2` xoay (`animate-spin`) + nhãn động (*"Đang xử lý..."*).
3. **Trạng thái Trống & Lỗi (Empty & Error States):**
   * Giỏ hàng trống, không tìm thấy sản phẩm, chưa có đơn hàng: Luôn có 1 icon minh họa tối giản (`w-12 h-12 text-slate-300`), 1 câu giải thích ngắn và 1 nút CTA dẫn đường (VD: *"Khám phá sản phẩm ngay"*).
4. **Độ tương phản & Bàn phím (Accessibility):**
   * Mọi nút, input và pill chọn biến thể phải hỗ trợ điều hướng bằng phím `Tab` và hiển thị vòng Focus rõ ràng (`focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2`).

---

## 7. Design Tokens Khởi tạo (`globals.css` cho Tailwind + shadcn/ui)

Đoạn CSS Variables dưới đây ánh xạ trực tiếp hệ thống thiết kế của **techSale** vào chuẩn theme của `shadcn/ui`, sẵn sàng dán vào `apps/web/src/app/globals.css`:

```css
:root {
  --background: 0 0% 100%;          /* #FFFFFF */
  --foreground: 222.2 47.4% 11.2%;  /* #0F172A (slate-900) */

  --card: 0 0% 100%;                /* #FFFFFF */
  --card-foreground: 222.2 47.4% 11.2%;

  --popover: 0 0% 100%;
  --popover-foreground: 222.2 47.4% 11.2%;

  --primary: 221.2 83.2% 53.3%;     /* #2563EB (blue-600 - Tech Cobalt) */
  --primary-foreground: 210 40% 98%;

  --secondary: 210 40% 96.1%;       /* #F1F5F9 (slate-100) */
  --secondary-foreground: 222.2 47.4% 11.2%;

  --muted: 210 40% 98%;             /* #F8FAFC (slate-50) */
  --muted-foreground: 215.4 16.3% 46.9%; /* #64748B / #475569 */

  --accent: 214.3 94.6% 97.1%;      /* #EFF6FF (blue-50) */
  --accent-foreground: 221.2 83.2% 53.3%;

  --destructive: 0 72.2% 50.6%;     /* #DC2626 (red-600) */
  --destructive-foreground: 210 40% 98%;

  --border: 214.3 31.8% 91.4%;      /* #E2E8F0 (slate-200) */
  --input: 214.3 31.8% 91.4%;
  --ring: 221.2 83.2% 53.3%;        /* #2563EB */

  --radius: 0.5rem;                 /* 8px base radius */
}
```