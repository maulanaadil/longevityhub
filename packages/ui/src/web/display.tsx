import type { ComponentProps, ReactNode } from "react";

import { cx, FOCUS, type Tone } from "./control";

const TONES: Record<Tone, string> = {
  neutral: "bg-fill text-muted",
  primary: "bg-brand-tint text-brand",
  success: "bg-success-tint text-success",
  warning: "bg-warning-tint text-warning",
  danger: "bg-danger-tint text-danger",
};

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

export function Card({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-card border border-line bg-white p-6 ${className}`}
    >
      {title && (
        <h2 className="mb-4 text-sm font-semibold tracking-wide text-muted uppercase">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

export function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-6 border-b border-line py-3 last:border-0">
      <dt className="text-md text-muted">{label}</dt>
      <dd className="text-right text-md text-ink">{value ?? "–"}</dd>
    </div>
  );
}

const BUTTON: Record<"primary" | "secondary" | "danger", string> = {
  primary: "bg-brand text-white hover:bg-brand-dark",
  secondary: "border border-field bg-white text-ink hover:bg-fill",
  danger: "border border-danger/30 bg-white text-danger hover:bg-danger-tint",
};

export function Button({
  variant = "primary",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof BUTTON }) {
  return (
    <button
      {...props}
      className={cx(
        "inline-flex h-12 cursor-pointer items-center justify-center rounded-full px-6 text-md font-semibold transition-[background-color,transform] duration-150 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
        FOCUS,
        BUTTON[variant],
        className,
      )}
    />
  );
}

export function PageTitle({
  children,
  subtitle,
}: {
  children: ReactNode;
  subtitle?: ReactNode;
}) {
  return (
    <header className="mb-8">
      <h1 className="text-5xl font-medium tracking-[-0.5px] text-ink">
        {children}
      </h1>
      {subtitle && <p className="mt-1 text-lg text-muted">{subtitle}</p>}
    </header>
  );
}
