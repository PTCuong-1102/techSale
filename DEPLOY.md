# Deploy techSale bằng CLI: Supabase (DB) + Railway (API) + Vercel (web)

Mọi bước chạy từ máy local bằng CLI. Cần 1 lần đăng nhập tương tác cho mỗi nền tảng.

## Trạng thái triển khai (cập nhật tự động khi deploy)

- [x] Supabase project `techsale` (ref `vregwhxwqcefojhwetrp`, ap-southeast-1) — ACTIVE_HEALTHY
- [x] Schema đã áp lên Supabase (12 tables, có pg_trgm) + seed: 20 products, 16 categories, 2 users
- [x] Vercel project `tech-sale` đã link; env Production: NEXT_PUBLIC_SITE_URL/SITE_NAME/SUPPORT_*
- [x] Railway: **đã bỏ** (trial hết hạn, không miễn phí) → thay bằng **Render Free** `techsale-api.onrender.com` — **live**, `/health` OK
- [x] Cloudflare R2: **đã bỏ** (chưa enable được) → thay bằng **Supabase Storage** bucket public `uploads` (S3-compatible qua `STORAGE_ENDPOINT`)
- [x] Vercel production **Ready** (alias https://tech-sale-psi.vercel.app) — smoke test passed:
  homepage 200, /api/v1 qua rewrite 200, đăng nhập admin 200, cookie HttpOnly/Secure/SameSite=Lax
- [ ] Supabase Storage S3 keys (Dashboard > Storage > Access Keys) -> set STORAGE_ENDPOINT/R2_* trên Render
- [ ] PayOS keys -> APP_ENV=production (hiện staging + mock payment)
- [ ] Đổi mật khẩu admin mặc định `Admin@123`
- [ ] (Tùy chọn) Custom domain cho web + API prefix-free Render (`techsale-api.onrender.com`)
- [ ] PayOS keys: điền vào `~/.config/techsale/production.env` để bật APP_ENV=production

## 0. Công cụ

```bash
npm i -g --allow-scripts=@railway/cli,esbuild,workerd @railway/cli supabase wrangler
vercel --version   # đã đăng nhập: vercel whoami
railway login
supabase login     # chạy trong terminal thật (TTY) của bạn, hoặc đặt SUPABASE_ACCESS_TOKEN
wrangler login
```

Secret đã sinh sẵn ở `~/.config/techsale/production.env` (JWT_SECRET random, quyền 600).
Điền DATABASE_URL, PayOS, R2, Resend vào file đó trước khi deploy.

## 1. Supabase

```bash
supabase projects create techsale --region ap-southeast-1 --db-password '<DB_PASSWORD>'
supabase projects list            # lấy project-ref
supabase link --project-ref <REF>
supabase db push                  # chạy migration (có pg_trgm) - hoặc để API tự chạy lúc boot
```

DATABASE_URL cho API: **Session pooler** (port 5432, host `aws-0-ap-southeast-1.pooler.supabase.com`,
user `postgres.<REF>`). Tránh transaction pooler 6543 (advisory lock của migration).

## 2. Railway (API, apps/api/Dockerfile qua apps/api/railway.json)

```bash
cd apps/api
railway init --name techsale        # project
railway add --service api
source ~/.config/techsale/production.env
railway variables --service api --set DATABASE_URL="$DATABASE_URL"
railway variables --service api --set APP_ENV=production --set COOKIE_SECURE=true \
  --set JWT_SECRET="$JWT_SECRET" --set TRUST_PROXY=true --set DB_MAX_CONNECTIONS=10 \
  --set PAYMENT_PROVIDER=payos --set PAYOS_CLIENT_ID="$PAYOS_CLIENT_ID" \
  --set PAYOS_API_KEY="$PAYOS_API_KEY" --set PAYOS_CHECKSUM_KEY="$PAYOS_CHECKSUM_KEY" \
  --set R2_ACCOUNT_ID="$R2_ACCOUNT_ID" --set R2_ACCESS_KEY="$R2_ACCESS_KEY" \
  --set R2_SECRET_KEY="$R2_SECRET_KEY" --set R2_BUCKET="$R2_BUCKET" --set R2_PUBLIC_URL="$R2_PUBLIC_URL" \
  --set RESEND_API_KEY="$RESEND_API_KEY"
railway up --service api            # hoặc: nối GitHub repo để auto-deploy từ branch main
railway domain --service api        # lấy domain Railway / gắn custom domain
railway logs --service api
```

`WEB_PUBLIC_URL`, `API_PUBLIC_URL`, `CORS_ORIGIN` điền sau khi có domain thật, ví dụ
`https://techsale.vn` / `https://api.techsale.vn`. Không set tay `PORT` (Railway tự cấp).
Seed demo (tùy chọn): `DATABASE_URL=... cargo run --bin seed` từ máy local.

## 3. Vercel (web, project tech-sale đã link sẵn)

```bash
cd apps/web
vercel link --yes --project tech-sale     # Root Directory: apps/web, Git: PT.../techSale, branch main
vercel env add API_INTERNAL_URL production # = https://api.techsale.vn (BẮT BUỘC trước khi build)
vercel env add NEXT_PUBLIC_SITE_URL production
# ... các NEXT_PUBLIC_* còn lại theo apps/web/.env.example
vercel --prod
vercel domains add techsale.vn            # nếu đã có domain
```

Quên API_INTERNAL_URL lúc build => rewrite trỏ localhost:8080. Sửa env xong phải Redeploy bỏ cache.

## 4. R2 (ảnh upload, bắt buộc cho production)

```bash
wrangler r2 bucket create techsale-uploads
# S3 access key/secret + public URL: Cloudflare dashboard -> R2 -> Manage R2 API Tokens
```

## 5. PayOS webhook

Đăng ký `https://api.techsale.vn/api/v1/webhooks/payment` trong dashboard PayOS (hoặc URL Railway tương ứng).

## 6. Smoke test

```bash
curl https://api.techsale.vn/health          # {"status":"ok"}
curl https://techsale.vn/api/v1/categories   # qua Vercel rewrite
```

Đăng nhập admin, đặt hàng PayOS sandbox, upload ảnh, đổi theme sáng/tối.
