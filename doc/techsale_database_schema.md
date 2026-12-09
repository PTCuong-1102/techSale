# TÀI LIỆU THIẾT KẾ CƠ SỞ DỮ LIỆU (DATABASE SCHEMA & ERD)
## Dự án: Nền tảng Thương mại Điện tử Thiết bị Điện tử — techSale

| Thuộc tính | Chi tiết |
| :--- | :--- |
| **Tên dự án** | techSale (Electronics E-Commerce Platform) |
| **Phiên bản** | v1.0 (MVP Database Design) |
| **Hệ quản trị CSDL đề xuất** | PostgreSQL 16+ |
| **Tài liệu tham chiếu** | `techsale_prd.md` (v1.0) |

---

## 1. Nguyên tắc & Quy ước Thiết kế (Design Conventions)

Để tối ưu tốc độ phát triển cho 1 lập trình viên (Solo Dev) nhưng vẫn đảm bảo tính toàn vẹn dữ liệu chuẩn Production, cơ sở dữ liệu tuân thủ các nguyên tắc sau:

1.  **Hệ quản trị CSDL (PostgreSQL):** Tận dụng tối đa tính năng ACID Transaction (cho luồng đặt hàng), kiểu dữ liệu `JSONB` (cho bảng thông số kỹ thuật đa dạng và lưu snapshot địa chỉ) và hỗ trợ Full-Text Search cơ bản.
2.  **Khóa chính (Primary Key):** Sử dụng `UUID` (ưu tiên UUIDv7 nếu DB/ORM hỗ trợ để tối ưu B-Tree index, hoặc UUIDv4) giúp bảo mật ID (không để lộ số lượng đơn hàng/người dùng qua URL).
3.  **Lưu trữ tiền tệ (VND):** Sử dụng kiểu `BIGINT` (số nguyên 64-bit, đơn vị VNĐ) thay vì `FLOAT/DOUBLE` để tránh tuyệt đối sai số dấu phẩy động.
4.  **Lưu trữ Snapshot (Đóng băng dữ liệu lịch sử):** Giá bán, tên sản phẩm, SKU và địa chỉ giao hàng tại thời điểm đặt hàng được lưu cứng vào bảng `orders` và `order_items`. Khi Admin đổi giá sản phẩm hoặc khách sửa sổ địa chỉ sau này, lịch sử đơn hàng cũ không bị thay đổi.
5.  **Xóa mềm (Soft Delete):** Sử dụng cờ `is_active` hoặc `deleted_at` cho các bảng danh mục, sản phẩm và biến thể để tránh lỗi khóa ngoại với các đơn hàng đã phát sinh trong quá khứ.
6.  **Quy ước đặt tên:** Toàn bộ tên bảng (số nhiều) và tên cột sử dụng `snake_case`. Mọi bảng chính đều có `created_at` và `updated_at` kiểu `TIMESTAMPTZ` (lưu theo chuẩn UTC).

---

## 2. Sơ đồ Quan hệ Thực thể (ERD)

```mermaid
erDiagram
    users ||--o{ addresses : "has"
    users ||--o| carts : "owns"
    users ||--o{ orders : "places"

    categories ||--o{ categories : "parent_of"
    categories ||--o{ products : "contains"
    brands ||--o{ products : "manufactures"

    products ||--o{ product_variants : "has_sku"
    products ||--o{ product_images : "has_gallery"
    product_variants ||--o{ product_images : "optional_color_image"

    carts ||--o{ cart_items : "contains"
    product_variants ||--o{ cart_items : "added_to"

    orders ||--|{ order_items : "consists_of"
    product_variants ||--o{ order_items : "referenced_in"
    orders ||--o{ payment_transactions : "has_logs"

    users {
        uuid id PK
        varchar email UK
        varchar password_hash
        varchar full_name
        varchar phone
        enum role
        boolean is_active
    }

    addresses {
        uuid id PK
        uuid user_id FK
        varchar recipient_name
        varchar phone
        varchar province
        varchar district
        varchar ward
        varchar street_address
        boolean is_default
    }

    categories {
        uuid id PK
        uuid parent_id FK
        varchar name
        varchar slug UK
        int display_order
        boolean is_active
    }

    brands {
        uuid id PK
        varchar name
        varchar slug UK
        varchar logo_url
    }

    products {
        uuid id PK
        uuid category_id FK
        uuid brand_id FK
        varchar name
        varchar slug UK
        jsonb specifications
        varchar thumbnail_url
        boolean is_featured
        boolean is_active
    }

    product_variants {
        uuid id PK
        uuid product_id FK
        varchar sku UK
        varchar color
        varchar configuration
        bigint original_price
        bigint sale_price
        int stock_quantity
        boolean is_active
    }

    product_images {
        uuid id PK
        uuid product_id FK
        uuid variant_id FK
        varchar image_url
        int display_order
        boolean is_primary
    }

    carts {
        uuid id PK
        uuid user_id FK, UK
    }

    cart_items {
        uuid id PK
        uuid cart_id FK
        uuid variant_id FK
        int quantity
    }

    orders {
        uuid id PK
        varchar order_code UK
        uuid user_id FK
        enum order_status
        enum payment_method
        enum payment_status
        bigint subtotal
        bigint shipping_fee
        bigint total_amount
        jsonb shipping_address_snapshot
        timestamptz expires_at
    }

    order_items {
        uuid id PK
        uuid order_id FK
        uuid variant_id FK
        varchar product_name_snapshot
        varchar variant_name_snapshot
        varchar sku_snapshot
        bigint unit_price
        int quantity
        bigint line_total
    }

    payment_transactions {
        uuid id PK
        uuid order_id FK
        varchar provider
        varchar provider_tx_id UK
        bigint amount
        enum status
        jsonb raw_webhook_payload
    }
```

---

## 3. Định nghĩa các Kiểu Dữ liệu ENUM

Sử dụng PostgreSQL Native `ENUM` giúp đảm bảo dữ liệu trạng thái luôn hợp lệ ngay ở tầng Database:

*   `user_role`: `'USER'`, `'ADMIN'`
*   `order_status`: `'PENDING'`, `'CONFIRMED'`, `'SHIPPING'`, `'DELIVERED'`, `'CANCELLED'`, `'RETURNED'`
*   `payment_method`: `'COD'`, `'ONLINE'`
*   `payment_status`: `'UNPAID'`, `'PAID'`, `'FAILED'`, `'REFUNDED'`
*   `transaction_status`: `'PENDING'`, `'SUCCESS'`, `'FAILED'`

---

## 4. Đặc tả Chi tiết Các Bảng (Data Dictionary)

### Phân hệ 1: Người dùng & Địa chỉ

#### 4.1. Bảng `users`
Lưu thông tin tài khoản khách hàng và quản trị viên.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, DEFAULT gen_random_uuid()` | Khóa chính |
| `email` | `VARCHAR(255)` | `NOT NULL, UNIQUE` | Email đăng nhập (lưu dạng lowercase) |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | Mật khẩu đã băm (bcrypt/Argon2) |
| `full_name` | `VARCHAR(150)` | `NOT NULL` | Họ và tên hiển thị |
| `phone` | `VARCHAR(20)` | `NULL` | Số điện thoại liên hệ |
| `role` | `user_role` | `NOT NULL, DEFAULT 'USER'` | Vai trò phân quyền (`USER` / `ADMIN`) |
| `is_active` | `BOOLEAN` | `NOT NULL, DEFAULT TRUE` | Trạng thái hoạt động (khóa tài khoản nếu `FALSE`) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm cập nhật cuối |

#### 4.2. Bảng `addresses`
Sổ địa chỉ giao hàng của khách hàng.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | Khóa chính |
| `user_id` | `UUID` | `FK -> users(id) ON DELETE CASCADE` | Chủ sở hữu địa chỉ |
| `recipient_name` | `VARCHAR(150)` | `NOT NULL` | Tên người nhận hàng |
| `phone` | `VARCHAR(20)` | `NOT NULL` | SĐT người nhận hàng |
| `province` | `VARCHAR(100)` | `NOT NULL` | Tỉnh / Thành phố |
| `district` | `VARCHAR(100)` | `NOT NULL` | Quận / Huyện |
| `ward` | `VARCHAR(100)` | `NOT NULL` | Phường / Xã |
| `street_address` | `VARCHAR(255)` | `NOT NULL` | Số nhà, tên đường cụ thể |
| `is_default` | `BOOLEAN` | `NOT NULL, DEFAULT FALSE` | Đánh dấu địa chỉ giao hàng mặc định |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm cập nhật cuối |

---

### Phân hệ 2: Danh mục, Sản phẩm & Biến thể (Catalog)

#### 4.3. Bảng `categories`
Hỗ trợ cấu trúc danh mục cha - con (VD: Laptop $\rightarrow$ Laptop Gaming).

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | Khóa chính |
| `parent_id` | `UUID` | `FK -> categories(id) ON DELETE SET NULL, NULL` | Danh mục cha (`NULL` nếu là danh mục gốc) |
| `name` | `VARCHAR(100)` | `NOT NULL` | Tên danh mục |
| `slug` | `VARCHAR(120)` | `NOT NULL, UNIQUE` | Đường dẫn thân thiện SEO (VD: `laptop-gaming`) |
| `image_url` | `TEXT` | `NULL` | Icon hoặc ảnh đại diện danh mục |
| `display_order` | `INT` | `NOT NULL, DEFAULT 0` | Thứ tự hiển thị trên thanh menu |
| `is_active` | `BOOLEAN` | `NOT NULL, DEFAULT TRUE` | Ẩn/hiện danh mục |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm cập nhật cuối |

#### 4.4. Bảng `brands`
Lưu thông tin thương hiệu (Apple, Dell, Asus, Samsung, Logitech...).

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | Khóa chính |
| `name` | `VARCHAR(100)` | `NOT NULL` | Tên thương hiệu |
| `slug` | `VARCHAR(120)` | `NOT NULL, UNIQUE` | Slug lọc trên URL (VD: `apple`) |
| `logo_url` | `TEXT` | `NULL` | Đường dẫn logo thương hiệu |
| `description` | `TEXT` | `NULL` | Giới thiệu ngắn |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm cập nhật cuối |

#### 4.5. Bảng `products`
Lưu thông tin chung của dòng sản phẩm gốc.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | Khóa chính |
| `category_id` | `UUID` | `FK -> categories(id) ON DELETE RESTRICT, NOT NULL` | Thuộc danh mục nào |
| `brand_id` | `UUID` | `FK -> brands(id) ON DELETE RESTRICT, NOT NULL` | Thuộc thương hiệu nào |
| `name` | `VARCHAR(255)` | `NOT NULL` | Tên sản phẩm (VD: MacBook Air M3 13-inch) |
| `slug` | `VARCHAR(255)` | `NOT NULL, UNIQUE` | URL chi tiết sản phẩm |
| `short_description` | `TEXT` | `NULL` | Mô tả tóm tắt hiển thị đầu trang |
| `description` | `TEXT` | `NULL` | Bài viết chi tiết (HTML hoặc Markdown) |
| `specifications` | `JSONB` | `NOT NULL, DEFAULT '[]'` | Bảng thông số kỹ thuật dạng mảng Key-Value |
| `thumbnail_url` | `TEXT` | `NOT NULL` | Ảnh đại diện chính hiển thị trên thẻ sản phẩm |
| `is_featured` | `BOOLEAN` | `NOT NULL, DEFAULT FALSE` | Ghim lên mục "Sản phẩm nổi bật" ở Trang chủ |
| `is_active` | `BOOLEAN` | `NOT NULL, DEFAULT TRUE` | `FALSE` để ẩn/xóa mềm sản phẩm khỏi Storefront |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm cập nhật cuối |

#### 4.6. Bảng `product_variants` (SKU)
Thực thể trực tiếp được thêm vào giỏ hàng, định giá và quản lý tồn kho. Theo phạm vi MVP trong PRD, cố định tối đa 2 trục biến thể là `color` và `configuration` để giao diện chọn cấu hình đơn giản, dễ làm.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | Khóa chính |
| `product_id` | `UUID` | `FK -> products(id) ON DELETE CASCADE, NOT NULL` | Sản phẩm gốc |
| `sku` | `VARCHAR(100)` | `NOT NULL, UNIQUE` | Mã quản lý kho duy nhất (VD: `MBA-M3-16-256-SLV`) |
| `color` | `VARCHAR(50)` | `NULL` | Thuộc tính màu sắc (VD: `Bạc`, `Đen Titan`) |
| `configuration` | `VARCHAR(100)` | `NULL` | Thuộc tính cấu hình (VD: `16GB / 256GB`, `NULL` với phụ kiện) |
| `original_price` | `BIGINT` | `NOT NULL, CHECK (original_price >= 0)` | Giá niêm yết gốc (VNĐ) |
| `sale_price` | `BIGINT` | `NOT NULL, CHECK (sale_price >= 0)` | Giá bán thực tế (VNĐ, luôn $\le$ `original_price`) |
| `stock_quantity` | `INT` | `NOT NULL, DEFAULT 0, CHECK (stock_quantity >= 0)` | Số lượng tồn kho thực tế (Chặn giá trị âm ngay tại DB) |
| `is_active` | `BOOLEAN` | `NOT NULL, DEFAULT TRUE` | Ẩn/ngừng kinh doanh riêng biến thể này |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm cập nhật cuối |

*Ràng buộc bổ sung:* `UNIQUE (product_id, color, configuration)` (sử dụng `NULLS NOT DISTINCT` trong PostgreSQL 15+) để ngăn Admin tạo trùng 2 biến thể có cùng màu và cấu hình trong 1 sản phẩm.

#### 4.7. Bảng `product_images`
Thư viện ảnh của sản phẩm (có thể gắn ảnh riêng cho từng biến thể màu sắc).

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | Khóa chính |
| `product_id` | `UUID` | `FK -> products(id) ON DELETE CASCADE, NOT NULL` | Sản phẩm sở hữu ảnh |
| `variant_id` | `UUID` | `FK -> product_variants(id) ON DELETE SET NULL, NULL` | Gắn với biến thể cụ thể (nếu cần đổi ảnh khi chọn màu) |
| `image_url` | `TEXT` | `NOT NULL` | URL ảnh trên Cloud Storage (Cloudinary/R2) |
| `alt_text` | `VARCHAR(255)` | `NULL` | Mô tả ảnh hỗ trợ SEO |
| `display_order` | `INT` | `NOT NULL, DEFAULT 0` | Thứ tự hiển thị trong Gallery |
| `is_primary` | `BOOLEAN` | `NOT NULL, DEFAULT FALSE` | Đánh dấu ảnh chính |

---

### Phân hệ 3: Giỏ hàng (Shopping Cart)

#### 4.8. Bảng `carts`
Mỗi khách hàng đã đăng nhập có duy nhất 1 giỏ hàng đồng bộ trên Database.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | Khóa chính |
| `user_id` | `UUID` | `FK -> users(id) ON DELETE CASCADE, NOT NULL, UNIQUE` | Chủ sở hữu giỏ hàng |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm cập nhật cuối |

#### 4.9. Bảng `cart_items`
Chi tiết các biến thể đang nằm trong giỏ hàng.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | Khóa chính |
| `cart_id` | `UUID` | `FK -> carts(id) ON DELETE CASCADE, NOT NULL` | Thuộc giỏ hàng nào |
| `variant_id` | `UUID` | `FK -> product_variants(id) ON DELETE CASCADE, NOT NULL` | Biến thể sản phẩm được chọn |
| `quantity` | `INT` | `NOT NULL, CHECK (quantity > 0)` | Số lượng đặt mua |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm thêm |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm cập nhật |

*Ràng buộc bổ sung:* `UNIQUE (cart_id, variant_id)` để khi thêm lại cùng một SKU thì cộng dồn `quantity` thay vì tạo dòng mới.

---

### Phân hệ 4: Đơn hàng & Thanh toán (Orders & Payments)

#### 4.10. Bảng `orders`
Lưu thông tin tổng quan của đơn hàng.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | Khóa chính |
| `order_code` | `VARCHAR(30)` | `NOT NULL, UNIQUE` | Mã đơn hàng thân thiện cho khách (VD: `TS-20261209-8492`) |
| `user_id` | `UUID` | `FK -> users(id) ON DELETE RESTRICT, NOT NULL` | Khách hàng đặt đơn |
| `order_status` | `order_status` | `NOT NULL, DEFAULT 'PENDING'` | Trạng thái xử lý đơn hàng |
| `payment_method` | `payment_method` | `NOT NULL` | Phương thức (`COD` / `ONLINE`) |
| `payment_status` | `payment_status` | `NOT NULL, DEFAULT 'UNPAID'` | Trạng thái thanh toán |
| `subtotal` | `BIGINT` | `NOT NULL, CHECK (subtotal >= 0)` | Tổng tiền hàng (VNĐ) |
| `shipping_fee` | `BIGINT` | `NOT NULL, DEFAULT 0, CHECK (shipping_fee >= 0)` | Phí vận chuyển (VNĐ) |
| `total_amount` | `BIGINT` | `NOT NULL, CHECK (total_amount >= 0)` | Tổng tiền thanh toán (`subtotal + shipping_fee`) |
| `shipping_address_snapshot` | `JSONB` | `NOT NULL` | Bản sao cứng thông tin người nhận & địa chỉ lúc đặt |
| `note` | `TEXT` | `NULL` | Ghi chú của khách hàng |
| `cancel_reason` | `TEXT` | `NULL` | Lý do hủy đơn (nếu có) |
| `expires_at` | `TIMESTAMPTZ` | `NULL` | Thời hạn hết hiệu lực thanh toán Online (VD: +15 phút) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm đặt hàng |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm cập nhật trạng thái cuối |

#### 4.11. Bảng `order_items`
Chi tiết từng dòng sản phẩm trong đơn hàng kèm snapshot giá và thông tin.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | Khóa chính |
| `order_id` | `UUID` | `FK -> orders(id) ON DELETE CASCADE, NOT NULL` | Thuộc đơn hàng nào |
| `variant_id` | `UUID` | `FK -> product_variants(id) ON DELETE SET NULL, NULL` | Tham chiếu về biến thể gốc (để hoàn kho khi hủy) |
| `product_name_snapshot` | `VARCHAR(255)` | `NOT NULL` | Tên sản phẩm tại thời điểm mua |
| `variant_name_snapshot` | `VARCHAR(150)` | `NULL` | Chuỗi mô tả biến thể (VD: `16GB / 256GB - Bạc`) |
| `sku_snapshot` | `VARCHAR(100)` | `NOT NULL` | Mã SKU tại thời điểm mua |
| `unit_price` | `BIGINT` | `NOT NULL, CHECK (unit_price >= 0)` | Đơn giá tại thời điểm mua (VNĐ) |
| `quantity` | `INT` | `NOT NULL, CHECK (quantity > 0)` | Số lượng mua |
| `line_total` | `BIGINT` | `NOT NULL, CHECK (line_total >= 0)` | Thành tiền (`unit_price * quantity`) |

#### 4.12. Bảng `payment_transactions`
Lưu lịch sử giao dịch và log toàn bộ Webhook từ cổng thanh toán (PayOS/VNPay/MoMo) để đối soát và debug.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | Khóa chính |
| `order_id` | `UUID` | `FK -> orders(id) ON DELETE RESTRICT, NOT NULL` | Đơn hàng tương ứng |
| `provider` | `VARCHAR(50)` | `NOT NULL` | Tên cổng thanh toán (`PAYOS`, `VNPAY`, `MOMO`, `COD`) |
| `provider_tx_id` | `VARCHAR(150)` | `UNIQUE, NULL` | Mã giao dịch từ phía cổng thanh toán (chống xử lý trùng webhook) |
| `amount` | `BIGINT` | `NOT NULL` | Số tiền giao dịch (VNĐ) |
| `status` | `transaction_status` | `NOT NULL, DEFAULT 'PENDING'` | Trạng thái giao dịch |
| `raw_webhook_payload` | `JSONB` | `NULL` | Toàn bộ JSON gốc nhận được từ Webhook |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm ghi nhận |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm cập nhật |

---

## 5. Cấu trúc Mẫu cho các Cột `JSONB`

Để đảm bảo dữ liệu nhất quán giữa Backend và Frontend (dùng Zod hoặc class-validator để kiểm tra trước khi lưu):

### 5.1. Cột `products.specifications`
Lưu dạng mảng các đối tượng để giữ nguyên thứ tự hiển thị thông số kỹ thuật:
```json
[
  { "label": "Vi xử lý (CPU)", "value": "Apple M3 8-core" },
  { "label": "Màn hình", "value": "13.6 inch Liquid Retina (2560 x 1664)" },
  { "label": "Pin", "value": "52.6 Wh, lên đến 18 giờ" },
  { "label": "Trọng lượng", "value": "1.24 kg" }
]
```

### 5.2. Cột `orders.shipping_address_snapshot`
```json
{
  "recipient_name": "Nguyễn Văn A",
  "phone": "0905123456",
  "province": "Bình Định",
  "district": "TP. Quy Nhơn",
  "ward": "Phường Lý Thường Kiệt",
  "street_address": "123 Nguyễn Tất Thành"
}
```

---

## 6. Chiến lược Đánh Chỉ mục (Indexing Strategy)

Ngoài các chỉ mục tự động tạo cho `PRIMARY KEY` và `UNIQUE`, cần chủ động tạo các chỉ mục sau để đảm bảo hiệu năng truy vấn $< 500\text{ms}$ như yêu cầu trong PRD:

| Bảng | Cột đánh Index | Loại Index | Mục đích tối ưu |
| :--- | :--- | :--- | :--- |
| `products` | `(category_id, brand_id, is_active)` | B-Tree (Composite) | Lọc sản phẩm theo Danh mục & Thương hiệu trên trang Storefront |
| `products` | `is_featured` (Partial: `WHERE is_active = TRUE`) | B-Tree (Partial) | Tải nhanh khu vực Sản phẩm nổi bật trên Trang chủ |
| `products` | `name` (với `pg_trgm` extension) | GIN (`gin_trgm_ops`) | Tăng tốc tìm kiếm từ khóa gần đúng (`ILIKE '%macbook%'`) |
| `product_variants` | `(product_id, sale_price)` | B-Tree | Sắp xếp sản phẩm theo giá tăng/giảm và lọc theo khoảng giá |
| `product_variants` | `stock_quantity` (Partial: `WHERE is_active = TRUE AND stock_quantity <= 5`) | B-Tree (Partial) | Phục vụ Widget cảnh báo sản phẩm sắp hết hàng trên Admin Dashboard |
| `orders` | `(user_id, created_at DESC)` | B-Tree | Hiển thị nhanh lịch sử đơn hàng mới nhất của từng khách hàng |
| `orders` | `(order_status, created_at DESC)` | B-Tree | Admin lọc danh sách đơn hàng chờ xử lý (`PENDING`) |
| `orders` | `expires_at` (Partial: `WHERE payment_status = 'UNPAID' AND order_status = 'PENDING'`) | B-Tree (Partial) | Tối ưu Cronjob quét và tự động hủy các đơn thanh toán Online quá hạn |

---

## 7. Cơ chế Xử lý Giao dịch & Chống Bán Âm Kho (Concurrency Control)

Để giải quyết yêu cầu phi chức năng **chống Race Condition** khi nhiều người cùng mua chiếc máy cuối cùng trong kho, quy trình đặt hàng (Checkout) **bắt buộc** thực hiện bên trong 1 Database Transaction theo cơ chế **Atomic Conditional Update**:

```sql
BEGIN;

-- 1. Trừ tồn kho có điều kiện cho từng item trong giỏ (Tránh đọc trước rồi ghi sau)
UPDATE product_variants
SET stock_quantity = stock_quantity - $1,
    updated_at = NOW()
WHERE id = $2
  AND is_active = TRUE
  AND stock_quantity >= $1
RETURNING id, sale_price, sku, color, configuration;

-- Nếu số dòng trả về (rowCount) = 0 => Hết hàng hoặc biến thể đã bị ẩn.
-- Lập tức ROLLBACK transaction và báo lỗi cụ thể cho người dùng.

-- 2. Tạo bản ghi trong bảng orders (tính toán tổng tiền từ sale_price vừa lấy từ DB)
INSERT INTO orders (...) VALUES (...) RETURNING id;

-- 3. Tạo các bản ghi trong order_items (kèm snapshot giá & tên)
INSERT INTO order_items (...) VALUES (...);

-- 4. Xóa các sản phẩm đã đặt khỏi cart_items của user
DELETE FROM cart_items WHERE cart_id = $3 AND variant_id = ANY($4);

COMMIT;
```

**Cơ chế Hoàn kho (Inventory Restoration):**
Khi đơn hàng chuyển sang `CANCELLED` (khách/admin hủy hoặc quá hạn `expires_at` 15 phút chưa thanh toán Online) hoặc `RETURNED`, hệ thống chạy 1 Transaction:
1. Cập nhật `order_status` kèm điều kiện kiểm tra trạng thái hiện tại chưa phải là trạng thái cuối (`WHERE id = $1 AND order_status IN ('PENDING', 'SHIPPING')`) để tránh cộng hoàn kho 2 lần.
2. Nếu cập nhật thành công, chạy `UPDATE product_variants SET stock_quantity = stock_quantity + item.quantity` cho toàn bộ `order_items` thuộc đơn đó.