"use client";

import { forwardRef, useId, type ComponentProps, type ReactNode } from "react";

import {
  CONTROL,
  cx,
  describedBy,
  FOCUS,
  Labelled,
  SIZES,
  type ControlSize,
} from "./control";

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

export type SelectProps = Omit<
  ComponentProps<"select">,
  "children" | "size"
> & {
  label: string;
  labelHidden?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  options: readonly SelectOption[];
  placeholder?: string;
  size?: ControlSize;
};

/**
 * Native `<select>` with the platform chevron replaced, so the control matches
 * the rest of the form instead of whatever the operating system draws.
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  function Select(
    {
      label,
      labelHidden,
      hint,
      error,
      options,
      placeholder,
      size = "field",
      className,
      id,
      ...props
    },
    ref,
  ) {
    const generated = useId();
    const selectId = id ?? generated;
    return (
      <Labelled
        id={selectId}
        label={label}
        labelHidden={labelHidden}
        hint={hint}
        error={error}
      >
        <div className="relative">
          <select
            {...props}
            ref={ref}
            id={selectId}
            aria-describedby={describedBy(selectId, hint, error)}
            aria-invalid={error ? true : undefined}
            className={cx(
              CONTROL,
              SIZES[size],
              FOCUS,
              "cursor-pointer appearance-none truncate py-0 pr-11 pl-4",
              !!error && "border-danger",
              className,
            )}
          >
            {placeholder !== undefined && (
              <option value="">{placeholder}</option>
            )}
            {options.map((o) => (
              <option key={o.value} value={o.value} disabled={o.disabled}>
                {o.label}
              </option>
            ))}
          </select>
          <svg
            viewBox="0 0 20 20"
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted"
          >
            <path
              d="M5.5 8l4.5 4.5L14.5 8"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </Labelled>
    );
  },
);
