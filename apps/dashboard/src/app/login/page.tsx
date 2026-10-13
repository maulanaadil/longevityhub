import Image from "next/image";

import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-white px-6">
      <div className="w-full max-w-[420px]">
        <Image
          src="/logo.png"
          alt="LongevityHub"
          width={64}
          height={64}
          priority
          className="mb-8 rounded-2xl"
        />
        <h1 className="text-[30px] font-medium tracking-[-0.5px]">
          Masuk ke dashboard
        </h1>
        <p className="mb-8 mt-2 text-[17px] text-muted">
          Untuk Admin Hub (Admin CRM dan Hub Lead), Health Coach, dan Super
          Admin IT.
        </p>
        <LoginForm />
      </div>
    </main>
  );
}
