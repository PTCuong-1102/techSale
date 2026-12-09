# TÀI LIỆU KIẾN TRÚC & CÔNG NGHỆ CHI TIẾT (TECH STACK SPECIFICATION)

## Dự án: Nền tảng Thương mại Điện tử Thiết bị Điện tử — techSale

| Thuộc tính | Chi tiết |
| :--- | :--- |
| **Tên dự án** | techSale (Electronics E-Commerce Platform) |
| **Phiên bản tài liệu** | v1.0 (MVP Tech Stack) |
| **Mô hình kiến trúc** | Decoupled Monorepo (Next.js App Router + Rust Axum REST API) |
| **Tài liệu tham chiếu** | `techsale_prd.md`, `techsale_database_schema.md`, `techsale_application_flows.md` |
| **Mục tiêu cốt lõi** | Hiệu năng cao, an toàn kiểu dữ liệu xuyên suốt (End-to-End Type-Safety), chi phí vận hành tối thiểu cho Solo Dev |

---

## 1. Tổng quan Kiến trúc Hệ thống (System Architecture)

Hệ thống **techSale** được thiết kế theo mô hình tách biệt rõ ràng giữa tầng giao diện (Frontend) và tầng xử lý nghiệp vụ (Backend) nhưng quản lý chung trong một **Monorepo** để thuận tiện phát triển cho 1 lập trình viên.

```mermaid
flowchart TB
    subgraph Client ["Người dùng (Browser / Mobile)"]
        Browser["Storefront & Admin UI"]
    end

    subgraph Frontend ["Frontend Layer (Vercel)"]
        NextJS["Next.js (App Router)<br/>SSR / ISR / Client Components"]
        NextMW["Next.js Middleware<br/>(Bảo vệ route /admin)"]
    end

    subgraph Backend ["Backend Layer (Fly.io / Railway / VPS)"]
        Axum["Rust API Server (Axum + Tokio)"]
        Cron["Background Worker<br/>(tokio-cron-scheduler)<br/>Quét & hoàn kho đơn quá hạn"]
        OpenAPI["OpenAPI 3.1 Spec (utoipa)"]
    end

    subgraph Data ["Data Layer (Neon / Supabase / Docker)"]
        PG[("PostgreSQL 16+<br/>ACID + JSONB + pg_trgm")]
    end

    subgraph External ["Dịch vụ bên thứ 3 (Third-Party Services)"]
        R2["Cloudflare R2<br/>(Lưu trữ ảnh sản phẩm)"]
        Pay["PayOS / VNPay<br/>(Cổng thanh toán & Webhook)"]
        Mail["Resend<br/>(Email xác nhận đơn hàng)"]
    end

    Browser <-->|"HTTPS (HTML/RSC/API)"| NextMW
    NextMW <--> NextJS
    NextJS <-->|"REST API (JSON / Cookie Auth)"| Axum
    Browser -->|"Direct Upload (Presigned URL)"| R2
    Axum <-->|"SQLx Connection Pool"| PG
    Cron <-->|"Transaction Hoàn kho"| PG
    Axum -->|"Tạo Presigned URL"| R2
    Axum -->|"Tạo Payment Link"| Pay
    Pay -->|"POST Webhook (HMAC)"| Axum
    Axum -->|"Async HTTP"| Mail
    OpenAPI -.->|"Sinh TypeScript Types"| NextJS
```

### Nguyên tắc thiết kế kiến trúc
1. **Frontend chịu trách nhiệm trải nghiệm & SEO:** Tận dụng Server Components của Next.js để render sẵn trang sản phẩm, danh mục và metadata SEO; không chứa logic tính tiền hay truy cập trực tiếp Database.
2. **Backend là Nguồn sự thật duy nhất (Single Source of Truth):** Mọi quy tắc nghiệp vụ, tính giá, kiểm tra tồn kho, xác thực phân quyền và State Machine đơn hàng đều nằm gọn trong server Rust.
3. **Giảm tải băng thông Server:** Ảnh sản phẩm được Admin upload trực tiếp từ trình duyệt lên **Cloudflare R2** thông qua Presigned URL do Rust cấp phát, tránh đẩy file nặng đi qua API server.

---

## 2. Chi tiết Công nghệ Frontend (Next.js + TypeScript)

| Hạng mục | Công nghệ / Thư viện | Vai trò cụ thể trong techSale |
| :--- | :--- | :--- |
| **Core Framework** | **Next.js (App Router)** + **TypeScript** | Render trang Storefront chuẩn SEO (SSR/ISR) và Admin Dashboard (CSR). Hỗ trợ tốt Dynamic Metadata (`generateMetadata`) cho từng sản phẩm điện tử. |
| **Styling & UI Kit** | **Tailwind CSS** + **shadcn/ui** + **Lucide Icons** | Dựng nhanh giao diện nhất quán cho cả khách hàng và Admin. `shadcn/ui` cung cấp sẵn DataTable, Dialog, Sheet (Giỏ hàng trượt), Select, Toast để tùy biến sâu mà không bị khóa cứng. |
| **Server State** | **TanStack Query (React Query)** | Cache danh sách sản phẩm, chi tiết giỏ hàng, lịch sử đơn hàng; tự động re-fetch và quản lý trạng thái `loading` / `error` khi gọi Rust API. |
| **Client State** | **Zustand** (kèm middleware `persist`) | Lưu trữ giỏ hàng tạm (`guest_cart`) của khách vãng lai vào `LocalStorage`, phục vụ luồng hợp nhất giỏ hàng (`POST /api/cart/merge`) khi đăng nhập. |
| **URL Filter Sync** | **nuqs** | Đồng bộ 2 chiều bộ lọc danh mục (hãng, khoảng giá, sắp xếp, phân trang) với URL Query Params một cách an toàn kiểu dữ liệu. |
| **Form & Validation** | **React Hook Form** + **Zod** | Quản lý các form phức tạp: Form Checkout, Sổ địa chỉ, đặc biệt là **Form tạo Sản phẩm kèm mảng động Biến thể (SKU) và Thông số kỹ thuật** trong trang Admin. |
| **Biểu đồ Admin** | **Recharts** | Hiển thị biểu đồ doanh thu theo ngày/tháng trên Admin Dashboard (`FR-ADM-01`). |
| **API Client** | **openapi-fetch** | HTTP client siêu nhẹ, nhận tự động kiểu dữ liệu (Request/Response types) sinh từ Rust backend. |

---

## 3. Chi tiết Công nghệ Backend (Rust Ecosystem)

Backend được biên dịch thành một file thực thi duy nhất (single binary), đảm bảo tiêu thụ bộ nhớ thấp và độ tin cậy cao cho các tác vụ giao dịch tồn kho.

| Hạng mục | Crate đề xuất | Vai trò cụ thể trong techSale |
| :--- | :--- | :--- |
| **Async Runtime** | `tokio` (feature `full`) | Runtime bất đồng bộ tiêu chuẩn, xử lý song song các kết nối HTTP và tác vụ chạy nền. |
| **Web Framework** | `axum` + `tower` + `tower-http` | Định tuyến REST API, xử lý CORS, nén phản hồi (`CompressionLayer`), giới hạn kích thước request và ghi log request. |
| **Database Driver** | `sqlx` (PostgreSQL, `runtime-tokio`, `macros`, `uuid`, `chrono`, `json`) | Quản lý Connection Pool, chạy Migration (`sqlx::migrate!`) và **kiểm tra cú pháp SQL + kiểu dữ liệu ngay lúc biên dịch (Compile-time checked queries)**. Rất tối ưu cho lệnh `UPDATE ... WHERE stock_quantity >= $1 RETURNING ...` và cột `JSONB`. |
| **Serialize / Validate** | `serde`, `serde_json`, `validator` | Chuyển đổi struct Rust $\leftrightarrow$ JSON và kiểm tra ràng buộc đầu vào (email hợp lệ, mật khẩu $\ge 8$ ký tự, giá bán $\ge 0$). |
| **Xác thực & Bảo mật** | `argon2`, `jsonwebtoken`, `axum-extra` (feature `cookie`) | Băm mật khẩu chuẩn Argon2id; phát hành/xác thực JWT lưu trong `HttpOnly`, `Secure`, `SameSite` Cookie để chống XSS. |
| **API Contract** | `utoipa`, `utoipa-swagger-ui` | Tự động sinh tài liệu chuẩn **OpenAPI 3.1** từ chính các struct DTO và handler của Axum; tích hợp sẵn Swagger UI tại `/swagger-ui` để test API nhanh. |
| **HTTP Client & Crypto** | `reqwest`, `hmac`, `sha2`, `hex` | Gọi REST API của cổng thanh toán (PayOS/VNPay), gọi API gửi email (Resend) và xác thực chữ ký HMAC-SHA256 của Webhook. |
| **Object Storage** | `aws-sdk-s3` (hoặc `rust-s3`) | Tương tác với **Cloudflare R2** (S3-compatible) để sinh Presigned PUT URL cho Admin upload ảnh trực tiếp. |
| **Background Cronjob** | `tokio-cron-scheduler` | Chạy tác vụ định kỳ mỗi 2 phút ngay trong tiến trình server để quét đơn `ONLINE` quá hạn `expires_at` và hoàn lại tồn kho (chưa cần dựng Redis/RabbitMQ ở MVP). |
| **Logging & Error** | `tracing`, `tracing-subscriber`, `thiserror` | Ghi log có cấu trúc (JSON log trên Production) phục vụ debug webhook thanh toán; chuẩn hóa mọi lỗi hệ thống về một cấu trúc `AppError` duy nhất trả mã HTTP chuẩn (`400`, `401`, `403`, `404`, `409`, `500`). |

---

## 4. Cầu nối End-to-End Type-Safety (Rust $\leftrightarrow$ Next.js)

Để giải quyết triệt để rủi ro lệch định dạng JSON giữa Backend Rust và Frontend TypeScript khi làm việc một mình, dự án áp dụng quy trình **Contract-First tự động**:

1. **Bước 1 (Backend Rust):** Gắn macro `#[derive(ToSchema)]` của `utoipa` lên các struct Request/Response và `#[utoipa::path(...)]` lên các Axum handler.
2. **Bước 2 (Xuất Schema):** Khi chạy server dev (hoặc chạy 1 binary tiện ích), Rust xuất file đặc tả chuẩn tại endpoint `/api-docs/openapi.json`.
3. **Bước 3 (Sinh Type Frontend):** Tại thư mục `apps/web`, chạy 1 lệnh npm script:
   ```bash
   npx openapi-typescript http://localhost:8080/api-docs/openapi.json -o src/types/api.d.ts
   ```
4. **Bước 4 (Sử dụng an toàn):** `openapi-fetch` đọc `api.d.ts` để gợi ý tự động đường dẫn URL, tham số query, body gửi lên và dữ liệu trả về. Nếu đổi tên một trường trong Rust (VD: `sale_price` $\rightarrow$ `price`), TypeScript lập tức báo đỏ đúng dòng code cần sửa bên Next.js.

---

## 5. Hạ tầng, Dịch vụ bên thứ 3 & Triển khai (Infrastructure & DevOps)

### 5.1. Danh sách dịch vụ đề xuất cho giai đoạn MVP

| Thành phần | Môi trường Dev (Local) | Môi trường Production (MVP) | Chi phí ước tính |
| :--- | :--- | :--- | :--- |
| **Database** | PostgreSQL 16 (Docker Compose) | **Neon** hoặc **Supabase** (Managed Postgres) | $0 / tháng (Free Tier) |
| **Frontend Hosting** | `pnpm dev` (localhost:3000) | **Vercel** (Auto-deploy từ Git) | $0 / tháng (Hobby Tier) |
| **Backend Hosting** | `cargo watch` (localhost:8080) | **Fly.io** hoặc **Railway** / VPS giá rẻ | $0 – $5 / tháng |
| **Lưu trữ ảnh** | Cloudflare R2 (Bucket dev) | **Cloudflare R2** (10GB free, 0đ phí băng thông egress) | $0 / tháng |
| **Cổng thanh toán** | PayOS / VNPay Sandbox | **PayOS** (Hỗ trợ VietQR, REST API gọn cho Rust) | Phí giao dịch thực tế |
| **Email giao dịch** | Log ra Console / Mailpit | **Resend** (3.000 email/tháng miễn phí) | $0 / tháng |

### 5.2. Chiến lược đóng gói Backend Rust (Multi-stage Docker)
* Sử dụng **`cargo-chef`** trong Multi-stage Dockerfile để tận dụng Docker layer cache cho các crate phụ thuộc (giúp thời gian build lại image khi sửa code chỉ mất vài chục giây thay vì biên dịch lại toàn bộ crate).
* Image chạy cuối cùng dùng **`debian:bookworm-slim`** (cài thêm `ca-certificates` để `reqwest` gọi HTTPS) giúp dung lượng image Production chỉ khoảng **25–40 MB** và RAM tiêu thụ khi chạy thực tế rất thấp.

### 5.3. Xử lý Cross-Origin & Cookie Authentication
Vì Frontend (`techsale.vn`) và Backend (`api.techsale.vn`) có thể nằm trên 2 subdomain khác nhau:
* **Khuyến nghị tốt nhất:** Cấu hình cùng tên miền gốc (`techsale.vn` và `api.techsale.vn`), đặt Cookie với thuộc tính `Domain=.techsale.vn; HttpOnly; Secure; SameSite=Lax`.
* Thiết lập `CorsLayer` trong `tower-http` chỉ cho phép rõ ràng `Origin` của Frontend kèm `allow_credentials(true)`.

---

## 6. Cấu trúc Thư mục Monorepo (Project Structure)

Tổ chức mã nguồn theo **Feature-based Architecture** (chia theo phân hệ nghiệp vụ giống hệt bản PRD & Application Flows) để dễ tìm và sửa lỗi:

```text
techsale/
├── apps/
│   ├── web/                           # Next.js App Router (TypeScript)
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (storefront)/      # Nhóm route Khách hàng (Trang chủ, Danh mục, PDP, Cart, Checkout)
│   │   │   │   ├── (auth)/            # Login, Register
│   │   │   │   └── admin/             # Nhóm route Quản trị (Dashboard, Products, Orders)
│   │   │   ├── components/            # UI components (ui/ từ shadcn, storefront/, admin/)
│   │   │   ├── lib/                   # api-client.ts (openapi-fetch), utils.ts, formatters.ts
│   │   │   ├── stores/                # Zustand store (guest-cart.store.ts)
│   │   │   ├── types/                 # api.d.ts (tự động sinh từ OpenAPI)
│   │   │   └── middleware.ts          # Kiểm tra Auth Cookie cho route /admin/*
│   │   └── package.json
│   │
│   └── api/                           # Rust Backend (Axum + SQLx)
│       ├── migrations/                # Các file SQL migration quản lý bởi sqlx-cli
│       │   └── 202612090001_init_schema.sql
│       ├── src/
│       │   ├── config/                # Load .env, AppState (PgPool, Config, S3Client, HttpClient)
│       │   ├── error/                 # AppError enum -> chuẩn hóa JSON error response
│       │   ├── middleware/            # Auth extractor (CurrentUser, AdminUser)
│       │   ├── modules/               # Tách bạch 6 phân hệ nghiệp vụ
│       │   │   ├── auth/              # handler.rs, service.rs, dto.rs
│       │   │   ├── catalog/           # categories, brands, products, variants
│       │   │   ├── cart/              # cart CRUD, merge guest cart
│       │   │   ├── orders/            # checkout COD/Online, cancel, state machine
│       │   │   ├── payments/          # PayOS/VNPay client, webhook handler + HMAC verify
│       │   │   └── admin/             # dashboard stats, product/order management, upload URL
│       │   ├── jobs/                  # expiration_cron.rs (Hoàn kho đơn quá hạn 15 phút)
│       │   ├── main.rs                # Khởi chạy Tokio, Axum router, Swagger UI, Cronjob
│       │   └── lib.rs
│       ├── Cargo.toml
│       └── Dockerfile
│
├── docs/                              # Lưu trữ tài liệu dự án
│   ├── techsale_prd.md
│   ├── techsale_database_schema.md
│   ├── techsale_application_flows.md
│   └── techsale_tech_stack.md
├── docker-compose.yml                 # PostgreSQL 16 + Mailpit cho môi trường Dev
└── README.md
```

---

## 7. Tối ưu Trải nghiệm Phát triển cho Solo Dev (Developer Experience)

Để giữ tốc độ lập trình nhanh khi kết hợp Rust và Next.js, cần thiết lập các công cụ sau ngay từ ngày đầu:

1. **Rút ngắn thời gian biên dịch Rust:**
   * Cấu hình linker tốc độ cao (`lld` trên Linux/Windows hoặc `mold` trên Linux) trong `.cargo/config.toml`.
   * Dùng **`cargo-watch`** (`cargo watch -x run`) hoặc **`bacon`** để tự động biên dịch và khởi động lại server mỗi khi lưu file.
2. **Quản lý Database Migration chuẩn chỉnh:**
   * Cài đặt **`sqlx-cli`** (`cargo install sqlx-cli --no-default-features --features postgres`).
   * Mọi thay đổi bảng đều thông qua `sqlx migrate add <ten_thay_doi>` và `sqlx migrate run`.
   * Dùng lệnh `cargo sqlx prepare` để tạo thư mục `.sqlx/` (offline mode) giúp build Docker Production không cần kết nối Database thật lúc biên dịch.
3. **Quản lý gói Frontend nhanh:** Sử dụng **`pnpm`** thay cho `npm` để tiết kiệm dung lượng ổ cứng và cài đặt nhanh hơn.
4. **Quy trình Git đơn giản cho 1 người:** Dùng nhánh `main` (luôn ở trạng thái chạy được / deploy Production) và tạo nhánh ngắn `feat/<ten-tinh-nang>` cho từng module (VD: `feat/auth-api`, `feat/checkout-flow`) rồi merge về `main` sau khi test xong.

---

## 8. Checklist Lưu ý Kỹ thuật & Bảo mật trước khi Code

* [ ] **Bật Extension PostgreSQL:** Nhớ chạy `CREATE EXTENSION IF NOT EXISTS pg_trgm;` trong file migration đầu tiên để đánh GIN Index tìm kiếm sản phẩm.
* [ ] **Không tin dữ liệu từ Frontend:** Trong `orders/service.rs`, tuyệt đối bỏ qua mọi giá tiền gửi từ client; luôn lấy `sale_price` từ kết quả `RETURNING` của câu lệnh `UPDATE product_variants`.
* [ ] **Kiểm soát giới hạn Rate Limit:** Áp dụng giới hạn số lượng request (dùng `tower_governor` hoặc Cloudflare WAF) cho các endpoint nhạy cảm như `/api/auth/login`, `/api/auth/register` và `/api/orders`.
* [ ] **Idempotency cho Webhook:** Xác thực chữ ký HMAC trước khi đọc DB, lưu `raw_webhook_payload` và kiểm tra ràng buộc `UNIQUE (provider_tx_id)` để không bao giờ xử lý trùng một giao dịch chuyển khoản.