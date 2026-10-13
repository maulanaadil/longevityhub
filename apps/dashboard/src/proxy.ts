import type { TokenResponse } from "@repo/contracts";
import { NextResponse, type NextRequest } from "next/server";

import { ACCESS_COOKIE, REFRESH_COOKIE, writeSession } from "@/lib/session";

const GATEWAY_URL = process.env.GATEWAY_URL ?? "http://localhost:8080";

const toLogin = (request: NextRequest) => {
  const response = NextResponse.redirect(new URL("/login", request.url));
  response.cookies.delete(ACCESS_COOKIE);
  response.cookies.delete(REFRESH_COOKIE);
  return response;
};

/** Rotates the refresh token when the short-lived access cookie has expired, before any page renders. */
export async function proxy(request: NextRequest) {
  if (request.cookies.has(ACCESS_COOKIE)) return NextResponse.next();
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) return toLogin(request);

  const res = await fetch(`${GATEWAY_URL}/v1/auth/refresh`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  }).catch(() => null);
  if (!res?.ok) return toLogin(request);

  const tokens = (await res.json()) as TokenResponse;
  request.cookies.set(ACCESS_COOKIE, tokens.accessToken);
  const response = NextResponse.next({ request });
  writeSession(response.cookies, tokens);
  return response;
}

export const config = {
  matcher: ["/((?!login|_next/static|_next/image|favicon.ico|logo.png).*)"],
};
