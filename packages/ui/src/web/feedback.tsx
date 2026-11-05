import type { ReactNode } from "react";

const BANNER = {
  error: "bg-danger-tint text-danger",
  success: "bg-success-tint text-success",
  warning: "bg-warning-tint text-warning",
  info: "bg-fill text-muted",
} as const;

export function Banner({
  kind,
  children,
  className = "",
}: {
  kind: keyof typeof BANNER;
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={`rounded-2xl px-5 py-4 text-md ${BANNER[kind]} ${className}`}
    >
      {children}
    </p>
  );
}

export function EmptyState({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-field px-5 py-6 text-md leading-snug text-muted">
      {title && <p className="mb-1 font-semibold text-ink">{title}</p>}
      {children}
    </div>
  );
}

export function FormActions({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-row-reverse items-center justify-end gap-3">
      {children}
    </div>
  );
}
