"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/session";
import { api } from "@/services";

export async function signOut() {
  const store = await cookies();
  const refreshToken = store.get(REFRESH_COOKIE)?.value;
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
  if (refreshToken)
    await api.identity.v1.auth.signOut(refreshToken).catch(() => undefined);
  redirect("/login");
}
