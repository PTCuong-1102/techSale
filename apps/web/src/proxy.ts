import { NextRequest, NextResponse } from "next/server";

const API_INTERNAL_URL =
  process.env.API_INTERNAL_URL || "http://localhost:8080";

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get("ts_token")?.value;

  if (!token) {
    const loginUrl = new URL("/dang-nhap", request.url);
    loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  try {
    const res = await fetch(`${API_INTERNAL_URL}/api/v1/auth/me`, {
      headers: {
        cookie: `ts_token=${token}`,
      },
      cache: "no-store",
    });

    if (!res.ok) {
      const loginUrl = new URL("/dang-nhap", request.url);
      loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }

    if (pathname.startsWith("/admin")) {
      const body = (await res.json()) as { data?: { role?: string } };
      if (body?.data?.role !== "ADMIN") {
        return NextResponse.redirect(new URL("/", request.url));
      }
    }
  } catch {
    const loginUrl = new URL("/dang-nhap", request.url);
    loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/tai-khoan/:path*", "/thanh-toan"],
};
