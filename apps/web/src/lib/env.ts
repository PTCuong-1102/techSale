/** Cấu hình biến môi trường chạy phía server (Next.js SSR, Proxy, Rewrites). */
export const API_INTERNAL_URL =
  process.env.API_INTERNAL_URL || "http://localhost:8080";
