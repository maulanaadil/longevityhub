"use server";

import type { TokenResponse } from "@repo/contracts";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ApiError } from "@/config/http";
import { canUseDashboard, homePathFor, writeSession } from "@/lib/session";
import { api } from "@/services";

export type SignInState = { error?: string; identifier?: string };

export async function signIn(
  _prev: SignInState,
  form: FormData,
): Promise<SignInState> {
  const identifier = String(form.get("identifier") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const totpCode = String(form.get("totpCode") ?? "").replace(/\s/g, "");
  if (!identifier || !password || !/^\d{6}$/.test(totpCode))
    return {
      identifier,
      error: "Isi email, kata sandi, dan 6 digit kode verifikasi.",
    };

  let tokens: TokenResponse;
  try {
    tokens = await api.identity.v1.auth.signIn({
      identifier,
      password,
      totpCode,
    });
  } catch (error) {
    return {
      identifier,
      error:
        error instanceof ApiError ? error.message : "Gagal masuk, coba lagi.",
    };
  }
  if (tokens.mfaPending)
    return {
      identifier,
      error:
        "Aktifkan verifikasi dua langkah di aplikasi LongevityHub terlebih dahulu.",
    };
  if (!canUseDashboard(tokens.user.roles))
    return {
      identifier,
      error: "Akun ini tidak memiliki akses ke dashboard admin.",
    };

  writeSession(await cookies(), tokens);
  redirect(homePathFor(tokens.user.roles));
}
