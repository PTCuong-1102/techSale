# TÀI LIỆU ĐẶC TẢ REST API ENDPOINTS (API SPECIFICATION)

## Dự án: Nền tảng Thương mại Điện tử Thiết bị Điện tử — techSale

| Thuộc tính | Chi tiết |
| :--- | :--- |
| **Tên dự án** | techSale (Electronics E-Commerce Platform) |
| **Phiên bản API** | `v1` (Base path: `/api/v1`) |
| **Giao thức & Định dạng** | RESTful HTTP/HTTPS, JSON (`application/json`), OpenAPI 3.1 (`utoipa`) |
| **Xác thực** | JWT lưu trong `HttpOnly`, `Secure`, `SameSite=Lax` Cookie |
| **Tài liệu tham chiếu** | `techsale_prd.md`, `techsale_database_schema.md`, `techsale_application_flows.md`, `techsale_tech_stack.md` |

---

## 1. Quy ước Chung (API Conventions)

1. **Base URL:**
   * Local Dev: `http://localhost:8080/api/v1`
   * Production: `https://api.techsale.vn/api/v1`
   * Swagger UI (Dev): `http://localhost:8080/swagger-ui` | OpenAPI JSON: `/api-docs/openapi.json`
2. **Quy ước đặt tên trường JSON:** Toàn bộ Request/Response JSON sử dụng **`snake_case`** (khớp trực tiếp với cột PostgreSQL và struct Rust `sqlx`/`serde`, giảm boilerplate ánh xạ).
3. **Định dạng dữ liệu chuẩn:**
   * **ID:** `UUID` (chuỗi 36 ký tự chuẩn RFC 4122).
   * **Tiền tệ (VNĐ):** Số nguyên `int64` (`BIGINT`), không dùng số thập phân (VD: `24990000`).
   * **Thời gian:** Chuỗi `ISO-8601` theo múi giờ UTC (VD: `2026-12-09T15:30:00Z`).
4. **Cơ chế phân quyền (Auth Levels):**
   * `Public`: Không cần đăng nhập.
   * `User`: Yêu cầu JWT Cookie hợp lệ + `is_active = TRUE` (`CurrentUser` extractor).
   * `Admin`: Yêu cầu JWT Cookie hợp lệ + `role = 'ADMIN'` + `is_active = TRUE` (`AdminUser` extractor).
   * `Webhook`: Xác thực qua chữ ký mật mã HMAC-SHA256 trong Header/Payload.

---

## 2. Cấu trúc Phản hồi & Mã lỗi Chuẩn (Response & Error Envelope)

### 2.1. Phản hồi Thành công (Success)
* **Đối tượng đơn lẻ (`200 OK` / `201 Created`):** Trả trực tiếp JSON của đối tượng (hoặc bọc trong `{ "data": { ... } }` nhất quán toàn dự án). Tài liệu này thống nhất dùng cấu trúc bọc `{ "data": ... }` để dễ mở rộng thêm `warnings` hoặc `meta`:
```json
{
  "data": { "id": "...", "name": "MacBook Air M3" }
}
```
* **Danh sách có phân trang (`200 OK`):**
```json
{
  "data": [ ... ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 85,
    "total_pages": 5
  }
}
```

### 2.2. Phản hồi Lỗi Chuẩn (`AppError`)
Mọi lỗi từ tầng Validation, Business Logic hoặc Database đều được chuẩn hóa về một cấu trúc duy nhất:
```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Biến thể MBA-M3-16-256-SLV chỉ còn 1 sản phẩm trong kho.",
    "details": [
      { "field": "variant_id", "reason": "requested 2, available 1" }
    ]
  }
}
```

| HTTP Status | Mã lỗi tiêu biểu (`error.code`) | Ngữ cảnh sử dụng |
| :--- | :--- | :--- |
| `400 Bad Request` | `INVALID_INPUT`, `INVALID_STATUS_TRANSITION`, `EMPTY_CART` | Sai định dạng payload, vi phạm State Machine đơn hàng |
| `401 Unauthorized` | `UNAUTHORIZED`, `INVALID_CREDENTIALS`, `TOKEN_EXPIRED` | Chưa đăng nhập, sai email/mật khẩu, hết hạn Cookie |
| `403 Forbidden` | `FORBIDDEN`, `ACCOUNT_LOCKED` | User thường gọi API `/admin/*` hoặc tài khoản bị khóa |
| `404 Not Found` | `NOT_FOUND` | Không tìm thấy tài nguyên hoặc sản phẩm đã ẩn (`is_active = FALSE`) |
| `409 Conflict` | `DUPLICATE_EMAIL`, `DUPLICATE_SKU`, `INSUFFICIENT_STOCK` | Trùng dữ liệu `UNIQUE` hoặc tranh chấp tồn kho khi Checkout |
| `429 Too Many Requests` | `RATE_LIMIT_EXCEEDED` | Vượt quá giới hạn tần suất gọi API |
| `500 / 502` | `INTERNAL_ERROR`, `PAYMENT_GATEWAY_ERROR` | Lỗi máy chủ nội bộ hoặc cổng thanh toán không phản hồi |

---

## 3. Đặc tả Chi tiết Các Endpoints theo Phân hệ

### Phân hệ 1: Xác thực & Tài khoản (`modules/auth`)

| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | Đăng ký tài khoản mới + tạo giỏ hàng rỗng + cấp Cookie |
| `POST` | `/auth/login` | Public | Đăng nhập bằng Email/Mật khẩu + cấp HttpOnly Cookie |
| `POST` | `/auth/logout` | User | Xóa Auth Cookie hiện tại |
| `GET` | `/auth/me` | User | Lấy thông tin tài khoản đang đăng nhập (dùng cho Header & Middleware) |
| `PATCH` | `/users/me` | User | Cập nhật `full_name`, `phone` của bản thân |
| `GET` | `/users/me/addresses` | User | Lấy danh sách sổ địa chỉ giao hàng |
| `POST` | `/users/me/addresses` | User | Thêm địa chỉ giao hàng mới |
| `PATCH` | `/users/me/addresses/:id` | User | Cập nhật địa chỉ hoặc đặt làm mặc định (`is_default: true`) |
| `DELETE` | `/users/me/addresses/:id` | User | Xóa một địa chỉ khỏi sổ địa chỉ |

#### Chi tiết Payload tiêu biểu
* **`POST /auth/register`**
  * *Request:* `{ "email": "user@example.com", "password": "Password123!", "full_name": "Nguyễn Văn A" }`
  * *Validation:* `email` hợp lệ (chuẩn hóa lowercase), `password.len() >= 8`, `full_name` không rỗng.
  * *Response (`201 Created`):* Set-Cookie JWT + `{ "data": { "id": "uuid", "email": "...", "full_name": "...", "role": "USER" } }`.
* **`POST /users/me/addresses`**
  * *Request:*
    ```json
    {
      "recipient_name": "Nguyễn Văn A",
      "phone": "0905123456",
      "province": "Gia Lai",
      "district": "Quy Nhơn",
      "ward": "Phường Lý Thường Kiệt",
      "street_address": "123 Nguyễn Tất Thành",
      "is_default": true
    }
    ```
  * *Quy tắc:* Nếu `is_default = true`, Backend chạy Transaction đặt `is_default = FALSE` cho các địa chỉ cũ của user trước khi lưu.

---

### Phân hệ 2: Danh mục, Thương hiệu & Sản phẩm Public (`modules/catalog`)

| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/categories` | Public | Lấy cây danh mục đang hoạt động (`is_active = TRUE`), sắp theo `display_order` |
| `GET` | `/brands` | Public | Lấy danh sách thương hiệu |
| `GET` | `/products` | Public | Danh sách sản phẩm hỗ trợ lọc, tìm kiếm, sắp xếp & phân trang |
| `GET` | `/products/suggestions` | Public | Gợi ý nhanh tối đa 5 sản phẩm cho Global Search Bar (`?q=...`) |
| `GET` | `/products/:slug` | Public | Chi tiết sản phẩm (thông số, gallery ảnh, toàn bộ biến thể đang bán) |
| `POST` | `/products/variants/validate` | Public | Kiểm tra giá & tồn kho thực tế cho giỏ hàng Guest (`LocalStorage`) |

#### Chi tiết Query & Payload quan trọng
* **`GET /products` (Query Parameters):**
  * `q`: Từ khóa tìm kiếm (tìm theo tên sản phẩm, SKU, tên hãng).
  * `category`: Slug danh mục (tự động bao gồm cả danh mục con nếu chọn danh mục cha).
  * `brand`: Danh sách slug thương hiệu cách nhau bởi dấu phẩy (VD: `brand=apple,asus`).
  * `min_price` / `max_price`: Lọc theo khoảng `sale_price` (VNĐ).
  * `in_stock`: `true` (chỉ lấy sản phẩm có ít nhất 1 biến thể `stock_quantity > 0`).
  * `featured`: `true` (phục vụ mục "Sản phẩm nổi bật" trên Trang chủ).
  * `sort`: `newest` (mặc định) | `price_asc` | `price_desc`.
  * `page` (mặc định `1`) & `limit` (mặc định `12`, tối đa `48`).
  * *Item trả về trong `data[]`:*
    ```json
    {
      "id": "uuid",
      "name": "MacBook Air M3 13-inch",
      "slug": "macbook-air-m3-13-inch",
      "thumbnail_url": "https://cdn.techsale.vn/...",
      "brand": { "name": "Apple", "slug": "apple" },
      "min_sale_price": 24990000,
      "min_original_price": 27990000,
      "total_stock": 14,
      "is_featured": true
    }
    ```
* **`GET /products/:slug`**
  * *Response (`200 OK`):* Trả về thông tin sản phẩm, `category`, `brand`, mảng `specifications`, mảng `images` (sắp theo `display_order`) và mảng `variants` (`is_active = TRUE` gồm `id`, `sku`, `color`, `configuration`, `original_price`, `sale_price`, `stock_quantity`).
* **`POST /products/variants/validate`**
  * *Request:* `{ "variant_ids": ["uuid-1", "uuid-2"] }`
  * *Response (`200 OK`):* Trả về trạng thái thực tế của từng `variant_id` (`product_name`, `slug`, `thumbnail_url`, `sku`, `color`, `configuration`, `sale_price`, `stock_quantity`, `is_available`) để trang Giỏ hàng Guest phát hiện hàng hết hoặc ngừng kinh doanh.

---

### Phân hệ 3: Giỏ hàng (`modules/cart`)

| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/cart` | User | Lấy giỏ hàng hiện tại kèm giá bán & tồn kho mới nhất từ DB |
| `POST` | `/cart/items` | User | Thêm biến thể vào giỏ (cộng dồn nếu đã tồn tại, chặn trần theo tồn kho) |
| `PATCH` | `/cart/items/:variant_id` | User | Cập nhật số lượng chính xác của một biến thể trong giỏ |
| `DELETE` | `/cart/items/:variant_id` | User | Xóa một biến thể khỏi giỏ hàng |
| `POST` | `/cart/merge` | User | Hợp nhất `guest_cart` từ `LocalStorage` vào giỏ hàng DB ngay sau khi đăng nhập |

#### Chi tiết Payload quan trọng
* **`POST /cart/items`**
  * *Request:* `{ "variant_id": "uuid", "quantity": 1 }`
  * *Lỗi:* Trả `409 Conflict` (`INSUFFICIENT_STOCK`) nếu `current_cart_qty + quantity > stock_quantity`.
* **`POST /cart/merge`**
  * *Request:* `{ "items": [ { "variant_id": "uuid-1", "quantity": 2 } ] }`
  * *Response (`200 OK`):*
    ```json
    {
      "data": { "items": [ ... ], "subtotal": 24990000, "total_items": 1 },
      "warnings": [
        "Số lượng MacBook Air M3 (16GB/256GB - Bạc) đã được điều chỉnh về 1 do giới hạn tồn kho."
      ]
    }
    ```

---

### Phân hệ 4: Đơn hàng Khách hàng (`modules/orders`)

| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `POST` | `/orders` | User | Tạo đơn hàng từ giỏ hàng hiện tại (Transaction trừ kho + COD/Online) |
| `GET` | `/orders` | User | Lịch sử đơn hàng của user (lọc `?status=PENDING`, phân trang `?page=1&limit=10`) |
| `GET` | `/orders/:id` | User | Xem chi tiết 1 đơn hàng thuộc sở hữu của user (gồm `order_items` & `shipping_address_snapshot`) |
| `GET` | `/orders/code/:order_code/status` | User | Endpoint nhẹ cho trang `/thanh-toan/ket-qua` polling trạng thái thanh toán Online |
| `POST` | `/orders/:id/cancel` | User | Khách hàng tự hủy đơn (chỉ cho phép khi `order_status = 'PENDING'`, tự động hoàn kho) |

#### Chi tiết Payload quan trọng
* **`POST /orders`**
  * *Request:*
    ```json
    {
      "address_id": "uuid-dia-chi-da-luu",
      "payment_method": "ONLINE",
      "note": "Giao giờ hành chính, gọi trước 15 phút"
    }
    ```
    *(Lưu ý: Backend tự đọc `cart_items` của user, không nhận danh sách sản phẩm hay giá tiền từ Client).*
  * *Response (`201 Created`):*
    ```json
    {
      "data": {
        "order_id": "uuid",
        "order_code": "TS-20261209-8492",
        "order_status": "PENDING",
        "payment_method": "ONLINE",
        "payment_status": "UNPAID",
        "total_amount": 24990000,
        "payment_url": "https://pay.payos.vn/web/...",
        "expires_at": "2026-12-09T15:45:00Z"
      }
    }
    ```
    *(Nếu `payment_method = "COD"`, trường `payment_url` và `expires_at` trả về `null`).*
* **`POST /orders/:id/cancel`**
  * *Request:* `{ "cancel_reason": "Đặt nhầm cấu hình máy" }`
  * *Response (`200 OK`):* `{ "data": { "id": "uuid", "order_status": "CANCELLED", "cancel_reason": "..." } }`

---

### Phân hệ 5: Webhook Thanh toán (`modules/payments`)

| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `POST` | `/webhooks/payment` | Webhook (HMAC) | Nhận kết quả giao dịch bất đồng bộ từ cổng thanh toán (PayOS / VNPay) |

* **Luồng xử lý bắt buộc:**
  1. Đọc raw body & xác thực chữ ký HMAC-SHA256 bằng secret key từ `.env`. Sai chữ ký $\rightarrow$ `400 Bad Request`.
  2. Kiểm tra Idempotency qua `provider_tx_id` (đã tồn tại thành công $\rightarrow$ trả `200 OK` ngay, không xử lý lại).
  3. Đối chiếu `amount == orders.total_amount`.
  4. Mở Transaction: Lưu `payment_transactions` (`raw_webhook_payload`) + cập nhật `orders.payment_status = 'PAID'` (nếu đơn vẫn đang `PENDING`). Nếu đơn đã `CANCELLED` do quá hạn $\rightarrow$ vẫn lưu log giao dịch kèm cảnh báo để Admin đối soát hoàn tiền.
  5. Trả về `200 OK` nhanh trong $< 3\text{s}$ để cổng thanh toán không retry.

---

### Phân hệ 6: Quản trị Hệ thống (`modules/admin`)

Toàn bộ các route dưới đây đều đi qua `AdminUser` extractor (`role == 'ADMIN'`).

#### 6.1. Dashboard & Báo cáo
| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/admin/dashboard/summary` | Trả về 4 KPI (`?range=today\|7d\|30d`): `total_revenue`, `pending_orders_count`, `active_products_count`, `low_stock_variants_count` |
| `GET` | `/admin/dashboard/revenue-chart` | Chuỗi dữ liệu doanh thu theo ngày (`?range=7d\|30d`) cho biểu đồ Recharts |
| `GET` | `/admin/dashboard/low-stock` | Danh sách biến thể đang bán có `stock_quantity <= 5` (tận dụng Partial Index) |

#### 6.2. Quản lý Danh mục & Thương hiệu
| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/admin/categories` | Danh sách toàn bộ danh mục (bao gồm cả `is_active = FALSE`) |
| `POST` | `/admin/categories` | Tạo danh mục mới (`name`, `slug`, `parent_id`, `image_url`, `display_order`) |
| `PATCH` | `/admin/categories/:id` | Cập nhật thông tin hoặc bật/tắt `is_active` |
| `GET` | `/admin/brands` | Danh sách thương hiệu |
| `POST` | `/admin/brands` | Tạo thương hiệu mới (`name`, `slug`, `logo_url`, `description`) |
| `PATCH` | `/admin/brands/:id` | Cập nhật thương hiệu |

#### 6.3. Upload Ảnh Trực tiếp (Cloudflare R2 Presigned URL)
| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `POST` | `/admin/uploads/presign` | Cấp Presigned PUT URL để trình duyệt Admin upload ảnh trực tiếp lên R2 |

* *Request:* `{ "file_name": "macbook-m3.webp", "content_type": "image/webp", "file_size": 245000 }`
* *Validation:* Chỉ cho phép `image/jpeg`, `image/png`, `image/webp`, `image/avif`; `file_size <= 5_242_880` (5MB).
* *Response (`200 OK`):*
  ```json
  {
    "data": {
      "upload_url": "https://<account>.r2.cloudflarestorage.com/techsale/...",
      "public_url": "https://cdn.techsale.vn/products/2026/12/uuid-macbook-m3.webp",
      "expires_in": 300
    }
  }
  ```

#### 6.4. Quản lý Sản phẩm & Biến thể (SKU)
| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/admin/products` | Danh sách sản phẩm quản trị (lọc `q`, `category_id`, `brand_id`, `is_active`, phân trang) |
| `GET` | `/admin/products/:id` | Chi tiết đầy đủ sản phẩm + toàn bộ biến thể (kể cả biến thể đang ẩn) để nạp vào Form Sửa |
| `POST` | `/admin/products` | Tạo mới Sản phẩm kèm mảng `specifications`, `images` và `variants` trong 1 Transaction |
| `PUT` | `/admin/products/:id` | Cập nhật Sản phẩm, đồng bộ ảnh và thêm/sửa/ẩn biến thể SKU |
| `PATCH` | `/admin/products/:id/status` | Bật/tắt nhanh `is_active` (Soft Delete) hoặc `is_featured` |

* **`POST /admin/products` (Request mẫu):**
  ```json
  {
    "category_id": "uuid",
    "brand_id": "uuid",
    "name": "MacBook Air M3 13-inch",
    "slug": "macbook-air-m3-13-inch",
    "short_description": "Chip Apple M3 mạnh mẽ, thiết kế siêu mỏng nhẹ.",
    "description": "<p>Nội dung chi tiết...</p>",
    "thumbnail_url": "https://cdn.techsale.vn/products/thumb.webp",
    "is_featured": true,
    "specifications": [
      { "label": "Vi xử lý (CPU)", "value": "Apple M3 8-core" },
      { "label": "Màn hình", "value": "13.6 inch Liquid Retina" }
    ],
    "images": [
      { "image_url": "https://cdn.techsale.vn/...", "alt_text": "Mặt trước", "display_order": 0, "is_primary": true }
    ],
    "variants": [
      {
        "sku": "MBA-M3-16-256-SLV",
        "color": "Bạc",
        "configuration": "16GB / 256GB",
        "original_price": 27990000,
        "sale_price": 24990000,
        "stock_quantity": 10,
        "is_active": true
      }
    ]
  }
  ```

#### 6.5. Quản lý & Xử lý Đơn hàng (State Machine)
| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/admin/orders` | Danh sách đơn hàng (lọc `status`, `payment_status`, tìm kiếm `q` theo `order_code`/SĐT, phân trang) |
| `GET` | `/admin/orders/:id` | Chi tiết đơn hàng kèm `order_items` và mảng `payment_transactions` (gồm `raw_webhook_payload`) |
| `PATCH` | `/admin/orders/:id/status` | Chuyển đổi trạng thái đơn hàng theo đúng ma trận State Machine |

* **`PATCH /admin/orders/:id/status`**
  * *Request:* `{ "status": "CONFIRMED", "cancel_reason": null }`
  * *Quy tắc chuyển đổi hợp lệ:*
    * `PENDING` $\rightarrow$ `CONFIRMED` | `CANCELLED` (hoàn kho)
    * `CONFIRMED` $\rightarrow$ `SHIPPING` | `CANCELLED` (hoàn kho)
    * `SHIPPING` $\rightarrow$ `DELIVERED` (nếu COD tự đổi `payment_status = 'PAID'`) | `RETURNED` (hoàn kho)
  * *Lỗi:* Trả `400 Bad Request` (`INVALID_STATUS_TRANSITION`) nếu chuyển sai chiều hoặc đơn đã ở trạng thái cuối.

---

## 4. Ma trận Giới hạn Tần suất (Rate Limiting & Security)

Áp dụng qua `tower_governor` (hoặc Reverse Proxy/Cloudflare) để bảo vệ server Rust và Database:

| Nhóm Endpoint | Giới hạn đề xuất | Mục đích |
| :--- | :--- | :--- |
| `POST /auth/login`, `/auth/register` | 10 requests / phút / IP | Chống Brute-force mật khẩu & spam tạo tài khoản |
| `POST /orders` | 5 requests / phút / User | Chống spam giữ tồn kho ảo (Inventory Hoarding) |
| `GET /products/*` | 120 requests / phút / IP | Cho phép duyệt/lọc sản phẩm mượt mà nhưng chặn crawl quá tải |
| `POST /webhooks/payment` | Không giới hạn chặt theo IP người dùng (Whitelist IP cổng thanh toán nếu có) | Đảm bảo không bao giờ làm rớt Webhook thanh toán thật |

---

## 5. Ghi chú Triển khai với Rust (Axum + `utoipa`)

1. **Tổ chức Router tập trung:** Gom toàn bộ route trong `src/main.rs` bằng `Router::new().nest("/api/v1", api_routes)` kèm `CorsLayer` (`allow_credentials(true)` chỉ cho origin của Next.js).
2. **Tự động sinh OpenAPI cho Frontend:** Mọi struct Request/Response trong mỗi `modules/*/dto.rs` đều derive `Serialize`, `Deserialize`, `ToSchema` (của `utoipa`) và `Validate` (của `validator`).
3. **Health Check Endpoint:** Bổ sung `GET /health` (ngoài `/api/v1`) thực hiện `SELECT 1` trên PostgreSQL Pool để Fly.io/Railway/Docker kiểm tra trạng thái sống của container.