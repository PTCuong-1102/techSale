import { cookies } from "next/headers";
import createClient from "openapi-fetch";
import type { paths } from "@/types/api";

export const API_INTERNAL_URL =
  process.env.API_INTERNAL_URL || "http://localhost:8080";

export async function getServerApi() {
  const cookieStore = await cookies();
  const token = cookieStore.get("ts_token")?.value;

  return createClient<paths>({
    baseUrl: API_INTERNAL_URL,
    headers: token ? { cookie: `ts_token=${token}` } : {},
    fetch: (input, init) =>
      fetch(input, {
        ...init,
        cache: "no-store",
      }),
  });
}
