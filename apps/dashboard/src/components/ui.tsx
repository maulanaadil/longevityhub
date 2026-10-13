import type { ComponentProps, ReactNode } from "react";

export type Tone = "neutral" | "primary" | "success" | "warning" | "danger";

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
      className={`inline-flex items-center rounded-full px-3 py-1 text-[13px] font-semibold ${TONES[tone]}`}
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
      className={`rounded-[20px] border border-line bg-white p-6 ${className}`}
    >
      {title && (
        <h2 className="mb-4 text-[13px] font-semibold uppercase tracking-wide text-muted">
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
      <dt className="text-[15px] text-muted">{label}</dt>
      <dd className="text-right text-[15px] text-ink">{value ?? "–"}</dd>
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
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof BUTTON }) {
  return (
    <button
      {...props}
      className={`inline-flex h-12 items-center justify-center rounded-full px-6 text-[15px] font-semibold transition-[background-color,transform] duration-150 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 ${BUTTON[variant]} ${className}`}
    />
  );
}

export const inputClass =
  "h-14 w-full rounded-2xl border border-field bg-white px-5 text-[17px] text-ink outline-none transition-colors placeholder:text-[#9b9ba1] focus:border-brand";

export function PageTitle({
  children,
  subtitle,
}: {
  children: ReactNode;
  subtitle?: ReactNode;
}) {
  return (
    <header className="mb-8">
      <h1 className="text-[30px] font-medium tracking-[-0.5px] text-ink">
        {children}
      </h1>
      {subtitle && <p className="mt-1 text-[17px] text-muted">{subtitle}</p>}
    </header>
  );
}
