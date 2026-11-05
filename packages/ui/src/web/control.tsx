import type { ReactNode } from "react";

export type Tone = "neutral" | "primary" | "success" | "warning" | "danger";

/** One ring for every control, so focus never falls back to the browser default. */
export const FOCUS =
  "outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/25";

export const CONTROL =
  "border border-field bg-white text-md text-ink transition-colors hover:border-muted disabled:cursor-not-allowed disabled:bg-fill disabled:text-muted";

/**
 * Size and shape are a prop, not a `className` override: Tailwind emits `h-12`
 * after `h-11`, so a conflicting utility passed by a caller would lose.
 */
export type ControlSize = "field" | "filter";
export const SIZES: Record<ControlSize, string> = {
  field: "h-12 w-full rounded-2xl",
  filter: "h-11 w-auto rounded-full",
};

export const cx = (...parts: (string | false | undefined)[]) =>
  parts.filter(Boolean).join(" ");

export function Labelled({
  id,
  label,
  labelHidden = false,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  labelHidden?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label
        htmlFor={id}
        className={
          labelHidden ? "sr-only" : "text-md font-medium text-ink"
        }
      >
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-sm font-medium text-danger"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export const describedBy = (id: string, hint?: ReactNode, error?: ReactNode) =>
  error ? `${id}-error` : hint ? `${id}-hint` : undefined;

/** Bare controls that supply their own label, such as a search box or a picker trigger. */
export const inputClass = cx(
  CONTROL,
  SIZES.field,
  FOCUS,
  "px-4 placeholder:text-[#9b9ba1]",
);
