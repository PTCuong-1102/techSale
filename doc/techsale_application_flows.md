# TÀI LIỆU MÔ TẢ CHI TIẾT LUỒNG ỨNG DỤNG (APPLICATION FLOWS)
## Dự án: Nền tảng Thương mại Điện tử Thiết bị Điện tử — techSale

| Thuộc tính | Chi tiết |
| :--- | :--- |
| **Tên dự án** | techSale (Electronics E-Commerce Platform) |
| **Phiên bản** | v1.0 (MVP System Flows) |
| **Tài liệu tham chiếu** | `techsale_prd.md` (v1.0), `techsale_database_schema.md` (v1.0) |
| **Mục tiêu** | Tách bạch rõ ràng luồng dữ liệu, trách nhiệm giữa các tầng và xử lý chặt chẽ các tình huống biên trước khi lập trình |

---

## 1. Phân tách Tác nhân & Trách nhiệm Hệ thống (Actors & Boundaries)

Để mã nguồn sạch và dễ bảo trì cho 1 lập trình viên (Solo Dev), mọi luồng nghiệp vụ đều tuân thủ nguyên tắc phân tách trách nhiệm chặt chẽ giữa 5 thành phần:

1.  **Client (Storefront & Admin UI):** Quản lý trạng thái hiển thị, validation sơ bộ (UX), lưu trữ giỏ hàng tạm (`LocalStorage`) cho Guest, đồng bộ bộ lọc lên URL. **Tuyệt đối không tin tưởng giá tiền hay quyền hạn từ Client.**
2.  **API / Middleware Layer:** Xác thực phiên đăng nhập (JWT/Session), kiểm tra phân quyền (`USER`/`ADMIN`), kiểm tra định dạng dữ liệu đầu vào (Schema Validation bằng Zod/DTO), giới hạn tốc độ (Rate Limit).
3.  **Service / Business Logic Layer:** Điều phối nghiệp vụ, tính toán tổng tiền từ dữ liệu Database, kiểm tra tính hợp lệ của vòng đời đơn hàng (State Machine), xác thực chữ ký Webhook.
4.  **Database Layer (PostgreSQL):** Đảm bảo tính toàn vẹn ACID Transaction, chống bán âm kho (Atomic Conditional Update), đảm bảo tính duy nhất (`UNIQUE`) và khóa ngoại.
5.  **External Services & Background Worker:** Cổng thanh toán (PayOS/VNPay), Cloud Storage (Cloudinary/R2), Email Service (Resend/SMTP) và Cronjob dọn dẹp đơn quá hạn.

---

## 2. Phân hệ 1: Xác thực, Phân quyền & Đồng bộ Giỏ hàng

### 2.1. Luồng Đăng ký Tài khoản (`Register Flow`)
*   **Tác nhân:** Guest.
*   **Luồng chính (Happy Path):**
    1.  **Client:** Người dùng nhập `email`, `password` ($\ge 8$ ký tự), `full_name` $\rightarrow$ Gửi `POST /api/auth/register`.
    2.  **API Layer:** Chuẩn hóa `email` về dạng chữ thường (lowercase) và cắt khoảng trắng thừa; validate định dạng.
    3.  **Service Layer:**
        *   Kiểm tra `email` đã tồn tại trong bảng `users` chưa. Nếu có $\rightarrow$ Trả về lỗi `409 Conflict`.
        *   Băm mật khẩu bằng `bcrypt`/`Argon2`.
        *   Mở Transaction: Tạo bản ghi `users` (mặc định `role = 'USER'`, `is_active = TRUE`) + Tạo bản ghi `carts` rỗng gắn với `user_id`.
    4.  **Response:** Cấp phiên đăng nhập (HttpOnly Cookie hoặc Access/Refresh Token) và trả về thông tin người dùng (ẩn `password_hash`).

### 2.2. Luồng Đăng nhập & Hợp nhất Giỏ hàng (`Login & Cart Merge Flow`)
Đây là luồng quan trọng để Guest không bị mất sản phẩm đã chọn khi đăng nhập để thanh toán.

```mermaid
sequenceDiagram
    actor Guest
    participant FE as Frontend (LocalStorage)
    participant API as Backend API
    participant DB as PostgreSQL

    Guest->>FE: Nhập Email & Password
    FE->>API: POST /api/auth/login
    API->>DB: Truy vấn users theo email
    alt Sai thông tin hoặc is_active = FALSE
        API-->>FE: 401 Unauthorized / 403 Account Locked
    else Hợp lệ
        API-->>FE: 200 OK (Set Auth Cookie/Token + User Info)
        opt Nếu LocalStorage có giỏ hàng tạm (guest_cart)
            FE->>API: POST /api/cart/merge { items: [{ variant_id, quantity }] }
            API->>DB: Truy vấn product_variants (kiểm tra is_active & stock_quantity)
            API->>DB: Transaction: UPSERT vào cart_items (Cộng dồn số lượng, chặn trần = stock_quantity)
            DB-->>API: Danh sách giỏ hàng sau hợp nhất + cảnh báo (nếu có SP bị giới hạn)
            API-->>FE: 200 OK { cart, warnings }
            FE->>FE: Xóa guest_cart trong LocalStorage & hiển thị thông báo (nếu có warning)
        end
    end
```

*   **Quy tắc chặt chẽ khi Hợp nhất (`Cart Merge`):**
    *   Nếu `variant_id` trong `guest_cart` đã bị ẩn (`is_active = FALSE`) hoặc `stock_quantity = 0` $\rightarrow$ Bỏ qua không thêm vào DB và trả về danh sách `warnings` để Frontend báo cho khách.
    *   Nếu `db_quantity + guest_quantity > stock_quantity` $\rightarrow$ Tự động gán `quantity = stock_quantity` và gửi kèm thông báo *"Số lượng sản phẩm X đã được điều chỉnh theo tồn kho hiện tại"*.

### 2.3. Luồng Kiểm soát Phân quyền (`RBAC Guard Flow`)
*   **Với Route giao diện `/admin/*`:** Middleware phía Server (ví dụ Next.js Middleware) kiểm tra token trước khi render. Nếu chưa đăng nhập $\rightarrow$ Redirect `/login?callbackUrl=/admin/...`. Nếu `role !== 'ADMIN'` $\rightarrow$ Redirect `/403` hoặc Trang chủ.
*   **Với API `/api/admin/*`:** Tầng API Middleware bắt buộc xác thực chữ ký Token và kiểm tra lại `role === 'ADMIN'` và `is_active === TRUE` (tránh trường hợp tài khoản vừa bị khóa nhưng token cũ vẫn còn hạn). Nếu không đạt $\rightarrow$ Trả về `403 Forbidden`.

---

## 3. Phân hệ 2: Khám phá Sản phẩm, Tìm kiếm & Chọn Biến thể

### 3.1. Luồng Lọc & Phân trang đồng bộ URL (`URL-Driven Catalog Flow`)
1.  **Client:** Khi người dùng chọn bộ lọc (Hãng: Apple, Giá: 20–30tr, Sắp xếp: Giá tăng dần), Frontend **không** gọi API trực tiếp bằng state nội bộ mà cập nhật URL Query Params:
    `/danh-muc/laptop?brand=apple&minPrice=20000000&maxPrice=30000000&sort=price_asc&page=1`
2.  **Trigger:** Khi URL thay đổi (hoặc khi người dùng F5 / mở link được chia sẻ), trang đọc Query Params và gọi `GET /api/products?...` (hoặc thực thi Server Component).
3.  **Backend & DB:**
    *   Lọc bảng `products` với điều kiện bắt buộc `products.is_active = TRUE`.
    *   Join bảng `product_variants` (`is_active = TRUE`) để tính `min_sale_price` và kiểm tra tổng tồn kho (`SUM(stock_quantity) > 0`).
    *   Áp dụng phân trang (`LIMIT`, `OFFSET`) và trả về `{ data, pagination: { total, page, limit, totalPages } }`.
4.  **Lưu ý tìm kiếm (`Search`):** Ô tìm kiếm áp dụng `debounce 300ms`, chỉ gọi API khi chuỗi tìm kiếm có $\ge 2$ ký tự để giảm tải Database.

### 3.2. Luồng Chọn Biến thể Động trên Trang Chi tiết (`PDP Variant Selection`)
Vì bảng `product_variants` có 2 trục thuộc tính (`color` và `configuration`), luồng xử lý trên Frontend phải chặt chẽ để tránh khách chọn phải tổ hợp không tồn tại:

1.  **Tải dữ liệu ban đầu (`GET /api/products/:slug`):**
    *   Backend trả về thông tin `product`, mảng `specifications`, danh sách `product_images` và toàn bộ mảng `variants` đang hoạt động (`is_active = TRUE`).
    *   Nếu `product` không tồn tại hoặc `is_active = FALSE` $\rightarrow$ Trả về `404 Not Found`.
2.  **Khởi tạo mặc định trên UI:**
    *   Tự động chọn biến thể đầu tiên có `stock_quantity > 0`. Nếu tất cả đều hết hàng, chọn biến thể đầu tiên trong mảng.
3.  **Tương tác chọn cấu hình / màu sắc:**
    *   Khi người dùng bấm chọn 1 `configuration` (VD: `16GB / 512GB`), UI tự động đối chiếu mảng `variants` để xác định các `color` hợp lệ đi kèm.
    *   Nếu tổ hợp `(configuration, color)` không tồn tại trong mảng `variants` $\rightarrow$ Tự động chuyển sang màu hợp lệ đầu tiên của `configuration` đó (hoặc làm mờ/vô hiệu hóa nút màu không tồn tại).
    *   Cập nhật tức thì: `sale_price`, `original_price`, `% giảm giá`, `sku`, trạng thái kho và chuyển ảnh Gallery về ảnh có `variant_id` tương ứng (nếu có).
    *   Nếu biến thể đang chọn có `stock_quantity === 0` $\rightarrow$ Vô hiệu hóa nút **"Thêm vào giỏ hàng"**, đổi nhãn thành **"Tạm hết hàng"**.

---

## 4. Phân hệ 3: Quản lý Giỏ hàng (`Cart Management Flow`)

| Hành động | Khách vãng lai (Guest) | Khách đã đăng nhập (Customer) |
| :--- | :--- | :--- |
| **Thêm vào giỏ** | Lưu `{ variant_id, quantity }` vào `LocalStorage`. Chặn vượt quá `stock_quantity` đang hiển thị trên PDP. | Gọi `POST /api/cart/items`. Backend kiểm tra `stock_quantity` trong DB $\rightarrow$ UPSERT vào `cart_items`. |
| **Mở trang Giỏ hàng** | Gửi danh sách `variant_id` lên `POST /api/products/variants/validate` để lấy giá và tồn kho mới nhất từ DB. | Gọi `GET /api/cart`. Backend Join `cart_items` với `product_variants` và `products` để trả về giá & tồn kho thời gian thực. |
| **Đổi số lượng / Xóa** | Cập nhật trực tiếp `LocalStorage`. | Gọi `PATCH /api/cart/items/:variantId` hoặc `DELETE`. Backend kiểm tra `quantity > 0` và `quantity <= stock_quantity`. |

*   **Cơ chế tự làm sạch (Cart Hygiene):** Khi mở giỏ hàng, nếu một biến thể trong giỏ vừa bị Admin tắt (`is_active = FALSE`) hoặc hết hàng (`stock_quantity = 0`), UI sẽ gắn nhãn đỏ **"Sản phẩm ngừng kinh doanh / Hết hàng"**, tự động bỏ tick chọn thanh toán và yêu cầu khách xóa khỏi giỏ trước khi sang bước Checkout.

---

## 5. Phân hệ 4: Đặt hàng, Khóa tồn kho & Thanh toán (Core Checkout Flows)

Đây là phân hệ nhạy cảm nhất về mặt tài chính và dữ liệu. Mọi thao tác đều phải đảm bảo **tính nguyên tử (Atomicity)** và **tính lũy đẳng (Idempotency)**.

### 5.1. Luồng Đặt hàng Thanh toán khi nhận hàng (`COD Checkout Flow`)

```mermaid
sequenceDiagram
    actor User as Customer
    participant FE as Frontend
    participant API as Backend API
    participant DB as PostgreSQL
    participant Mail as Email Service

    User->>FE: Chọn địa chỉ, chọn COD, bấm "Đặt hàng"
    FE->>FE: Vô hiệu hóa nút bấm (Chống Double-Click)
    FE->>API: POST /api/orders { address_id, payment_method: 'COD', note }
    API->>DB: BEGIN TRANSACTION
    API->>DB: Lấy toàn bộ cart_items của user & Join product_variants
    alt Giỏ hàng rỗng
        API->>DB: ROLLBACK
        API-->>FE: 400 Bad Request (Giỏ hàng trống)
    end
    loop Với từng item trong giỏ hàng
        API->>DB: UPDATE product_variants SET stock_quantity = stock_quantity - qty WHERE id = variant_id AND is_active = TRUE AND stock_quantity >= qty RETURNING sale_price, sku...
        alt rowCount == 0 (Hết hàng / Bị ẩn)
            API->>DB: ROLLBACK
            API-->>FE: 409 Conflict (Chi tiết SP không đủ tồn kho)
        end
    end
    API->>API: Tự tính subtotal, shipping_fee, total_amount từ sale_price của DB
    API->>DB: INSERT orders (status='PENDING', payment_status='UNPAID', address_snapshot)
    API->>DB: INSERT order_items (kèm snapshot tên, SKU, đơn giá)
    API->>DB: DELETE cart_items của user
    API->>DB: COMMIT TRANSACTION
    API-->>Mail: Gửi email xác nhận đơn hàng (Async - không chặn response)
    API-->>FE: 201 Created { order_code, total_amount }
    FE->>User: Chuyển trang "Đặt hàng thành công"
```

### 5.2. Luồng Đặt hàng Thanh toán Online & Webhook (`Online Payment Flow`)

```mermaid
sequenceDiagram
    actor User as Customer
    participant FE as Frontend
    participant API as Backend API
    participant DB as PostgreSQL
    participant PG as Payment Gateway (PayOS/VNPay)

    User->>FE: Chọn địa chỉ, chọn ONLINE, bấm "Thanh toán"
    FE->>API: POST /api/orders { address_id, payment_method: 'ONLINE', note }
    API->>DB: Transaction: Trừ tồn kho tạm giữ + Tạo Order (PENDING, UNPAID, expires_at = NOW + 15m) + Xóa Cart
    API->>PG: Gọi API tạo link thanh toán (order_code, total_amount, return_url, cancel_url)
    alt Lỗi gọi cổng thanh toán
        API->>DB: Transaction: Hủy đơn (CANCELLED) & Hoàn lại tồn kho
        API-->>FE: 502 Bad Gateway (Vui lòng thử lại sau)
    else Tạo link thành công
        API->>DB: INSERT payment_transactions (status='PENDING')
        API-->>FE: 201 Created { order_code, payment_url }
        FE->>User: Chuyển hướng sang trang thanh toán (payment_url)
    end

    User->>PG: Thực hiện chuyển khoản / Quét mã QR
    PG-->>User: Chuyển hướng về return_url (Chỉ dùng để hiển thị trạng thái chờ)

    par Xử lý bất đồng bộ qua Webhook (Nguồn sự thật duy nhất)
        PG->>API: POST /api/webhooks/payment (Payload + Signature)
        API->>API: 1. Xác thực chữ ký bảo mật (HMAC/Checksum)
        alt Sai chữ ký
            API-->>PG: 400 Invalid Signature
        end
        API->>DB: 2. Kiểm tra Idempotency (provider_tx_id đã xử lý thành công chưa?)
        alt Đã xử lý rồi
            API-->>PG: 200 OK (Bỏ qua không xử lý lại)
        else Chưa xử lý
            API->>DB: 3. Kiểm tra amount khớp với orders.total_amount và order_status == 'PENDING'
            API->>DB: Transaction: Cập nhật payment_transactions (SUCCESS + raw_payload) & orders (payment_status='PAID')
            API-->>PG: 200 OK
        end
    end
```

*   **Quy tắc bảo mật sống còn:**
    *   **Không bao giờ** tin tưởng `return_url` trên trình duyệt để cập nhật `payment_status = 'PAID'`, vì người dùng có thể tự sửa URL hoặc tắt trình duyệt ngay sau khi chuyển khoản. Chỉ cập nhật trạng thái thanh toán thông qua **Webhook** (hoặc API đối soát chủ động từ Server-to-Server).
    *   **Xử lý tình huống biên (Thanh toán muộn):** Nếu khách chuyển khoản đúng phút thứ 16 (sau khi Cronjob vừa hủy đơn và hoàn kho), Webhook về sẽ thấy `order_status === 'CANCELLED'`. Lúc này Backend **vẫn lưu** `payment_transactions` với `raw_webhook_payload` và gắn cờ cảnh báo cho Admin xử lý hoàn tiền thủ công thay vì tự động đổi lại trạng thái đơn.

### 5.3. Luồng Tự động Hủy đơn Quá hạn (`Expiration Cronjob Flow`)
*   **Tần suất chạy:** Mỗi 2 phút (hoặc 5 phút).
*   **Quy trình:**
    1.  Truy vấn bảng `orders` tận dụng Partial Index:
        `SELECT id FROM orders WHERE payment_method = 'ONLINE' AND payment_status = 'UNPAID' AND order_status = 'PENDING' AND expires_at < NOW() LIMIT 50`
    2.  Với từng `order_id`, mở 1 Transaction riêng lẻ (để 1 đơn lỗi không làm ảnh hưởng các đơn khác):
        *   Chạy `UPDATE orders SET order_status = 'CANCELLED', cancel_reason = 'Quá hạn thanh toán Online' WHERE id = $1 AND order_status = 'PENDING' AND payment_status = 'UNPAID' RETURNING id`.
        *   Chỉ khi `rowCount === 1`, lấy danh sách `order_items` và cộng hoàn `stock_quantity` vào `product_variants`.
        *   `COMMIT`.

---

## 6. Phân hệ 5: Vòng đời Đơn hàng & Chuyển đổi Trạng thái

### 6.1. Ma trận Chuyển đổi Trạng thái Hợp lệ (Strict State Machine)
Mọi API thay đổi trạng thái đơn hàng **bắt buộc** phải đối chiếu với ma trận này ở tầng Service. Bất kỳ chuyển đổi nào nằm ngoài bảng đều trả về `400 Bad Request`.

| Trạng thái hiện tại | Trạng thái đích | Tác nhân được phép | Tác động phụ (Side Effects) trong cùng Transaction |
| :--- | :--- | :--- | :--- |
| `PENDING` | `CONFIRMED` | Admin | Không đổi kho (đã trừ lúc đặt). Nếu là đơn Online, cảnh báo Admin nếu `payment_status` vẫn là `UNPAID`. |
| `PENDING` | `CANCELLED` | Customer (chính chủ) / Admin / Cronjob | **Cộng hoàn tồn kho** cho toàn bộ `order_items`. Ghi nhận `cancel_reason`. |
| `CONFIRMED` | `SHIPPING` | Admin | Không đổi kho. Ghi nhận thời điểm bàn giao vận chuyển. |
| `CONFIRMED` | `CANCELLED` | Admin | **Cộng hoàn tồn kho**. Nếu `payment_status == 'PAID'`, đánh dấu cần hoàn tiền (`REFUNDED` sau khi Admin hoàn). |
| `SHIPPING` | `DELIVERED` | Admin | Nếu `payment_method == 'COD'` $\rightarrow$ Tự động cập nhật `payment_status = 'PAID'`. |
| `SHIPPING` | `RETURNED` | Admin | **Cộng hoàn tồn kho** khi hàng hoàn về tới kho. |
| `DELIVERED`, `CANCELLED`, `RETURNED` | *(Không có)* | *(Không ai)* | **Trạng thái cuối (Final State).** Khóa vĩnh viễn việc đổi `order_status`. |

### 6.2. Luồng Khách hàng Tự hủy Đơn (`Customer Cancel Flow`)
1.  **Client:** Khách bấm nút "Hủy đơn hàng" và nhập/chọn lý do $\rightarrow$ `POST /api/orders/:id/cancel`.
2.  **Service & DB:**
    *   Xác minh đơn hàng thuộc về `user_id` đang đăng nhập.
    *   Mở Transaction: Chạy `UPDATE orders SET order_status = 'CANCELLED', cancel_reason = $1 WHERE id = $2 AND user_id = $3 AND order_status = 'PENDING' RETURNING id`.
    *   Nếu `rowCount === 0` $\rightarrow$ `ROLLBACK` và báo lỗi *"Đơn hàng đã được xác nhận hoặc đã hủy trước đó, không thể hủy"*.
    *   Nếu `rowCount === 1` $\rightarrow$ Cộng hoàn tồn kho vào `product_variants` $\rightarrow$ `COMMIT`.

---

## 7. Phân hệ 6: Luồng Quản trị Hệ thống (`Admin Operations Flows`)

### 7.1. Luồng Tạo Sản phẩm, Upload Ảnh & Biến thể
Để tránh việc gửi file ảnh dung lượng lớn làm nghẽn Backend Server, áp dụng luồng **Upload tách biệt**:

1.  **Bước 1 (Upload Ảnh trước):**
    *   Khi Admin chọn ảnh trên Form, Frontend gọi API lấy chữ ký upload (Presigned URL của R2 hoặc Signed Upload của Cloudinary) hoặc gửi file qua `POST /api/admin/upload`.
    *   Cloud Storage trả về danh sách `image_url`.
2.  **Bước 2 (Lưu Sản phẩm & Biến thể):**
    *   Admin điền thông tin chung, bảng thông số `specifications`, danh sách biến thể `variants` (mỗi biến thể có `sku`, `color`, `configuration`, `original_price`, `sale_price`, `stock_quantity`) và bấm "Lưu".
    *   Frontend gửi JSON payload lên `POST /api/admin/products`.
3.  **Bước 3 (Validate & Transaction tại Backend):**
    *   Kiểm tra: `sale_price <= original_price`, `stock_quantity >= 0`, không trùng lặp `(color, configuration)` trong cùng request, `slug` và các `sku` chưa tồn tại trong DB.
    *   Mở Transaction: `INSERT products` $\rightarrow$ `INSERT product_variants` $\rightarrow$ `INSERT product_images` $\rightarrow$ `COMMIT`.

### 7.2. Luồng Xóa mềm Sản phẩm / Biến thể (`Soft Delete Flow`)
*   Khi Admin bấm "Ẩn/Xóa" sản phẩm hoặc biến thể:
    *   **Không bao giờ** chạy lệnh `DELETE FROM products` hoặc `DELETE FROM product_variants`.
    *   Chạy `UPDATE products SET is_active = FALSE` (hoặc `product_variants SET is_active = FALSE`).
*   **Tác động dây chuyền tự động:**
    *   **Storefront:** Sản phẩm lập tức biến mất khỏi Trang chủ, Danh mục, Tìm kiếm và trả về `404` khi vào link trực tiếp.
    *   **Giỏ hàng:** Không cần quét xóa ngay; khi khách mở giỏ hàng hoặc bấm Checkout, cơ chế kiểm tra `is_active = TRUE` sẽ tự động chặn và thông báo sản phẩm đã ngừng kinh doanh.
    *   **Đơn hàng cũ:** Không bị ảnh hưởng nhờ các cột snapshot trong `order_items`.

---

## 8. Ma trận Xử lý Ngoại lệ & Tình huống Biên (Edge Cases Matrix)

| Tình huống biên (Edge Case) | Rủi ro nếu không xử lý | Cơ chế ngăn chặn chặt chẽ trong techSale |
| :--- | :--- | :--- |
| **2 khách cùng mua chiếc máy cuối cùng (Race Condition)** | Tồn kho bị âm (`-1`), bán quá số lượng thực tế | Dùng `UPDATE ... WHERE stock_quantity >= qty` trong Transaction + Ràng buộc `CHECK (stock_quantity >= 0)` tại DB. Người đến sau nhận lỗi `409 Conflict`. |
| **Khách bấm nút "Đặt hàng" liên tục 2–3 lần (Double Submit)** | Tạo ra 2–3 đơn hàng trùng nhau | Vô hiệu hóa nút ở FE ngay khi bấm + Xóa `cart_items` trong Transaction (request thứ 2 sẽ thấy giỏ hàng trống và bị từ chối). |
| **Admin vừa đổi giá SP khi khách đang ở trang Checkout** | Khách thanh toán theo giá cũ hiển thị trên màn hình | Backend **luôn** tính lại `total_amount` từ `sale_price` trong DB. (Tùy chọn nâng cao: FE gửi kèm `expected_total`, nếu lệch với DB thì báo lỗi để khách xác nhận lại giá mới). |
| **Cổng thanh toán gửi cùng 1 Webhook nhiều lần** | Gửi trùng email xác nhận hoặc chạy lại logic cập nhật | Kiểm tra `UNIQUE (provider_tx_id)` trong bảng `payment_transactions` và kiểm tra `payment_status != 'PAID'` trước khi cập nhật. |
| **Admin và Khách cùng bấm hủy 1 đơn hàng cùng lúc** | Cộng hoàn tồn kho 2 lần (sai lệch tồn kho tăng ảo) | Dùng điều kiện nguyên tử `WHERE id = $1 AND order_status = 'PENDING'`. Chỉ 1 request có `rowCount = 1` mới được phép chạy lệnh cộng kho. |
| **Khách hủy đơn COD sau khi Admin vừa bấm Xác nhận** | Khách vẫn hủy được đơn đã đóng gói | Kiểm tra `order_status = 'PENDING'` ngay trong câu lệnh `UPDATE` của API hủy đơn; trả về lỗi nếu trạng thái đã đổi sang `CONFIRMED`. |