import createClient from "openapi-fetch";
import type { paths, components } from "@/types/api";

export const api = createClient<paths>({
  baseUrl: "",
  credentials: "include",
});

export type ApiSchemas = components["schemas"];

export interface ApiErrorShape {
  code?: string;
  message?: string;
  details?: Array<{ field: string; reason: string }>;
}

export function extractApiError(
  error: unknown,
  fallback = "Đã có lỗi xảy ra, vui lòng thử lại."
): { code: string; message: string; details: Array<{ field: string; reason: string }> } {
  if (error && typeof error === "object" && "error" in error) {
    const inner = (error as { error?: ApiErrorShape }).error;
    if (inner) {
      return {
        code: inner.code || "ERROR",
        message: inner.message || fallback,
        details: inner.details || [],
      };
    }
  }
  return { code: "ERROR", message: fallback, details: [] };
}
