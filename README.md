<div align="center">

# techSale — Electronics E-Commerce Platform

**Nền tảng Thương mại Điện tử bán lẻ Thiết bị Điện tử & Công nghệ Chính hãng**  
Kiến trúc **Decoupled Monorepo** kết hợp **Next.js 16 (App Router)** và **Rust (Axum + SQLx + PostgreSQL 16)** với chuẩn **End-to-End Type-Safety** qua OpenAPI 3.1.

![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?style=flat-square&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwind-css&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-Axum_0.8-DEA584?style=flat-square&logo=rust&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![OpenAPI](https://img.shields.io/badge/OpenAPI-3.1_(utoipa)-6BA539?style=flat-square&logo=openapiinitiative&logoColor=white)

</div>

---

## Mục lục

- [1. Tổng quan & Tính năng Cốt lõi](#1-tổng-quan--tính-năng-cốt-lõi)
- [2. Kiến trúc Hệ thống](#2-kiến-trúc-hệ-thống)
- [3. Công nghệ Sử dụng (Tech Stack)](#3-công-nghệ-sử-dụng-tech-stack)
- [4. Giao diện & Hệ thống Thiết kế (Stitch Showcase)](#4-giao-diện--hệ-thống-thiết-kế-stitch-showcase)
- [5. Cấu trúc Thư mục Monorepo](#5-cấu-trúc-thư-mục-monorepo)
- [6. Hướng dẫn Khởi chạy Local](#6-hướng-dẫn-khởi-chạy-local)
- [7. Kiểm thử & Chất lượng Mã nguồn](#7-kiểm-thử--chất-lượng-mã-nguồn)
- [8. Biến Môi trường & Tích hợp Production](#8-biến-môi-trường--tích-hợp-production)
- [9. Tài liệu Đặc tả Dự án](#9-tài-liệu-đặc-tả-dự-án)

---

## 1. Tổng quan & Tính năng Cốt lõi

**techSale** giải quyết bài toán đặc thù của ngành bán lẻ thiết bị điện tử (Laptop, Điện thoại, Máy tính bảng, Phụ kiện) với mô hình dữ liệu **Product – Variant (SKU)** và cơ chế kiểm soát tồn kho nghiêm ngặt:

### Storefront & Trải nghiệm Khách hàng
- **Trang chủ & Khám phá sản phẩm:** Hero spotlight, danh mục nhanh 2 cấp (recursive CTE), thanh tìm kiếm toàn cục có gợi ý nhanh (debounce `300ms`, tìm theo tên, thương hiệu hoặc mã SKU).
- **Lọc & Phân trang đồng bộ URL:** Lọc đa tiêu chí theo thương hiệu, khoảng giá preset/tự nhập, tình trạng còn hàng, sắp xếp giá/mới nhất — đồng bộ 2 chiều qua `nuqs`.
- **Trang Chi tiết Sản phẩm (PDP):** Bộ chọn biến thể 2 trục (`Cấu hình` × `Màu sắc`) tự động khóa tổ hợp không khả dụng, cập nhật tức thì giá bán, % giảm giá, mã SKU, tồn kho và ảnh theo màu; bảng thông số kỹ thuật chuẩn Key-Value.
- **Giỏ hàng thông minh & Hợp nhất (Cart Merge):** Lưu giỏ hàng tạm cho Guest trong `LocalStorage` (Zustand) và tự động hợp nhất vào DB khi đăng nhập, kèm cảnh báo điều chỉnh nếu vượt tồn kho hoặc ngừng kinh doanh (Cart Hygiene).
- **Thanh toán & Theo dõi Đơn hàng:** Hỗ trợ **COD** và **Thanh toán Online (PayOS / Mock VietQR)**, sổ địa chỉ giao hàng nhiều địa chỉ, theo dõi tiến trình đơn hàng (Order Stepper) và tự hủy đơn khi đang `PENDING`.

### Hệ thống Quản trị (`/admin`)
- **Dashboard Tổng quan:** 4 chỉ số KPI (lọc theo Hôm nay / 7 ngày / 30 ngày), biểu đồ doanh thu theo ngày (`Recharts`), danh sách biến thể sắp hết hàng (`stock <= 5`) và đơn hàng mới cần xử lý.
- **Quản lý Danh mục, Thương hiệu & Sản phẩm:** Form 4 phần tách biệt kèm Upload ảnh trực tiếp (Presigned URL cho Cloudflare R2 hoặc Local Disk), trình nhập thông số kỹ thuật động và **SKU Matrix** kiểm tra lỗi tại chỗ.
- **Xử lý Đơn hàng theo State Machine:** Chỉ hiển thị các nút chuyển trạng thái hợp lệ (`PENDING -> CONFIRMED -> SHIPPING -> DELIVERED / RETURNED`), tự động ghi nhận `PAID` khi giao thành công đơn COD và tra cứu log JSON Webhook (`raw_webhook_payload`).

### An toàn Dữ liệu & Bảo mật
- **Chống bán âm kho (Concurrency Control):** Trừ tồn kho bằng câu lệnh nguyên tử `UPDATE product_variants ... WHERE is_active = TRUE AND stock_quantity >= $1 RETURNING sale_price` bên trong ACID Transaction; không bao giờ tin giá tiền từ Client.
- **Bảo mật Webhook & Cronjob:** Xác thực chữ ký HMAC-SHA256, chống xử lý trùng qua `UNIQUE (provider_tx_id)` (Idempotency), tự động hoàn kho đơn thanh toán Online quá hạn 15 phút (kiểm tra nguyên tử `payment_status = 'UNPAID'`).
- **Xác thực & Phân quyền:** Mật khẩu băm `Argon2id`, JWT lưu trong `HttpOnly` + `SameSite=Lax` Cookie, kiểm tra lại `is_active` và `role` ở DB qua `CurrentUser` / `AdminUser` extractor và Next.js `proxy.ts`.

---

## 2. Kiến trúc Hệ thống

```mermaid
flowchart TB
    Browser["Browser / Mobile (Next.js 16 App Router)"]
    NextProxy["Next.js Rewrites (/api/v1/* & /uploads/*) + Proxy Guard"]
    Axum["Rust API Server (Axum 0.8 + Tokio + utoipa)"]
    Cron["Expiration Worker (120s interval)<br/>Hủy & hoàn kho đơn ONLINE quá hạn 15p"]
    PG[("PostgreSQL 16<br/>12 bảng • JSONB • GIN pg_trgm • ACID")]
    Payment["PaymentProvider Trait<br/>(PayOS VietQR / Mock HMAC Gateway)"]
    Storage["StorageProvider Trait<br/>(Cloudflare R2 / Local Disk + Magic Bytes Check)"]
    Mailer["Mailer Trait<br/>(Resend API / Console LogMailer)"]

    Browser <-->|"Same-origin HTTP + HttpOnly Cookie"| NextProxy
    NextProxy <-->|"REST JSON"| Axum
    Axum <-->|"SQLx Pool"| PG
    Cron <-->|"Atomic Tx"| PG
    Axum --> Payment
    Axum --> Storage
    Axum --> Mailer
```

---

## 3. Công nghệ Sử dụng (Tech Stack)

| Tầng hệ thống | Công nghệ & Thư viện | Vai trò chính |
| :--- | :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript | SSR/ISR cho SEO (`generateMetadata`), CSR cho Admin & Portal |
| **UI & Styling** | Tailwind CSS v4, `shadcn/ui` (`@base-ui/react`), Lucide Icons | Thiết kế **Precision Tech Minimalism**, font `Be Vietnam Pro` & `JetBrains Mono` |
| **State & Form** | TanStack Query v5, Zustand, `nuqs`, React Hook Form, Zod | Cache API, Guest Cart persist, đồng bộ filter URL, validate SKU Matrix |
| **API Type-Safety** | `utoipa` (Backend) $\rightarrow$ `openapi-typescript` + `openapi-fetch` | Sinh tự động `src/types/api.d.ts` từ `/api-docs/openapi.json` |
| **Backend** | Rust, Axum 0.8, Tokio, SQLx (PostgreSQL), `validator` | REST API hiệu năng cao, compile thành single binary nhẹ |
| **Auth & Security** | `argon2`, `jsonwebtoken`, `hmac`, `sha2`, `axum-extra` | Argon2id password hash, JWT HttpOnly Cookie, HMAC-SHA256 Webhook |
| **Database** | PostgreSQL 16 (`pg_trgm`, `JSONB`, Native `ENUM`) | ACID Transaction, Partial Indexes, Full-text/Trigram search |

---

## 4. Giao diện & Hệ thống Thiết kế (Stitch Showcase)

Hệ thống giao diện tuân thủ chuẩn **Precision Tech Minimalism** (Light Mode chủ đạo, Tech Cobalt `#2563EB`, Deal Red `#DC2626`, `tabular-nums` cho mọi số liệu tiền tệ/tồn kho). Toàn bộ 12 màn hình tham chiếu Desktop & Mobile được thiết kế bằng **Google Stitch MCP** và lưu tại [`design/stitch/`](design/stitch/README.md).

| Trang chủ Storefront (Desktop) | Chi tiết Sản phẩm (PDP) | Admin Dashboard |
| :---: | :---: | :---: |
| ![Trang chủ techSale](design/stitch/01-home.png) | ![Chi tiết sản phẩm techSale](design/stitch/03-pdp.png) | ![Admin Dashboard techSale](design/stitch/08-admin-dashboard.png) |

---

## 5. Cấu trúc Thư mục Monorepo

```text
techSale/
├── apps/
│   ├── api/                           # Rust Backend (Axum + SQLx + utoipa)
│   │   ├── migrations/                # SQLx PostgreSQL 16 migrations
│   │   ├── src/
│   │   │   ├── bin/seed.rs            # Script khởi tạo dữ liệu mẫu & ảnh SVG
│   │   │   ├── config.rs              # Config env, AppState & fail-fast guards
│   │   │   ├── error.rs               # Chuẩn hóa AppError -> JSON Envelope
│   │   │   ├── jobs/expiration.rs     # Cronjob hoàn kho đơn quá hạn 15 phút
│   │   │   ├── middleware/            # JWT Auth extractors & Rate Limiter
│   │   │   ├── modules/               # auth, catalog, cart, orders, payments, admin
│   │   │   └── providers/             # PayOS/Mock, R2/Local Storage, Resend/LogMailer
│   │   ├── tests/api_tests.rs         # Unit & Integration tests (concurrency, idempotency)
│   │   └── Dockerfile                 # Multi-stage cargo-chef production build
│   └── web/                           # Next.js 16 App Router (TypeScript)
│       ├── public/images/products/    # Ảnh minh họa SVG cho 20 sản phẩm mẫu
│       └── src/
│           ├── app/
│           │   ├── (storefront)/      # Trang chủ, Danh mục, Tìm kiếm, PDP, Giỏ hàng, Tài khoản
│           │   ├── (auth)/            # Đăng nhập, Đăng ký (+ Merge Guest Cart)
│           │   ├── thanh-toan/        # Checkout, Cổng thanh toán mô phỏng, Kết quả
│           │   └── admin/             # Dashboard, Danh mục, Thương hiệu, Sản phẩm, Đơn hàng
│           ├── components/            # ui/ (shadcn), shared/, storefront/, admin/
│           ├── hooks/                 # use-auth.ts, use-cart.ts
│           ├── lib/                   # api-client.ts, server-api.ts, format.ts, slugify.ts
│           ├── stores/                # guest-cart.store.ts (Zustand persist)
│           ├── types/api.d.ts         # Auto-generated từ OpenAPI 3.1
│           └── proxy.ts               # Bảo vệ route /admin, /tai-khoan, /thanh-toan
├── design/                            # DESIGN.md, UI Spec & 12 màn hình Stitch
├── doc/                               # PRD, DB Schema, API Spec, Application Flows, Tech Stack
├── docker-compose.yml                 # PostgreSQL 16 + Mailpit cho Local Dev
└── README.md
```

---

## 6. Hướng dẫn Khởi chạy Local

### Yêu cầu tiên quyết
- **Rust** (`cargo`, `rustc` 1.85+ / edition 2024)
- **Node.js** 20+ & **pnpm** 10+
- **Docker** (hoặc **Podman**) để chạy PostgreSQL 16

### Bước 1: Khởi động PostgreSQL 16
```bash
# Cách 1: Docker Compose
docker compose up -d postgres

# Cách 2: Podman
podman run -d --name techsale-pg \
  -e POSTGRES_USER=techsale \
  -e POSTGRES_PASSWORD=techsale \
  -e POSTGRES_DB=techsale \
  -p 5432:5432 \
  docker.io/library/postgres:16-alpine

# Tạo database riêng cho Integration Tests
podman exec techsale-pg createdb -U techsale techsale_test
```

### Bước 2: Chạy Backend (`apps/api`)
```bash
cd apps/api
cp .env.example .env

# Nạp dữ liệu mẫu (tài khoản Admin/Khách, danh mục, thương hiệu, 20 sản phẩm & 64 ảnh SVG)
cargo run --bin seed

# Khởi chạy API Server tại http://localhost:8080
cargo run
```
- **Health Check:** `http://localhost:8080/health`
- **Swagger UI:** `http://localhost:8080/swagger-ui`
- **OpenAPI Spec:** `http://localhost:8080/api-docs/openapi.json`

### Bước 3: Chạy Frontend (`apps/web`)
```bash
cd apps/web
cp .env.example .env.local
pnpm install

# (Tùy chọn) Đồng bộ lại TypeScript types khi thay đổi API Rust
pnpm gen:api

# Khởi chạy Storefront & Admin tại http://localhost:3000
pnpm dev
```

### Tài khoản Demo (tạo sẵn bởi `seed`)

| Vai trò | Email | Mật khẩu | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Quản trị viên (`ADMIN`)** | `admin@techsale.vn` | `Admin@123` | Truy cập đầy đủ `/admin/*` |
| **Khách hàng (`USER`)** | `khach@techsale.vn` | `Khach@123` | Kèm 1 địa chỉ mặc định & đơn hàng mẫu |

---

## 7. Kiểm thử & Chất lượng Mã nguồn

### Backend (Rust)
> Chạy `--test-threads=1` để các bài integration test chia sẻ database `techsale_test` tuần tự mà không xung đột `TRUNCATE`.

```bash
cd apps/api
cargo clippy --all-targets -- -D warnings
cargo test -- --test-threads=1
```
Bộ test bao phủ: State Machine đơn hàng, xác thực HMAC Mock/PayOS, luồng Auth Cookie, Checkout COD, **kiểm thử tranh chấp tồn kho đồng thời (`stock = 1`, 2 request song song $\rightarrow$ 1 `201`, 1 `409`)**, hủy đơn đồng thời chỉ hoàn kho 1 lần, Webhook Idempotency, và Cronjob hoàn kho đơn quá hạn.

### Frontend (Next.js)
```bash
cd apps/web
pnpm lint
pnpm exec tsc --noEmit
pnpm build
```

---

## 8. Biến Môi trường & Tích hợp Production

### Chế độ Dev vs Production (`apps/api/.env`)

| Nhóm cấu hình | Mặc định Local Dev | Chuyển sang Production |
| :--- | :--- | :--- |
| **Môi trường** | `APP_ENV=development`, `COOKIE_SECURE=false` | `APP_ENV=production`, `COOKIE_SECURE=true`, `JWT_SECRET` ($\ge 32$ ký tự ngẫu nhiên) |
| **Thanh toán** | `PAYMENT_PROVIDER=mock` (`/thanh-toan/mo-phong` ký HMAC thật) | `PAYMENT_PROVIDER=payos` + điền `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` |
| **Lưu trữ ảnh** | Để trống `R2_*` (lưu tại `apps/api/uploads/`, kiểm tra magic bytes) | Điền `R2_ACCOUNT_ID`, `R2_ACCESS_KEY`, `R2_SECRET_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL` |
| **Email** | Để trống `RESEND_API_KEY` (ghi log console qua `LogMailer`) | Điền `RESEND_API_KEY` và `RESEND_FROM` |
| **Reverse Proxy** | `TRUST_PROXY=false` | Đặt `TRUST_PROXY=true` nếu đứng sau Nginx/Cloudflare/Fly Proxy |

> **Lưu ý an toàn:** Khi `APP_ENV=production`, server Rust áp dụng cơ chế **fail-fast** — từ chối khởi động nếu dùng `JWT_SECRET` mặc định, tắt `COOKIE_SECURE`, dùng `PAYMENT_PROVIDER=mock` hoặc thiếu bộ key PayOS.

### Gợi ý Triển khai Production
1. **PostgreSQL:** Khởi tạo trên **Neon** hoặc **Supabase**; migration trong `apps/api/migrations/` sẽ tự động chạy khi server khởi động.
2. **Backend:** Build Docker image từ [`apps/api/Dockerfile`](apps/api/Dockerfile) (multi-stage `cargo-chef` + `debian:bookworm-slim`) và deploy lên **Fly.io** hoặc **Railway**.
3. **Frontend:** Deploy `apps/web` lên **Vercel**, cấu hình `API_INTERNAL_URL` trỏ tới domain API Backend để Next.js Rewrites & Proxy hoạt động đồng nhất origin.

### Pipeline CI/CD (GitHub Actions → GHCR → Fly.io / Vercel)

Repo dùng GitHub Actions làm engine CI/CD, artifacts Docker được đẩy lên **GHCR** rồi Fly.io deploy từ image đó.

**CI** — `.github/workflows/ci.yml` (mọi PR + push `main`):
- `api-quality`: Postgres 16 service + DB riêng `techsale_test`, `cargo clippy --all-targets -- -D warnings`, `cargo test -- --test-threads=1` (bắt buộc chạy tuần tự vì test dùng chung DB và `TRUNCATE`).
- `web-quality`: pnpm 12.26.0 + Node 22, `pnpm install --frozen-lockfile`, `pnpm lint`, `tsc --noEmit`, `pnpm build`.
- `api-image` (chỉ trên `main`, sau 2 job trên): build từ `apps/api/Dockerfile` với context `apps/api`, cache GHA, push `ghcr.io/ptcuong-1102/techsale/api:sha-<7 ký tự>`, `:main`, `:latest`.

**CD** — `.github/workflows/deploy-api.yml`: chạy sau CI `main` thành công (hoặc `workflow_dispatch`), dùng `flyctl deploy --app $FLY_APP --image <image>:sha-<sha>` rồi smoke `GET /health` (tối đa 20 lần, mỗi lần cách 5s). Rollback bằng cách Deploy lại image tag của commit trước.

**Vercel:** import repo, auto preview trên PR và prod trên `main`; set env `API_INTERNAL_URL=https://<fly-app>.fly.dev` **trước khi build** (giá trị được bake vào `next.config.ts`, `proxy.ts`, `server-api.ts`) cùng các biến `NEXT_PUBLIC_*`.

**Thiết lập lần đầu (làm tay, chỉ 1 lần):**
```bash
# 1. Fly.io: tạo app (region nên gần Neon DB) và secrets
fly apps create techsale-api   # hoặc: flyctl apps create techsale-api
fly secrets set -a techsale-api \
  DATABASE_URL='postgres://<neon-user>:<neon-pass>@<neon-host>/neondb?sslmode=require' \
  JWT_SECRET='<ngẫu nhiên >= 32 ký tự>' \
  APP_ENV=production COOKIE_SECURE=true TRUST_PROXY=true \
  WEB_PUBLIC_URL='https://<domain-vercel>' \
  API_PUBLIC_URL='https://techsale-api.fly.dev' \
  CORS_ORIGIN='https://<domain-vercel>' \
  PAYMENT_PROVIDER=payos PAYOS_CLIENT_ID='...' PAYOS_API_KEY='...' PAYOS_CHECKSUM_KEY='...' \
  R2_ACCOUNT_ID='...' R2_ACCESS_KEY='...' R2_SECRET_KEY='...' R2_BUCKET='...' R2_PUBLIC_URL='...' \
  RESEND_API_KEY='...' RESEND_FROM='techSale <no-reply@techsale.vn>'
```

- GitHub repo **Secret**: `FLY_API_TOKEN` (tạo bằng `fly tokens create deploy`). Nếu chưa có, workflow deploy sẽ in warning và bỏ qua — CI vẫn chạy bình thường.
- GitHub repo **Variables** (tuỳ chọn): `FLY_APP` (mặc định `techsale-api`), `FLY_HEALTH_URL` (mặc định `https://$FLY_APP.fly.dev/health`).
- GHCR image đang **public** theo visibility của repo, nên Fly pull không cần token riêng. Nếu chuyển repo/package sang private, phải cấp cho Fly credential `read:packages` của GitHub.
- Nên bật branch protection cho `main`, bắt buộc 2 check `API — clippy & tests` và `Web — lint, types & build` trước khi merge.

---

## 9. Tài liệu Đặc tả Dự án

- [Tài liệu Yêu cầu Sản phẩm (PRD)](doc/techsale_prd.md)
- [Kiến trúc & Công nghệ (Tech Stack)](doc/techsale_tech_stack.md)
- [Thiết kế Cơ sở Dữ liệu & ERD](doc/techsale_database_schema.md)
- [Đặc tả REST API Endpoints](doc/techsale_api_spec.md)
- [Luồng Nghiệp vụ Chi tiết (Application Flows)](doc/techsale_application_flows.md)
- [Hệ thống Thiết kế (Design System)](design/DESIGN.md)
- [Đặc tả Giao diện & Luồng Màn hình (UI Spec)](design/techsale_ui_spec_and_flows.md)
