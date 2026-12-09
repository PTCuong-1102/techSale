# TÀI LIỆU YÊU CẦU SẢN PHẨM (PRD)
## Dự án: Nền tảng Thương mại Điện tử Thiết bị Điện tử — techSale

| Thuộc tính | Chi tiết |
| :--- | :--- |
| **Tên dự án** | techSale (Electronics E-Commerce Platform) |
| **Phiên bản tài liệu** | v1.0 (MVP Specification) |
| **Trạng thái** | Bản nháp chốt phạm vi (Ready for Design) |
| **Nhân sự thực hiện** | 1 người (Solo Full-stack Developer / Product Owner) |
| **Ngày lập** | 09/12/2026 |

---

## 1. Tổng quan sản phẩm & Mục tiêu

### 1.1. Bối cảnh & Tầm nhìn
**techSale** là website thương mại điện tử chuyên bán lẻ các thiết bị điện tử và phụ kiện công nghệ (Laptop, Điện thoại, Máy tính bảng, Phụ kiện). 

Khác với các website bán hàng thông thường, sản phẩm công nghệ có đặc thù:
*   **Cấu trúc biến thể phức tạp:** Một dòng sản phẩm có nhiều cấu hình (RAM, SSD/ROM, màu sắc) dẫn đến giá bán và tồn kho khác nhau theo từng mã SKU.
*   **Nhu cầu tra cứu thông số cao:** Khách hàng cần bộ lọc chính xác (theo hãng, mức giá, thông số cốt lõi) và bảng thông số kỹ thuật trực quan để ra quyết định.

### 1.2. Mục tiêu của phiên bản MVP (Giai đoạn 1)
*   **Mục tiêu nghiệp vụ:** Hoàn thiện trọn vẹn luồng mua sắm từ lúc tìm kiếm sản phẩm → chọn đúng cấu hình → đặt hàng/thanh toán → quản trị viên xử lý đơn hàng đến khi hoàn tất.
*   **Mục tiêu kỹ thuật:** Xây dựng kiến trúc sạch, dễ bảo trì cho 1 người vận hành; đảm bảo tính toàn vẹn dữ liệu tồn kho (không bán âm kho); tối ưu SEO cho trang danh mục và trang chi tiết sản phẩm.

### 1.3. Phạm vi dự án (Scope Definition)

| Trong phạm vi MVP (In-Scope - Phase 1) | Ngoài phạm vi MVP (Out-of-Scope - Phase 2+) |
| :--- | :--- |
| • Đăng ký, đăng nhập, phân quyền (`USER` / `ADMIN`). | • Đăng nhập mạng xã hội (Google/Facebook OAuth). |
| • Quản lý danh mục, thương hiệu, sản phẩm & biến thể (SKU). | • So sánh chi tiết nhiều sản phẩm cùng lúc. |
| • Tìm kiếm từ khóa, lọc theo danh mục, hãng, khoảng giá. | • Đánh giá sản phẩm kèm ảnh/video & hệ thống hỏi đáp. |
| • Giỏ hàng, đặt hàng (COD + 1 cổng thanh toán online). | • Hệ thống mã giảm giá (Voucher) phức tạp & Flash Sale. |
| • Theo dõi lịch sử & trạng thái đơn hàng. | • Quản lý bảo hành điện tử theo số IMEI/Serial. |
| • Trang quản trị (Admin) quản lý SP, tồn kho, đơn hàng, thống kê cơ bản. | • Live Chat, Chatbot AI tư vấn cấu hình, tích điểm thành viên. |

---

## 2. Phân nhóm Người dùng & Phân quyền (User Roles)

1.  **Khách vãng lai (Guest):**
    *   Có thể xem trang chủ, tìm kiếm, lọc sản phẩm, xem chi tiết biến thể và thêm sản phẩm vào giỏ hàng (lưu ở LocalStorage/Cookie).
    *   Bắt buộc đăng nhập/đăng ký khi tiến hành bước Thanh toán (Checkout) để dễ dàng quản lý lịch sử đơn hàng.
2.  **Khách hàng đã đăng ký (Customer):**
    *   Có toàn bộ quyền của Guest.
    *   Đồng bộ giỏ hàng vào tài khoản, quản lý sổ địa chỉ giao hàng, đặt hàng, thanh toán online, theo dõi trạng thái và hủy đơn hàng (khi đơn chưa được xác nhận).
3.  **Quản trị viên (Admin):**
    *   Toàn quyền truy cập khu vực `/admin`.
    *   Quản lý danh mục, thương hiệu, sản phẩm, biến thể (giá, tồn kho, ảnh).
    *   Xem danh sách đơn hàng, cập nhật trạng thái xử lý đơn hàng.
    *   Xem báo cáo doanh thu và cảnh báo sản phẩm sắp hết hàng.

---

## 3. Kiến trúc Thông tin & Danh mục mẫu (Information Architecture)

### 3.1. Mô hình phân cấp sản phẩm điện tử
Để tránh trùng lặp dữ liệu, hệ thống áp dụng mô hình **Product - Variant (SKU)**:
*   **Product (Sản phẩm gốc):** Lưu thông tin dùng chung (Tên dòng máy, Thương hiệu, Danh mục, Mô tả bài viết, Bảng thông số kỹ thuật chuẩn). *Ví dụ: MacBook Air M3 13-inch.*
*   **Variant / SKU (Biến thể bán hàng):** Lưu thông tin thay đổi theo cấu hình (Mã SKU, Màu sắc, RAM/Storage, Giá niêm yết, Giá bán, Số lượng tồn kho, Ảnh đại diện theo màu). *Ví dụ: `MBA-M3-16-256-SLV` (16GB / 256GB / Bạc).*

### 3.2. Cây danh mục khởi tạo (Seed Data)
1.  **Laptop:** Laptop Văn phòng, Laptop Gaming, MacBook.
2.  **Điện thoại:** iPhone, Samsung, Xiaomi.
3.  **Máy tính bảng:** iPad, Android Tablet.
4.  **Phụ kiện:** Tai nghe, Chuột & Bàn phím, Sạc & Cáp, Balo/Túi chống sốc.

---

## 4. Yêu cầu Chức năng Chi tiết (Functional Requirements)

### Phân hệ 1: Xác thực & Tài khoản (`FR-AUTH`)
*   **FR-AUTH-01 (Đăng ký & Đăng nhập):** Người dùng đăng ký bằng Email + Mật khẩu + Họ tên. Hệ thống mã hóa mật khẩu an toàn và cấp phiên đăng nhập (JWT/Session).
    *   *Tiêu chí chấp nhận (AC):* Email không được trùng lặp; mật khẩu tối thiểu 8 ký tự; hiển thị thông báo lỗi rõ ràng khi sai thông tin.
*   **FR-AUTH-02 (Quản lý hồ sơ & Sổ địa chỉ):** Khách hàng có thể cập nhật số điện thoại và thêm/sửa/xóa nhiều địa chỉ giao hàng, chọn 1 địa chỉ mặc định.
*   **FR-AUTH-03 (Phân quyền truy cập):** Mọi API và trang thuộc `/admin` phải kiểm tra vai trò `ADMIN` ở phía Server. Nếu `USER` hoặc `GUEST` truy cập sẽ trả về mã lỗi `403 Forbidden` hoặc điều hướng về trang đăng nhập.

### Phân hệ 2: Trang chủ, Tìm kiếm & Bộ lọc (`FR-CAT`)
*   **FR-CAT-01 (Trang chủ - Storefront):** Hiển thị Banner quảng cáo nổi bật, thanh danh mục nhanh, khu vực "Sản phẩm mới ra mắt", "Sản phẩm nổi bật" theo từng nhóm hàng.
*   **FR-CAT-02 (Tìm kiếm từ khóa):** Thanh tìm kiếm toàn cục hỗ trợ tìm theo tên sản phẩm, mã SKU hoặc tên thương hiệu.
    *   *AC:* Trả về kết quả trong < 500ms; hỗ trợ gợi ý nhanh (debounce 300ms) khi người dùng gõ.
*   **FR-CAT-03 (Bộ lọc & Sắp xếp):** Trên trang danh mục, hỗ trợ lọc kết hợp nhiều tiêu chí: Thương hiệu, Khoảng giá (ví dụ: Dưới 10tr, 10–20tr, Trên 20tr), Trạng thái còn hàng; và sắp xếp theo Giá tăng/giảm, Mới nhất.
    *   *AC:* Toàn bộ trạng thái bộ lọc và số trang (pagination) phải được đồng bộ lên URL Query Parameters (VD: `/laptop?brand=apple&sort=price_asc&page=2`) để người dùng có thể tải lại trang hoặc chia sẻ link.

### Phân hệ 3: Trang Chi tiết Sản phẩm (`FR-PDP`)
*   **FR-PDP-01 (Hiển thị đa phương tiện):** Hiển thị bộ sưu tập ảnh sản phẩm (có ảnh thu nhỏ để chuyển đổi).
*   **FR-PDP-02 (Chọn biến thể động):** Hiển thị các tùy chọn cấu hình (VD: Dung lượng, Màu sắc).
    *   *AC:* Khi người dùng chọn một biến thể, hệ thống lập tức cập nhật: Giá bán, Giá gốc (% giảm giá nếu có), Mã SKU, Trạng thái kho ("Còn hàng" / "Tạm hết hàng"). Nếu biến thể hết hàng, nút "Thêm vào giỏ" phải bị vô hiệu hóa (disabled).
*   **FR-PDP-03 (Thông số kỹ thuật & Mô tả):** Hiển thị bảng thông số kỹ thuật dạng Key-Value (CPU, RAM, Màn hình, Pin, Trọng lượng...) rõ ràng, dễ đọc cùng phần mô tả chi tiết sản phẩm.

### Phân hệ 4: Giỏ hàng & Thanh toán (`FR-CART`)
*   **FR-CART-01 (Quản lý giỏ hàng):** Cho phép thêm biến thể vào giỏ, tăng/giảm số lượng, xóa từng sản phẩm, xem tổng tiền tạm tính.
    *   *AC:* Không cho phép tăng số lượng vượt quá số lượng tồn kho hiện có của biến thể đó. Tự động đồng bộ giỏ hàng từ LocalStorage lên Database khi Guest đăng nhập.
*   **FR-CART-02 (Quy trình Checkout):**
    *   Bước 1: Chọn địa chỉ từ sổ địa chỉ hoặc nhập mới (Họ tên, SĐT, Địa chỉ chi tiết, Ghi chú).
    *   Bước 2: Chọn phương thức thanh toán: **Thanh toán khi nhận hàng (COD)** hoặc **Thanh toán Online** (tích hợp 1 cổng như PayOS / VNPay / MoMo Sandbox).
    *   Bước 3: Xác nhận đặt hàng.
*   **FR-CART-03 (Xử lý tồn kho & Giá tại thời điểm mua):**
    *   *AC:* Quá trình đặt hàng phải chạy trong một **Database Transaction**: Kiểm tra tồn kho thực tế → Trừ tồn kho → Tạo đơn hàng & lưu cứng giá bán tại thời điểm mua (snapshot) → Xóa các mục đã đặt khỏi giỏ hàng. Nếu tồn kho không đủ, hủy giao dịch và báo lỗi cụ thể sản phẩm nào đã hết.
*   **FR-CART-04 (Xử lý Webhook Thanh toán Online):** Hệ thống cung cấp API Webhook để nhận kết quả giao dịch từ cổng thanh toán, tự động chuyển trạng thái thanh toán của đơn hàng sang `PAID`. Nếu thanh toán thất bại hoặc quá thời gian chờ (VD: 15 phút), hệ thống tự động hủy đơn và hoàn lại số lượng tồn kho.

### Phân hệ 5: Theo dõi Đơn hàng Khách hàng (`FR-ORD`)
*   **FR-ORD-01 (Lịch sử đơn hàng):** Hiển thị danh sách đơn hàng của tài khoản hiện tại kèm mã đơn, ngày đặt, tổng tiền, trạng thái đơn hàng và trạng thái thanh toán.
*   **FR-ORD-02 (Hủy đơn hàng):** Khách hàng chỉ được phép tự hủy đơn khi đơn hàng đang ở trạng thái `PENDING` (Chờ xác nhận). Khi hủy thành công, hệ thống tự động cộng hoàn lại số lượng tồn kho.

### Phân hệ 6: Hệ thống Quản trị (`FR-ADM`)
*   **FR-ADM-01 (Dashboard tổng quan):** Hiển thị 4 chỉ số cốt lõi: Tổng doanh thu (theo ngày/tháng), Số đơn hàng mới chờ xử lý, Tổng số sản phẩm đang bán, Danh sách biến thể sắp hết hàng (tồn kho $\le 5$).
*   **FR-ADM-02 (Quản lý Sản phẩm & Biến thể):**
    *   Thêm/Sửa/Ẩn (Soft Delete) sản phẩm.
    *   Upload nhiều hình ảnh sản phẩm (lưu trên Cloud Storage).
    *   Giao diện quản lý danh sách biến thể ngay trong trang chi tiết sản phẩm (thêm dòng biến thể mới, chỉnh nhanh giá và số lượng tồn kho).
    *   Trình nhập thông số kỹ thuật linh hoạt (thêm cặp Tên thông số - Giá trị).
*   **FR-ADM-03 (Quản lý Đơn hàng):**
    *   Xem danh sách toàn bộ đơn hàng, lọc theo trạng thái, tìm theo mã đơn/SĐT khách.
    *   Xem chi tiết đơn và chuyển đổi trạng thái đơn hàng theo đúng quy trình hợp lệ.

---

## 5. Luồng Nghiệp vụ Cốt lõi (Core Flows)

### 5.1. Vòng đời Trạng thái Đơn hàng (Order State Machine)
Để tránh sai sót trong quá trình vận hành, trạng thái đơn hàng chỉ được chuyển đổi theo chiều mũi tên sau:

```text
[PENDING: Chờ xác nhận]
   ├──> (Admin xác nhận) ──> [CONFIRMED: Đã xác nhận]
   │                             └──> (Bàn giao vận chuyển) ──> [SHIPPING: Đang giao]
   │                                                               ├──> [DELIVERED: Đã giao / Hoàn thành]
   │                                                               └──> [RETURNED: Giao thất bại / Hoàn hàng] -> (Hoàn tồn kho)
   └──> (Khách hoặc Admin hủy) ──> [CANCELLED: Đã hủy] -> (Hoàn tồn kho)
```

*Lưu ý quy tắc:*
*   Đơn hàng đã ở trạng thái `DELIVERED`, `CANCELLED` hoặc `RETURNED` là trạng thái cuối (Final State), không thể chuyển ngược lại.
*   Khi đơn hàng COD chuyển sang `DELIVERED`, trạng thái thanh toán tự động cập nhật thành `PAID`.

### 5.2. Luồng đặt hàng Thanh toán Online
1. Khách hàng bấm "Đặt hàng" với phương thức Online.
2. Backend kiểm tra tồn kho, trừ tồn kho tạm giữ, tạo đơn hàng (`orderStatus = PENDING`, `paymentStatus = UNPAID`).
3. Backend gọi API cổng thanh toán tạo đường dẫn thanh toán (Payment URL / QR Code) và trả về cho Frontend.
4. Khách hàng hoàn tất chuyển khoản trên cổng thanh toán.
5. Cổng thanh toán gọi Webhook về Backend → Backend xác thực chữ ký bảo mật (Signature) → Cập nhật `paymentStatus = PAID` và gửi email xác nhận đơn hàng.

---

## 6. Yêu cầu Phi chức năng (Non-Functional Requirements)

1.  **Hiệu năng (Performance):**
    *   Thời gian tải trang đầu tiên (LCP - Largest Contentful Paint) $\le 2.5$ giây trên mạng 4G.
    *   Hình ảnh sản phẩm phải được tối ưu dung lượng (định dạng WebP/AVIF) và áp dụng Lazy Loading.
2.  **Toàn vẹn dữ liệu (Data Integrity):**
    *   Chống lỗi tranh chấp dữ liệu (Race Condition) khi 2 khách hàng cùng mua chiếc máy cuối cùng trong kho bằng cơ chế khóa dòng (Row-level Locking) hoặc cập nhật điều kiện (`WHERE stock >= quantity`) trong Database Transaction.
3.  **Bảo mật (Security):**
    *   Mật khẩu băm bằng `bcrypt` hoặc `Argon2`.
    *   Chống các lỗ hổng phổ biến: SQL Injection (dùng ORM/Parameterized queries), XSS, CSRF.
    *   Mọi dữ liệu đầu vào từ Client (Form, API payload) đều phải được kiểm tra (Validate) chặt chẽ ở phía Server.
    *   Không bao giờ tin tưởng giá tiền gửi lên từ Frontend; Backend luôn phải tự truy vấn giá từ Database để tính tổng đơn hàng.
4.  **SEO & Thiết kế đáp ứng (SEO & Responsive):**
    *   Giao diện hiển thị mượt mà trên cả Desktop (1280px+) và Mobile (375px+).
    *   Mỗi trang sản phẩm và trang danh mục phải có URL thân thiện (Slug, VD: `/san-pham/iphone-16-pro-max`), thẻ `<title>`, `<meta description>` và Open Graph (OG) động.
5.  **Khả năng bảo trì (Maintainability cho Solo Dev):**
    *   Cấu trúc mã nguồn rõ ràng theo từng module/feature.
    *   Sử dụng TypeScript xuyên suốt (nếu dùng hệ sinh thái JS/TS) để giảm thiểu lỗi runtime khi làm việc một mình.

---

## 7. Chỉ số Đánh giá Hoàn thành MVP (Definition of Done)

Phiên bản MVP của **techSale** được xem là hoàn thành khi đạt đủ các tiêu chí sau:
*   [ ] Toàn bộ 100% các chức năng thuộc mục **In-Scope (Section 4)** hoạt động ổn định không có lỗi nghiêm trọng (Crash/500 Error).
*   [ ] Hệ thống có tối thiểu 15–20 sản phẩm điện tử mẫu với đầy đủ hình ảnh, biến thể và thông số kỹ thuật thực tế.
*   [ ] Thực hiện thành công kịch bản kiểm thử đầu-cuối (E2E) cho cả 2 phương thức thanh toán (COD & Online Sandbox) trên cả trình duyệt máy tính và điện thoại.
*   [ ] Ứng dụng được triển khai (Deploy) thành công lên môi trường Production có HTTPS, kết nối Database ổn định và gửi được email xác nhận đơn hàng.

---

## 8. Quản trị Rủi ro cho Solo Developer

| Rủi ro | Mức độ | Phương án phòng ngừa |
| :--- | :---: | :--- |
| **Sa đà thêm tính năng (Scope Creep)** | Cao | Tuân thủ nghiêm ngặt bảng Phạm vi (Mục 1.3). Mọi ý tưởng phát sinh ghi vào danh sách Phase 2, không code trước khi Deploy MVP. |
| **Thiết kế biến thể quá phức tạp** | Cao | Giới hạn tối đa 2 thuộc tính biến thể cho MVP (VD: Màu sắc & Cấu hình/Dung lượng) thay vì xây dựng hệ thống thuộc tính động vô hạn. |
| **Mất quá nhiều thời gian cho UI/CSS** | Trung bình | Sử dụng bộ component có sẵn (như shadcn/ui, Ant Design hoặc MUI) và tập trung vào sự rõ ràng, dễ dùng thay vì hiệu ứng cầu kỳ. |
| **Lỗi đồng bộ thanh toán Online** | Trung bình | Tích hợp cổng thanh toán có tài liệu rõ ràng và hỗ trợ Webhook test dễ dàng (như PayOS hoặc VNPay Sandbox), luôn có cơ chế log lại toàn bộ payload webhook để debug. |