import { cookies } from "next/headers";
import createClient from "openapi-fetch";
import { API_INTERNAL_URL } from "@/lib/env";
import type { paths } from "@/types/api";

export async function getServerApi() {
  const cookieStore = await cookies();
  const token = cookieStore.get("ts_token")?.value;

  return createClient<paths>({
    baseUrl: API_INTERNAL_URL,
    headers: token ? { cookie: `ts_token=${token}` } : {},
    fetch: (input: Request) =>
      fetch(input, {
        cache: "no-store",
      }),
  });
}
