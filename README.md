<div align="center">

# techSale — Electronics E-Commerce Platform

**A retail platform for genuine electronics and technology devices**<br>
A **decoupled monorepo** combining **Next.js 16 (App Router)** and **Rust (Axum + SQLx + PostgreSQL 16)**, with end-to-end type safety via **OpenAPI 3.1**.

![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?style=flat-square&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwind-css&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-Axum_0.8-DEA584?style=flat-square&logo=rust&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![OpenAPI](https://img.shields.io/badge/OpenAPI-3.1_(utoipa)-6BA539?style=flat-square&logo=openapiinitiative&logoColor=white)

**Language:** **English** · [Tiếng Việt](README.vi.md)

</div>

---

## Table of Contents

- [1. Overview & Core Features](#1-overview--core-features)
- [2. System Architecture](#2-system-architecture)
- [3. Tech Stack](#3-tech-stack)
- [4. Design System & Stitch Showcase](#4-design-system--stitch-showcase)
- [5. Monorepo Structure](#5-monorepo-structure)
- [6. Local Development](#6-local-development)
- [7. Testing & Code Quality](#7-testing--code-quality)
- [8. Environment & Production Integration](#8-environment--production-integration)
- [9. Project Specifications](#9-project-specifications)

---

## 1. Overview & Core Features

**techSale** addresses the specific needs of electronics retail (laptops, phones, tablets, accessories) with a **Product–Variant (SKU)** data model and strict inventory control.

### Storefront & Customer Experience

- **Home & product discovery:** spotlight hero, two-level quick categories (recursive CTE), global search with instant suggestions (`300ms` debounce; search by name, brand or SKU).
- **URL-synced filtering and pagination:** filter by brand, preset/custom price range, stock availability and price/recency sorting — two-way synchronisation with `nuqs`.
- **Product detail page (PDP):** two-axis variant selector (`Configuration` × `Color`) that disables unavailable combinations and updates price, discount, SKU, stock and colour-specific images instantly; key–value specification table.
- **Smart cart & cart merge:** guest cart persisted in `LocalStorage` with Zustand, automatically merged into the database on login, with adjustment warnings when a variant is out of stock or no longer sold (cart hygiene).
- **Checkout & order tracking:** **COD** and **online payment (PayOS / Mock VietQR)**, multi-address book, order progress stepper and automatic cancellation of timed-out `PENDING` orders.

### Admin (`/admin`)

- **Overview dashboard:** four KPIs (today / 7 days / 30 days), daily revenue chart (`Recharts`), low-stock variants (`stock <= 5`) and new orders awaiting processing.
- **Category, brand and product management:** a four-section form with direct image upload (presigned URLs for Cloudflare R2 or local disk), dynamic specification entry and a **SKU Matrix** with inline validation.
- **State-machine order processing:** only valid transitions are shown (`PENDING -> CONFIRMED -> SHIPPING -> DELIVERED / RETURNED`), COD orders are marked `PAID` on delivery, and raw webhook payloads are kept as JSON logs.

### Data Integrity & Security

- **No negative stock (concurrency control):** stock is decremented with a single atomic statement `UPDATE product_variants ... WHERE is_active = TRUE AND stock_quantity >= $1 RETURNING sale_price` inside an ACID transaction; prices from the client are never trusted.
- **Webhook & cron safety:** HMAC-SHA256 signature verification, idempotency via `UNIQUE (provider_tx_id)`, automatic restock of online orders unpaid after 15 minutes (atomic `payment_status = 'UNPAID'` check).
- **Authentication & authorisation:** `Argon2id` password hashing, JWT in `HttpOnly` + `SameSite=Lax` cookies, `is_active` and `role` rechecked against the database through `CurrentUser` / `AdminUser` extractors and the Next.js `proxy.ts`.

---

## 2. System Architecture

```mermaid
flowchart TB
    Browser["Browser / Mobile (Next.js 16 App Router)"]
    NextProxy["Next.js Rewrites (/api/v1/* & /uploads/*) + Proxy Guard"]
    Axum["Rust API Server (Axum 0.8 + Tokio + utoipa)"]
    Cron["Expiration Worker (120s interval)<br/>Cancel & restock ONLINE orders after 15m"]
    PG[("PostgreSQL 16<br/>12 tables • JSONB • GIN pg_trgm • ACID")]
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

## 3. Tech Stack

| Layer | Technologies | Role |
| :--- | :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript | SSR/ISR for SEO (`generateMetadata`), CSR for Admin and Portal |
| **UI & styling** | Tailwind CSS v4, `shadcn/ui` (`@base-ui/react`), Lucide Icons | **Precision Tech Minimalism**, `Be Vietnam Pro` and `JetBrains Mono` |
| **State & forms** | TanStack Query v5, Zustand, `nuqs`, React Hook Form, Zod | API cache, guest cart persistence, URL filter sync, SKU matrix validation |
| **API type safety** | `utoipa` (backend) → `openapi-typescript` + `openapi-fetch` | `src/types/api.d.ts` generated from `/api-docs/openapi.json` |
| **Backend** | Rust, Axum 0.8, Tokio, SQLx (PostgreSQL), `validator` | High-performance REST API compiled to a single lightweight binary |
| **Auth & security** | `argon2`, `jsonwebtoken`, `hmac`, `sha2`, `axum-extra` | Argon2id hashing, HttpOnly JWT cookies, HMAC-SHA256 webhooks |
| **Database** | PostgreSQL 16 (`pg_trgm`, `JSONB`, native `ENUM`) | ACID transactions, partial indexes, full-text/trigram search |

---

## 4. Design System & Stitch Showcase

The interface follows **Precision Tech Minimalism** (light mode by default, Tech Cobalt `#2563EB`, Deal Red `#DC2626`, `tabular-nums` for all monetary and stock figures). All 12 desktop and mobile reference screens were designed with **Google Stitch MCP** and are stored in [`design/stitch/`](design/stitch/README.md).

| Storefront Home (Desktop) | Product Detail (PDP) | Admin Dashboard |
| :---: | :---: | :---: |
| ![techSale home](design/stitch/01-home.png) | ![techSale product detail](design/stitch/03-pdp.png) | ![techSale admin dashboard](design/stitch/08-admin-dashboard.png) |

---

## 5. Monorepo Structure

```text
techSale/
├── apps/
│   ├── api/                           # Rust backend (Axum + SQLx + utoipa)
│   │   ├── migrations/                # SQLx PostgreSQL 16 migrations
│   │   ├── src/
│   │   │   ├── bin/seed.rs            # Seed script: sample data & SVG images
│   │   │   ├── config.rs              # Env config, AppState, fail-fast guards
│   │   │   ├── error.rs               # AppError -> JSON envelope normalisation
│   │   │   ├── jobs/expiration.rs     # Restocks orders unpaid after 15 minutes
│   │   │   ├── middleware/            # JWT auth extractors & rate limiter
│   │   │   ├── modules/               # auth, catalog, cart, orders, payments, admin
│   │   │   └── providers/             # PayOS/Mock, R2/Local storage, Resend/LogMailer
│   │   ├── tests/api_tests.rs         # Unit & integration tests (concurrency, idempotency)
│   │   └── Dockerfile                 # Multi-stage cargo-chef production build
│   └── web/                           # Next.js 16 App Router (TypeScript)
│       ├── public/images/products/    # SVG illustrations for 20 sample products
│       └── src/
│           ├── app/
│           │   ├── (storefront)/      # Home, Category, Search, PDP, Cart, Account
│           │   ├── (auth)/            # Login, Register (+ guest cart merge)
│           │   ├── thanh-toan/        # Checkout, mock payment gateway, result
│           │   └── admin/             # Dashboard, Categories, Brands, Products, Orders
│           ├── components/            # ui/ (shadcn), shared/, storefront/, admin/
│           ├── hooks/                 # use-auth.ts, use-cart.ts
│           ├── lib/                   # api-client.ts, server-api.ts, format.ts, slugify.ts
│           ├── stores/                # guest-cart.store.ts (Zustand persist)
│           ├── types/api.d.ts         # Auto-generated from OpenAPI 3.1
│           └── proxy.ts               # Route guard for /admin, /tai-khoan, /thanh-toan
├── design/                            # DESIGN.md, UI spec & 12 Stitch screens
├── doc/                               # PRD, DB schema, API spec, flows, tech stack
├── docker-compose.yml                 # PostgreSQL 16 + Mailpit for local development
└── README.md
```

---

## 6. Local Development

### Prerequisites

- **Rust** (`cargo`, `rustc` 1.85+ / edition 2024)
- **Node.js** 20+ and **pnpm** 10+
- **Docker** (or **Podman**) to run PostgreSQL 16

### Step 1: Start PostgreSQL 16

```bash
# Option 1: Docker Compose
docker compose up -d postgres

# Option 2: Podman
podman run -d --name techsale-pg \
  -e POSTGRES_USER=techsale \
  -e POSTGRES_PASSWORD=techsale \
  -e POSTGRES_DB=techsale \
  -p 5432:5432 \
  docker.io/library/postgres:16-alpine

# Separate database for integration tests
podman exec techsale-pg createdb -U techsale techsale_test
```

### Step 2: Run the backend (`apps/api`)

```bash
cd apps/api
cp .env.example .env

# Load sample data (admin/customer accounts, categories, brands, 20 products and 64 SVG images)
cargo run --bin seed

# Start the API server at http://localhost:8080
cargo run
```

- **Health check:** `http://localhost:8080/health`
- **Swagger UI:** `http://localhost:8080/swagger-ui`
- **OpenAPI spec:** `http://localhost:8080/api-docs/openapi.json`

### Step 3: Run the frontend (`apps/web`)

```bash
cd apps/web
cp .env.example .env.local
pnpm install

# (Optional) Regenerate TypeScript types after changing the Rust API
pnpm gen:api

# Start the storefront and admin at http://localhost:3000
pnpm dev
```

### Demo accounts (created by `seed`)

| Role | Email | Password | Notes |
| :--- | :--- | :--- | :--- |
| **Administrator (`ADMIN`)** | `admin@techsale.vn` | `Admin@123` | Full access to `/admin/*` |
| **Customer (`USER`)** | `khach@techsale.vn` | `Khach@123` | Includes a default address and a sample order |

---

## 7. Testing & Code Quality

### Backend (Rust)

> Use `--test-threads=1` so integration tests share the `techsale_test` database sequentially without `TRUNCATE` conflicts.

```bash
cd apps/api
cargo clippy --all-targets -- -D warnings
cargo test -- --test-threads=1
```

Coverage includes the order state machine, Mock/PayOS HMAC verification, cookie auth flow, COD checkout, **concurrent stock contention (`stock = 1`, two parallel requests → one `201`, one `409`)**, double cancellation restocking only once, webhook idempotency and the expired-order restock job.

### Frontend (Next.js)

```bash
cd apps/web
pnpm lint
pnpm exec tsc --noEmit
pnpm build
```

---

## 8. Environment & Production Integration

### Development vs production (`apps/api/.env`)

| Config group | Local dev default | Production |
| :--- | :--- | :--- |
| **Environment** | `APP_ENV=development`, `COOKIE_SECURE=false` | `APP_ENV=production`, `COOKIE_SECURE=true`, `JWT_SECRET` (at least 32 random characters) |
| **Payments** | `PAYMENT_PROVIDER=mock` (`/thanh-toan/mo-phong` signs real HMAC) | `PAYMENT_PROVIDER=payos` plus `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` |
| **Image storage** | Leave `R2_*` empty (files in `apps/api/uploads/`, magic-byte validation) | Set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY`, `R2_SECRET_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL` |
| **Email** | Leave `RESEND_API_KEY` empty (console output via `LogMailer`) | Set `RESEND_API_KEY` and `RESEND_FROM` |
| **Reverse proxy** | `TRUST_PROXY=false` | Set `TRUST_PROXY=true` behind Nginx / Cloudflare / Fly Proxy |

> **Safety note:** with `APP_ENV=production`, the Rust server uses **fail-fast** — it refuses to start with the default `JWT_SECRET`, disabled `COOKIE_SECURE`, `PAYMENT_PROVIDER=mock` or missing PayOS keys.

### Suggested production setup

1. **PostgreSQL:** provision **Neon** or **Supabase**; migrations in `apps/api/migrations/` run automatically on startup.
2. **Backend:** build the image from [`apps/api/Dockerfile`](apps/api/Dockerfile) (multi-stage `cargo-chef` + `debian:bookworm-slim`). CI pushes it to GHCR; deployment is left to the platform of your choice.
3. **Frontend:** deploy `apps/web` to **Vercel** and set `API_INTERNAL_URL` to the backend domain so Next.js rewrites and the proxy share a single origin.

### CI pipeline (GitHub Actions → GHCR)

GitHub Actions runs quality checks and packages the API as a Docker image; it does **not** deploy automatically.

**CI** — `.github/workflows/ci.yml` (every PR and push to `main`):

- `api-quality`: Postgres 16 service plus a dedicated `techsale_test` database, `cargo clippy --all-targets -- -D warnings`, `cargo test -- --test-threads=1` (serial execution is required because tests share a database and call `TRUNCATE`).
- `web-quality`: pnpm 12.26.0 with Node 22, `pnpm install --frozen-lockfile`, `pnpm lint`, `tsc --noEmit`, `pnpm build`.
- `api-image` (on `main` only, after the two jobs above): builds from `apps/api/Dockerfile` with `apps/api` as context and GHA cache, then pushes `ghcr.io/ptcuong-1102/techsale/api:sha-<7 chars>`, `:main` and `:latest`.

The image is public at `ghcr.io/ptcuong-1102/techsale/api`. Pull and run it manually:

```bash
docker pull ghcr.io/ptcuong-1102/techsale/api:latest
docker run --env-file apps/api/.env -p 8080:8080 ghcr.io/ptcuong-1102/techsale/api:latest
```

Tag convention: `sha-<7>` (immutable, for rollback), `main`, `latest`. The API runs as a non-root user, uses `/app/uploads` for uploads and exposes `HEALTHCHECK /health`.

Branch protection on `main` requires the `API — clippy & tests` and `Web — lint, types & build` checks before merging.

---

## 9. Project Specifications

The linked specification documents are currently written in Vietnamese.

- [Product Requirements Document (PRD)](doc/techsale_prd.md)
- [Architecture & Tech Stack](doc/techsale_tech_stack.md)
- [Database Design & ERD](doc/techsale_database_schema.md)
- [REST API Endpoints](doc/techsale_api_spec.md)
- [Application Flows](doc/techsale_application_flows.md)
- [Design System](design/DESIGN.md)
- [UI Specification & Screen Flows](design/techsale_ui_spec_and_flows.md)