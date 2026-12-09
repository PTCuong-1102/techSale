# techSale — Nền tảng Thương mại Điện tử Thiết bị Điện tử (MVP)

**techSale** là website thương mại điện tử bán lẻ thiết bị điện tử (Laptop, Điện thoại, Máy tính bảng, Phụ kiện) theo kiến trúc **Decoupled Monorepo**:
- **Frontend (`apps/web`):** Next.js App Router, TypeScript, Tailwind CSS, `shadcn/ui`, TanStack Query, Zustand, `nuqs`, `openapi-fetch`, Recharts.
- **Backend (`apps/api`):** Rust, Axum 0.8, SQLx (PostgreSQL 16+), `utoipa` (OpenAPI 3.1 + Swagger UI), Argon2id, JWT HttpOnly Cookie.

## Khởi chạy nhanh (Local Development)

### 1. Khởi động PostgreSQL 16
```bash
# Với Docker Compose:
docker compose up -d postgres

# Hoặc với Podman:
podman run -d --name techsale-pg -e POSTGRES_USER=techsale -e POSTGRES_PASSWORD=techsale -e POSTGRES_DB=techsale -p 5432:5432 docker.io/library/postgres:16-alpine
```

### 2. Chạy Backend (`apps/api`)
```bash
cd apps/api
cp .env.example .env
cargo run --bin seed
cargo run
```
API chạy tại `http://localhost:8080`, Swagger UI tại `http://localhost:8080/swagger-ui`.

### 3. Chạy Frontend (`apps/web`)
```bash
cd apps/web
cp .env.example .env.local
pnpm install
pnpm dev
```
Storefront chạy tại `http://localhost:3000`.
