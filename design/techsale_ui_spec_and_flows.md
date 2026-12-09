# TÀI LIỆU ĐẶC TẢ GIAO DIỆN & LUỒNG MÀN HÌNH (UI SPEC & SCREEN FLOWS)

## Dự án: Nền tảng Thương mại Điện tử Thiết bị Điện tử — techSale

| Thuộc tính | Chi tiết |
| :--- | :--- |
| **Tên dự án** | techSale (Electronics E-Commerce Platform) |
| **Phiên bản** | v1.0 (MVP UI/UX Specification) |
| **Nền tảng mục tiêu** | Responsive Web (Desktop-first cho Admin, Mobile + Desktop tối ưu cho Storefront) |
| **UI Stack** | Next.js (App Router), Tailwind CSS, `shadcn/ui`, Lucide Icons, `nuqs`, Recharts |
| **Tài liệu tham chiếu** | `techsale_prd.md`, `techsale_application_flows.md`, `DESIGN.md` |

---

## 1. Sơ đồ Điều hướng Tổng thể (Site Map & Route Architecture)

Giao diện **techSale** được chia làm 3 phân khu chính khớp trực tiếp với cấu trúc Route Group của Next.js App Router: **Storefront** (công khai), **Customer Portal** (yêu cầu đăng nhập) và **Admin Dashboard** (yêu cầu quyền `ADMIN`).

```mermaid
flowchart TD
    Home["/ (Trang chủ Storefront)"] --> Cat["/danh-muc/[slug] (Danh mục & Bộ lọc)"]
    Home --> Search["/tim-kiem?q=... (Kết quả Tìm kiếm)"]
    Home --> PDP["/san-pham/[slug] (Chi tiết Sản phẩm)"]
    Cat --> PDP
    Search --> PDP

    PDP -->|"Mở nhanh"| CartDrawer["Cart Drawer (Sheet trượt phải)"]
    CartDrawer --> CartPage["/gio-hang (Trang Giỏ hàng chi tiết)"]
    CartPage -->|"Đã đăng nhập"| Checkout["/thanh-toan (Checkout)"]
    CartPage -->|"Chưa đăng nhập"| Login["/dang-nhap?callbackUrl=/thanh-toan"]

    Login <--> Register["/dang-ky"]
    Login -->|"Đăng nhập + Merge Cart"| Checkout

    Checkout -->|"COD"| OrderSuccess["/dat-hang-thanh-cong/[orderCode]"]
    Checkout -->|"ONLINE"| PayGateway["Cổng thanh toán (PayOS/VNPay)"]
    PayGateway -->|"Return URL"| PayResult["/thanh-toan/ket-qua"]
    PayResult --> OrderSuccess

    Home --> Account["/tai-khoan (Cổng Khách hàng)"]
    Account --> Profile["/tai-khoan/ho-so"]
    Account --> Addresses["/tai-khoan/dia-chi"]
    Account --> Orders["/tai-khoan/don-hang"]
    Orders --> OrderDetail["/tai-khoan/don-hang/[id]"]

    AdminRoot["/admin (Admin Dashboard)"] --> AdminCat["/admin/danh-muc & /admin/thuong-hieu"]
    AdminRoot --> AdminProd["/admin/san-pham (Danh sách SP)"]
    AdminProd --> AdminProdForm["/admin/san-pham/moi & /[id] (Form SP + SKU)"]
    AdminRoot --> AdminOrders["/admin/don-hang (Danh sách Đơn)"]
    AdminOrders --> AdminOrderDetail["/admin/don-hang/[id] (Xử lý Đơn & Webhook)"]
```

---

## 2. Thành phần Giao diện Dùng chung (Global Layouts)

### 2.1. Storefront Layout (`(storefront)`)
* **Top Header (Sticky, chiều cao `64px`):**
  * **Trái:** Logo **techSale** + Nút mở menu Danh mục nhanh (Dropdown trên Desktop, Sheet trượt trái trên Mobile).
  * **Giữa:** **Thanh tìm kiếm toàn cục (Global Search Bar)** — có debounce `300ms`; khi gõ $\ge 2$ ký tự hiển thị Popover gợi ý tối đa 5 sản phẩm (Ảnh nhỏ + Tên + Giá bán thấp nhất) và nút *"Xem tất cả kết quả cho..."*.
  * **Phải:**
    * Nút **Giỏ hàng** kèm Badge đếm tổng số lượng item (bấm vào mở **Cart Drawer** trượt từ phải sang).
    * Nút **Tài khoản**: Nếu là Guest $\rightarrow$ Nút *"Đăng nhập"*. Nếu đã đăng nhập $\rightarrow$ Avatar viết tắt tên + Dropdown (*Hồ sơ, Đơn hàng của tôi, Sổ địa chỉ, Vào trang Quản trị [chỉ hiện nếu là ADMIN], Đăng xuất*).
* **Footer (Tối giản cho MVP):** 3 cột gọn gàng: Giới thiệu ngắn techSale, Liên kết Danh mục chính, Thông tin liên hệ & Chính sách mua hàng cơ bản.

### 2.2. Admin Layout (`/admin/*`)
* **Sidebar cố định bên trái (rộng `240px` trên Desktop, Drawer trên Mobile):** Logo techSale Admin + Menu điều hướng có trạng thái Active rõ ràng (*Tổng quan, Đơn hàng [kèm badge số đơn PENDING], Sản phẩm, Danh mục, Thương hiệu*) + Nút *"Về cửa hàng"* ở chân sidebar.
* **Topbar (cao `56px`):** Breadcrumb hiển thị vị trí trang hiện tại + Thông tin tài khoản Admin + Nút Đăng xuất.

---

## 3. Đặc tả Chi tiết Từng Màn hình — Storefront (Khách hàng)

### Trang 1: Trang chủ (`/`)
* **Mục tiêu:** Điều hướng nhanh khách hàng tới nhóm sản phẩm cần mua và tạo niềm tin về cửa hàng công nghệ uy tín.
* **Cấu trúc các khối (từ trên xuống dưới):**
  1. **Hero Banner Section:** Banner chính giới thiệu sản phẩm/ưu đãi nổi bật (1 ảnh lớn sắc nét + tiêu đề + mô tả ngắn + nút CTA *"Khám phá ngay"*). Trên Desktop có thể chia 2/3 Banner chính + 1/3 2 thẻ sản phẩm tiêu điểm bên cạnh.
  2. **Thanh Danh mục Nhanh (Quick Categories):** Hàng ngang gồm các thẻ danh mục gốc (*Laptop, Điện thoại, Máy tính bảng, Phụ kiện*) có icon/ảnh đại diện sắc nét.
  3. **Khu vực "Sản phẩm Nổi bật" (`is_featured = TRUE`):** Lưới 4 cột trên Desktop (2 cột trên Mobile), hiển thị tối đa 8 thẻ sản phẩm kèm nút *"Xem tất cả"*.
  4. **Khu vực "Sản phẩm Mới ra mắt":** Sắp xếp theo `created_at DESC`, lưới 4 cột.
  5. **Thanh Cam kết (Trust Bar):** 4 ô ngang gọn gàng (*Hàng chính hãng 100%, Bảo hành minh bạch, Giao hàng toàn quốc, Thanh toán linh hoạt COD & VietQR*).
* **Luồng tương tác:** Bấm danh mục $\rightarrow$ `/danh-muc/[slug]`; Bấm thẻ sản phẩm $\rightarrow$ `/san-pham/[slug]`.

### Trang 2: Danh mục & Kết quả Tìm kiếm (`/danh-muc/[slug]` & `/tim-kiem`)
* **Mục tiêu:** Giúp khách hàng thu hẹp đúng cấu hình và tầm giá thiết bị điện tử cần tìm.
* **Cấu trúc giao diện (2 cột trên Desktop: Sidebar `260px` + Grid nội dung):**
  * **Header khu vực:** Breadcrumb (*Trang chủ / Laptop / Laptop Gaming*) + Tiêu đề danh mục + Tổng số sản phẩm tìm thấy.
  * **Sidebar Bộ lọc (Desktop) / Nút "Bộ lọc" mở Sheet (Mobile):**
    * *Thương hiệu:* Danh sách Checkbox (Apple, Dell, Asus, Samsung...).
    * *Khoảng giá:* Các nút chọn nhanh (Dưới 10 triệu, 10 – 20 triệu, 20 – 30 triệu, Trên 30 triệu) + 2 ô nhập tay Giá từ – Giá đến.
    * *Tình trạng kho:* Switch *"Chỉ hiển thị sản phẩm còn hàng"*.
  * **Thanh công cụ phía trên Grid (Toolbar):**
    * Trái: Các **Filter Chips** đang áp dụng (VD: `Apple ×`, `10tr - 20tr ×`) + nút *"Xóa tất cả bộ lọc"*.
    * Phải: Select sắp xếp (*Mới nhất, Giá tăng dần, Giá giảm dần*).
  * **Lưới sản phẩm & Phân trang:** Grid 3–4 cột hiển thị **Product Card** (xem quy chuẩn trong `DESIGN.md`). Khi đang tải dữ liệu lọc, hiển thị Skeleton Card thay vì làm trắng trang.
* **Luồng tương tác:** Mọi thao tác tick bộ lọc, đổi sắp xếp hoặc chuyển trang đều cập nhật trực tiếp lên **URL Query Params** (qua `nuqs`), tự động reset `page=1` khi đổi điều kiện lọc. Nếu không có sản phẩm khớp $\rightarrow$ Hiển thị Empty State kèm nút *"Đặt lại bộ lọc"*.

### Trang 3: Chi tiết Sản phẩm (`/san-pham/[slug]` — PDP)
* **Mục tiêu:** Cung cấp đầy đủ hình ảnh, thông số và cho phép chọn đúng biến thể SKU để thêm vào giỏ.
* **Phần trên (Above the fold — Chia 2 cột tỷ lệ `50% / 50%` trên Desktop):**
  * **Cột trái — Thư viện Ảnh (Media Gallery):**
    * Ảnh lớn chính (tỷ lệ `1:1` hoặc `4:3`, nền sáng sạch sẽ).
    * Dải ảnh thu nhỏ (Thumbnails) cuộn ngang bên dưới để chuyển ảnh. Khi khách đổi biến thể màu sắc, ảnh chính tự động nhảy tới ảnh gắn với `variant_id` đó (nếu có).
  * **Cột phải — Thông tin & Chọn Biến thể (Buy Box):**
    * Tên Thương hiệu (badge nhỏ) + Tên sản phẩm (`H1`) + Mã `SKU` đang chọn (cập nhật động).
    * **Khối Giá:** `sale_price` cỡ lớn nổi bật + `original_price` gạch ngang + Badge `-%` (nếu có giảm giá).
    * **Trạng thái kho:** Badge xanh *"Còn hàng (X sản phẩm)"* hoặc Badge xám/đỏ *"Tạm hết hàng"*.
    * **Bộ chọn Biến thể (Variant Selectors):**
      * Nhóm 1 — *Cấu hình (`configuration`)*: Các nút Pill (VD: `16GB / 256GB`, `16GB / 512GB`). Ẩn nhóm này nếu sản phẩm không có cấu hình (VD: chuột/tai nghe).
      * Nhóm 2 — *Màu sắc (`color`)*: Các nút Pill kèm chấm màu minh họa (nếu có). Tổ hợp không tồn tại bị làm mờ; tổ hợp tồn tại nhưng hết hàng vẫn hiển thị trạng thái mờ kèm gạch chéo.
    * **Bộ chọn Số lượng:** Nút `-` / `+` bị chặn trên ở đúng `stock_quantity` của biến thể đang chọn.
    * **Cụm nút Hành động (CTA):**
      * Nút chính (Primary): **"Thêm vào giỏ hàng"**.
      * Nút phụ (Outline/Secondary): **"Mua ngay"** (thêm vào giỏ và đi thẳng tới `/thanh-toan` hoặc `/gio-hang`).
      * *(Nếu biến thể có `stock_quantity === 0`: Vô hiệu hóa cả 2 nút và đổi nhãn thành "Tạm hết hàng").*
* **Phần dưới (Below the fold — Chia 2 cột `60% / 40%` trên Desktop):**
  * **Cột trái — Mô tả chi tiết:** Nội dung bài viết giới thiệu sản phẩm (mặc định thu gọn ở chiều cao `500px` kèm nút *"Xem thêm nội dung"* để trang không bị quá dài).
  * **Cột phải (Sticky) — Bảng Thông số Kỹ thuật (`specifications`):** Bảng Key-Value 2 cột rõ ràng, dễ quét mắt (CPU, RAM, Màn hình, Pin, Trọng lượng...).

### Trang 4: Giỏ hàng (`/gio-hang` & Cart Drawer)
* **Cart Drawer (Xem nhanh):** Trượt từ phải khi bấm icon Giỏ hàng hoặc sau khi bấm *"Thêm vào giỏ"*. Hiển thị danh sách gọn, tổng tạm tính, nút *"Xem giỏ hàng"* và *"Tiến hành thanh toán"*.
* **Trang Giỏ hàng chi tiết (`/gio-hang`):**
  * **Cột trái (Danh sách sản phẩm):** Mỗi dòng gồm Ảnh, Tên sản phẩm, Nhãn biến thể (`16GB / 256GB - Bạc`), Đơn giá thực tế từ DB, Bộ tăng giảm số lượng, Thành tiền và nút Xóa.
  * **Cơ chế Cart Hygiene (Hiển thị cảnh báo):**
    * Nếu sản phẩm vừa hết hàng hoặc ngừng kinh doanh (`is_active = FALSE`), dòng đó có nền đỏ nhạt kèm nhãn *"Sản phẩm đã hết hàng / ngừng kinh doanh"* và nút *"Xóa khỏi giỏ"*. Nút *"Tiến hành thanh toán"* bị khóa cho tới khi loại bỏ các mục lỗi.
  * **Cột phải (Tóm tắt đơn hàng — Sticky):** Tạm tính, Phí vận chuyển dự kiến, Tổng cộng + Nút **"Tiến hành thanh toán"**.
* **Luồng điều hướng:**
  * Nếu đã đăng nhập $\rightarrow$ Chuyển `/thanh-toan`.
  * Nếu là Guest $\rightarrow$ Chuyển `/dang-nhap?callbackUrl=/thanh-toan` (sau khi đăng nhập tự động chạy luồng Merge Cart).

### Trang 5: Thanh toán (`/thanh-toan`)
* **Mục tiêu:** Giảm tối đa ma sát thao tác, tập trung hoàn tất đơn hàng (Ẩn thanh tìm kiếm & menu thừa trên Header để tránh phân tâm).
* **Bố cục 2 cột (`60% / 40%`):**
  * **Cột trái:**
    * *Khối 1 — Thông tin giao hàng:* Danh sách Radio Card các địa chỉ đã lưu (địa chỉ mặc định được chọn sẵn) + Nút *"+ Thêm địa chỉ mới"* (mở Form inline hoặc Modal). Nếu chưa có địa chỉ nào, hiển thị luôn Form nhập địa chỉ.
    * *Khối 2 — Ghi chú giao hàng:* Ô Textarea tùy chọn (*VD: Giao giờ hành chính, gọi trước khi giao*).
    * *Khối 3 — Phương thức thanh toán:* 2 Radio Card lớn rõ ràng:
      1. **Thanh toán khi nhận hàng (COD):** Mô tả ngắn *"Thanh toán tiền mặt khi kiểm tra và nhận máy"*.
      2. **Thanh toán Online (VietQR / Cổng thanh toán):** Mô tả ngắn *"Chuyển khoản nhanh qua mã QR, tự động xác nhận đơn"*.
  * **Cột phải (Sticky Order Summary):** Danh sách rút gọn các máy đang mua (Ảnh nhỏ, Tên + Biến thể, `xSL`, Thành tiền), Tạm tính, Phí vận chuyển, **Tổng thanh toán** nổi bật + Nút **"Xác nhận Đặt hàng"** (hoặc *"Tiếp tục thanh toán Online"*).
* **Luồng xử lý UI quan trọng:**
  * Bấm nút đặt hàng $\rightarrow$ Lập tức chuyển trạng thái nút sang `Loading` & `Disabled` (chống Double-click).
  * Nếu Backend trả lỗi `409 Conflict` (vừa hết hàng) $\rightarrow$ Hiển thị Alert/Dialog nêu rõ sản phẩm không đủ kho kèm nút *"Quay lại giỏ hàng để điều chỉnh"*.

### Trang 6: Kết quả Đặt hàng (`/dat-hang-thanh-cong/[orderCode]` & `/thanh-toan/ket-qua`)
* **Trường hợp COD:** Hiển thị Icon Check xanh, Mã đơn hàng (`TS-...`), tóm tắt địa chỉ nhận hàng, tổng tiền cần chuẩn bị + 2 nút: *"Xem chi tiết đơn hàng"* và *"Tiếp tục mua sắm"*.
* **Trường hợp Online Return URL (`/thanh-toan/ket-qua`):**
  * Vì trạng thái thanh toán chỉ chốt qua Webhook, trang này thực hiện **Polling nhẹ** `GET /api/orders/:code/status` (mỗi 2–3 giây, tối đa 15 giây) kèm trạng thái *"Đang xác nhận giao dịch thanh toán..."*.
  * Khi `payment_status === 'PAID'` $\rightarrow$ Hiển thị thành công.
  * Nếu quá thời gian chờ mà vẫn `UNPAID` $\rightarrow$ Hiển thị trạng thái *"Đơn hàng đang chờ xác nhận thanh toán"* kèm nút kiểm tra lại trong trang Lịch sử đơn hàng (tránh báo lỗi oan nếu Webhook đến chậm vài giây).

---

## 4. Đặc tả Màn hình Xác thực & Cổng Khách hàng

### Trang 7: Đăng nhập (`/dang-nhap`) & Đăng ký (`/dang-ky`)
* **Bố cục:** Card đặt giữa màn hình (`max-w-md`), phía trên là Logo techSale, gọn gàng không rườm rà.
* **Trường dữ liệu:**
  * Đăng nhập: Email, Mật khẩu (có nút ẩn/hiện mật khẩu), nút *"Đăng nhập"*, link sang *"Chưa có tài khoản? Đăng ký"*.
  * Đăng ký: Họ và tên, Email, Mật khẩu ($\ge 8$ ký tự), Xác nhận mật khẩu.
* **Luồng sau đăng nhập:** Tự động kiểm tra `LocalStorage` có `guest_cart` không $\rightarrow$ Gọi `POST /api/cart/merge` $\rightarrow$ Nếu có `warnings` (điều chỉnh số lượng theo tồn kho), hiện Toast thông báo $\rightarrow$ Điều hướng về `callbackUrl` (hoặc `/`).

### Trang 8 & 9: Cổng Tài khoản Khách hàng (`/tai-khoan/*`)
Sử dụng layout chung: Menu dọc bên trái (`Hồ sơ cá nhân`, `Sổ địa chỉ`, `Đơn hàng của tôi`) + Nội dung bên phải.
* **Hồ sơ cá nhân (`/tai-khoan/ho-so`):** Xem Email (không cho sửa ở MVP), cập nhật Họ tên và Số điện thoại.
* **Sổ địa chỉ (`/tai-khoan/dia-chi`):** Danh sách thẻ địa chỉ (có Badge *"Mặc định"*), các nút *Sửa*, *Xóa*, *Đặt làm mặc định* và nút *"+ Thêm địa chỉ mới"* (mở Dialog).
* **Lịch sử Đơn hàng (`/tai-khoan/don-hang`):**
  * Thanh Tabs lọc theo trạng thái: *Tất cả, Chờ xác nhận, Đã xác nhận, Đang giao, Đã giao, Đã hủy*.
  * Danh sách thẻ đơn hàng: Mã đơn, Ngày đặt, Trạng thái đơn + Trạng thái thanh toán (Badge màu), 1–2 sản phẩm đại diện, Tổng tiền và nút *"Xem chi tiết"*.
* **Chi tiết Đơn hàng (`/tai-khoan/don-hang/[id]`):**
  * **Thanh tiến trình (Order Stepper):** `Chờ xác nhận` $\rightarrow$ `Đã xác nhận` $\rightarrow$ `Đang giao` $\rightarrow$ `Hoàn thành` (hoặc hiển thị trạng thái `Đã hủy / Hoàn hàng` kèm lý do).
  * Thông tin địa chỉ nhận hàng (từ `shipping_address_snapshot`) và phương thức thanh toán.
  * Bảng chi tiết sản phẩm đã mua (giá snapshot).
  * **Nút "Hủy đơn hàng":** **Chỉ hiển thị** khi `order_status === 'PENDING'`. Bấm vào mở Dialog yêu cầu nhập/chọn lý do hủy và xác nhận.

---

## 5. Đặc tả Màn hình Quản trị (`/admin/*`)

### Trang 10: Admin Dashboard (`/admin`)
* **Hàng 1 — 4 Thẻ KPI (Metric Cards):**
  1. **Tổng doanh thu** (có Select chọn nhanh: *Hôm nay / 7 ngày qua / Tháng này*).
  2. **Đơn hàng chờ xử lý** (`PENDING`) — bấm vào đi thẳng tới `/admin/don-hang?status=PENDING`.
  3. **Sản phẩm đang kinh doanh** (`is_active = TRUE`).
  4. **Biến thể sắp hết hàng** (`stock_quantity <= 5`).
* **Hàng 2 — Biểu đồ & Danh sách Hành động nhanh (2 cột):**
  * Trái (`60%`): **Biểu đồ Doanh thu theo ngày** (Area/Bar Chart bằng `Recharts`).
  * Phải (`40%`): **Bảng Cảnh báo Tồn kho thấp** (Mã SKU, Tên sản phẩm + Biến thể, Tồn kho còn lại, nút *"Nhập kho nhanh"* dẫn tới trang sửa sản phẩm).
* **Hàng 3:** Bảng 5 đơn hàng mới nhất cần xử lý.

### Trang 11: Quản lý Danh mục (`/admin/danh-muc`) & Thương hiệu (`/admin/thuong-hieu`)
* Bảng danh sách (`shadcn/ui DataTable`) hiển thị tên, slug, thứ tự hiển thị, trạng thái `is_active` (Switch bật/tắt nhanh) và nút Sửa.
* Nút *"+ Thêm mới"* mở **Dialog Form** (tự động sinh `slug` khi gõ tên, cho phép chỉnh sửa slug trước khi lưu).

### Trang 12: Quản lý Sản phẩm & Biến thể (`/admin/san-pham`)
* **Trang Danh sách (`/admin/san-pham`):**
  * Thanh lọc: Ô tìm kiếm (tên/SKU), lọc theo Danh mục, lọc theo Thương hiệu, trạng thái Ẩn/Hiện.
  * Bảng hiển thị: Ảnh đại diện, Tên sản phẩm, Danh mục/Hãng, Khoảng giá (từ min đến max của các SKU), Tổng tồn kho, Trạng thái (Switch Soft Delete `is_active`), Nút Sửa.
* **Trang Tạo / Sửa Sản phẩm (`/admin/san-pham/moi` & `/admin/san-pham/[id]`):**
  Thiết kế dạng trang Form chia 4 thẻ (Card Sections) rõ ràng để Admin nhập liệu không bị rối:
  1. **Card 1 — Thông tin chung:** Tên sản phẩm, Slug (auto-gen), Danh mục, Thương hiệu, Mô tả ngắn, Bài viết mô tả chi tiết, Switch *"Sản phẩm nổi bật"*.
  2. **Card 2 — Thư viện Ảnh (Direct Upload Cloudflare R2):** Vùng kéo thả upload nhiều ảnh; hiển thị tiến trình tải từng ảnh; cho phép chọn 1 ảnh làm **Ảnh đại diện chính (`is_primary`)**, gắn ảnh với biến thể (nếu cần) và xóa ảnh.
  3. **Card 3 — Bảng Thông số Kỹ thuật (`specifications`):** Danh sách động các dòng gồm 2 ô `[Tên thông số]` (VD: CPU) và `[Giá trị]` (VD: Apple M3) + Nút *"+ Thêm dòng thông số"* và nút xóa dòng.
  4. **Card 4 — Bảng Quản lý Biến thể (SKU Matrix):**
     * Bảng cho phép thêm/chỉnh sửa trực tiếp nhiều dòng biến thể: `Mã SKU`, `Cấu hình`, `Màu sắc`, `Giá niêm yết`, `Giá bán`, `Tồn kho`, `Trạng thái (Active)`.
     * Validate trực quan tại chỗ: Báo lỗi đỏ ngay dưới ô nếu `Giá bán > Giá niêm yết`, `Tồn kho < 0` hoặc trùng tổ hợp `(Màu sắc, Cấu hình)`.
  * **Thanh Lưu cố định phía dưới (Sticky Action Bar):** Nút *"Hủy"* và nút *"Lưu sản phẩm"*.

### Trang 13: Quản lý Đơn hàng (`/admin/don-hang` & `/admin/don-hang/[id]`)
* **Trang Danh sách (`/admin/don-hang`):**
  * Tabs lọc nhanh theo `order_status` + Ô tìm kiếm theo `order_code` hoặc SĐT khách hàng.
  * Bảng hiển thị: Mã đơn, Ngày đặt, Khách hàng (Tên + SĐT), Tổng tiền, Phương thức & Trạng thái thanh toán, Trạng thái đơn hàng, nút *"Chi tiết"*.
* **Trang Chi tiết & Xử lý Đơn hàng (`/admin/don-hang/[id]`):**
  * **Cột trái (`65%`):**
    * Danh sách sản phẩm trong đơn (Snapshot tên, SKU, đơn giá, số lượng, thành tiền) + Tổng kết tiền.
    * **Khối Lịch sử Giao dịch & Webhook (`payment_transactions`):** Hiển thị mã giao dịch cổng thanh toán, trạng thái, thời gian và nút *"Xem JSON Webhook"* (mở Modal xem `raw_webhook_payload` để Admin dễ đối soát khi có sự cố).
  * **Cột phải (`35%` — Khối Hành động State Machine):**
    * Hiển thị rõ trạng thái hiện tại và **chỉ hiển thị đúng các nút chuyển trạng thái hợp lệ** theo ma trận nghiệp vụ:
      * Đang `PENDING`: Hiện nút **[Xác nhận đơn]** (nếu đơn Online đang `UNPAID`, bật hộp thoại cảnh báo trước khi xác nhận) và nút **[Hủy đơn]** (yêu cầu nhập lý do, tự động hoàn kho).
      * Đang `CONFIRMED`: Hiện nút **[Bàn giao vận chuyển]** và nút **[Hủy đơn]**.
      * Đang `SHIPPING`: Hiện nút **[Hoàn thành giao hàng]** (ghi chú rõ *"Tự động đánh dấu Đã thanh toán với đơn COD"*) và nút **[Giao thất bại / Hoàn hàng]**.
      * Đang `DELIVERED` / `CANCELLED` / `RETURNED`: Ẩn toàn bộ nút chuyển đổi, hiển thị nhãn *"Đơn hàng đã kết thúc"*.
    * Thẻ thông tin khách hàng & Địa chỉ giao hàng snapshot.

---

## 6. Quy chuẩn Responsive (Desktop vs. Mobile)

| Màn hình / Thành phần | Desktop ($\ge 1024\text{px}$) | Mobile ($< 768\text{px}$) |
| :--- | :--- | :--- |
| **Header Storefront** | Thanh tìm kiếm nằm giữa Header | Thanh tìm kiếm rớt xuống hàng 2 full-width hoặc mở qua icon kính lúp |
| **Lưới Sản phẩm** | 4 cột (Trang chủ), 3–4 cột (Danh mục) | 2 cột chặt chẽ (khoảng cách `12px`), tối ưu lướt ngón tay |
| **Bộ lọc Danh mục** | Sidebar cố định bên trái `260px` | Nút *"Bộ lọc"* trên thanh Toolbar, bấm mở Drawer/Sheet toàn màn hình |
| **Chi tiết Sản phẩm (PDP)** | 2 cột (Ảnh trái — Buy Box phải) | 1 cột dọc + **Sticky Bottom Bar** cố định nút *"Thêm vào giỏ"* & Giá ở mép dưới màn hình |
| **Trang Checkout** | 2 cột (Form trái — Tóm tắt phải) | 1 cột dọc (Khối Tóm tắt đơn hàng có thể thu gọn/mở rộng ở trên cùng) |
| **Bảng Admin (DataTable)** | Hiển thị đầy đủ các cột | Bọc trong container cuộn ngang (`overflow-x-auto`) giữ nguyên cột mã/tên dễ đọc |