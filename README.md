# techSale — Nền tảng Thương mại Điện tử Thiết bị Điện tử (MVP)

**techSale** là website thương mại điện tử bán lẻ thiết bị điện tử (Laptop, Điện thoại, Máy tính bảng, Phụ kiện) được xây dựng theo kiến trúc **Decoupled Monorepo** cho 1 Solo Full-stack Developer:

- **Frontend (`apps/web`):** Next.js 16 (App Router), TypeScript, Tailwind CSS v4, `shadcn/ui`, TanStack Query, Zustand, `nuqs`, `openapi-fetch`, Recharts.
- **Backend (`apps/api`):** Rust, Axum 0.8, SQLx (PostgreSQL 16+), `utoipa` (OpenAPI 3.1 + Swagger UI), Argon2id, JWT `HttpOnly` Cookie.
- **UI Design (`design/stitch/`):** 12 màn hình thiết kế tham chiếu được sinh bằng Google Stitch MCP theo hệ thống token **Precision Tech Minimalism** trong `design/DESIGN.md`.

---

## 1. Cấu trúc Thư mục

```text
techSale/
├── apps/
│   ├── api/                 # Rust Axum REST API + SQLx Migrations + Seed + Tests
│   └── web/                 # Next.js App Router (Storefront, Account Portal, Admin)
├── design/
│   ├── DESIGN.md            # Design System Tokens
│   ├── techsale_ui_spec_and_flows.md
│   └── stitch/              # 12 màn hình HTML/PNG từ Stitch MCP + README.md
├── doc/                     # PRD, Database Schema, API Spec, Application Flows, Tech Stack
└── docker-compose.yml       # PostgreSQL 16 + Mailpit cho môi trường Dev
```

---

## 2. Tài khoản Mẫu (Sau khi chạy `seed`)

| Vai trò | Email | Mật khẩu |
| :--- | :--- | :--- |
| **Admin** | `admin@techsale.vn` | `Admin@123` |
| **Khách hàng** | `khach@techsale.vn` | `Khach@123` |

---

## 3. Khởi chạy Môi trường Phát triển (Local Dev)

### Bước 1: Khởi động PostgreSQL 16
```bash
# Với Docker Compose:
docker compose up -d postgres

# Hoặc với Podman:
podman run -d --name techsale-pg \
  -e POSTGRES_USER=techsale \
  -e POSTGRES_PASSWORD=techsale \
  -e POSTGRES_DB=techsale \
  -p 5432:5432 \
  docker.io/library/postgres:16-alpine

# Tạo thêm DB phục vụ integration tests:
podman exec techsale-pg createdb -U techsale techsale_test
```

### Bước 2: Chạy Backend (`apps/api`)
```bash
cd apps/api
cp .env.example .env
cargo run --bin seed   # Tạo tài khoản, 20 sản phẩm mẫu, ảnh SVG và đơn hàng mẫu
cargo run              # API chạy tại http://localhost:8080
```
- **Health Check:** `http://localhost:8080/health`
- **Swagger UI:** `http://localhost:8080/swagger-ui`
- **OpenAPI Spec:** `http://localhost:8080/api-docs/openapi.json`

### Bước 3: Chạy Frontend (`apps/web`)
```bash
cd apps/web
cp .env.example .env.local
pnpm install
pnpm gen:api           # (Tùy chọn) Sinh lại src/types/api.d.ts từ OpenAPI của Backend
pnpm dev               # Storefront chạy tại http://localhost:3000
```

---

## 4. Kiểm thử Tự động (Tests & Quality Checks)

```bash
# Backend: Clippy + Unit & Integration Tests (chạy tuần tự để tránh đụng DB test)
cd apps/api
cargo clippy --all-targets -- -D warnings
cargo test -- --test-threads=1

# Frontend: Lint + TypeScript + Production Build
cd apps/web
pnpm lint
pnpm exec tsc --noEmit
pnpm build
```

---

## 5. Biến Môi trường & Chuyển sang Dịch vụ Production

### `apps/api/.env`
- **Mặc định Dev (không cần tài khoản bên thứ 3):**
  - `PAYMENT_PROVIDER=mock`: Dùng cổng thanh toán mô phỏng `/thanh-toan/mo-phong`, ký HMAC-SHA256 bằng `MOCK_PAYMENT_SECRET` và gọi cùng pipeline xử lý Webhook.
  - Để trống `R2_*`: Ảnh upload lưu trực tiếp tại `apps/api/uploads/` và phục vụ tại `/uploads/*`.
  - Để trống `RESEND_API_KEY`: Email xác nhận đơn hàng được ghi log qua `tracing`.
- **Chuyển sang Production (PayOS, Cloudflare R2, Resend):**
  - **PayOS:** Đặt `PAYMENT_PROVIDER=payos`, điền `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`. Cấu hình Webhook URL trên PayOS trỏ về `https://api.yourdomain.com/api/v1/webhooks/payment`.
  - **Cloudflare R2:** Điền `R2_ACCOUNT_ID`, `R2_ACCESS_KEY`, `R2_SECRET_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL` (cấu hình CORS trên R2 Bucket cho phép `PUT` từ domain Frontend).
  - **Resend:** Điền `RESEND_API_KEY` và `RESEND_FROM`.
  - Đặt `COOKIE_SECURE=true` và `JWT_SECRET` chuỗi ngẫu nhiên tối thiểu 32 ký tự.

---

## 6. Hướng dẫn Triển khai Production (Tham khảo)

1. **Database:** Tạo PostgreSQL 16+ trên **Neon** hoặc **Supabase**, lấy `DATABASE_URL` (nhớ bật extension `pg_trgm` — migration khởi tạo sẽ tự chạy khi API boot).
2. **Backend (`apps/api`):** Build bằng `apps/api/Dockerfile` (multi-stage `cargo-chef` + `debian:bookworm-slim`) lên **Fly.io** hoặc **Railway**.
3. **Frontend (`apps/web`):** Deploy lên **Vercel**, thiết lập `API_INTERNAL_URL` trỏ về URL Backend Production để Next.js Rewrites chuyển tiếp `/api/v1/*` và Proxy guard bảo vệ route `/admin/*`, `/tai-khoan/*`, `/thanh-toan`.
