"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { gateway } from "@/lib/gateway";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/session";

export async function signOut() {
  const store = await cookies();
  const refreshToken = store.get(REFRESH_COOKIE)?.value;
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
  if (refreshToken)
    await gateway("/v1/auth/sign-out", { body: { refreshToken } }).catch(
      () => undefined,
    );
  redirect("/login");
}
