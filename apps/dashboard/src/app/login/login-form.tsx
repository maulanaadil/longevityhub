"use client";

import { useActionState } from "react";

import { Button, inputClass } from "@/components/ui";

import { signIn, type SignInState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<SignInState, FormData>(
    signIn,
    {},
  );
  return (
    <form action={action} className="flex flex-col gap-5">
      <label className="flex flex-col gap-2">
        <span className="text-[17px] text-muted">Email</span>
        <input
          name="identifier"
          type="email"
          autoComplete="username"
          required
          defaultValue={state.identifier}
          placeholder="nama@longevityhub.local"
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-2">
        <span className="text-[17px] text-muted">Kata sandi</span>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-2">
        <span className="text-[17px] text-muted">
          Kode verifikasi dua langkah
        </span>
        <input
          name="totpCode"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          placeholder="6 digit dari aplikasi autentikator"
          className={`${inputClass} tracking-[0.3em] placeholder:tracking-normal`}
        />
      </label>
      {state.error && (
        <p
          role="alert"
          className="rounded-2xl bg-danger-tint px-5 py-4 text-[15px] text-danger"
        >
          {state.error}
        </p>
      )}
      <Button
        type="submit"
        disabled={pending}
        className="mt-2 h-14 text-[17px]"
      >
        {pending ? "Memeriksa…" : "Masuk"}
      </Button>
    </form>
  );
}
