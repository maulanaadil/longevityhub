"use client";

import { forwardRef, useId, type ComponentProps, type ReactNode } from "react";

import { CONTROL, cx, describedBy, FOCUS, Labelled, SIZES } from "./control";

type Shared = {
  label: string;
  labelHidden?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
};

export type InputProps = ComponentProps<"input"> & Shared;

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, labelHidden, hint, error, className, id, ...props },
  ref,
) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <Labelled
      id={inputId}
      label={label}
      labelHidden={labelHidden}
      hint={hint}
      error={error}
    >
      <input
        {...props}
        ref={ref}
        id={inputId}
        aria-describedby={describedBy(inputId, hint, error)}
        aria-invalid={error ? true : undefined}
        className={cx(
          CONTROL,
          SIZES.field,
          FOCUS,
          "px-4 placeholder:text-[#9b9ba1]",
          !!error && "border-danger",
          className,
        )}
      />
    </Labelled>
  );
});

export type TextareaProps = ComponentProps<"textarea"> & Shared;

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(
    { label, labelHidden, hint, error, className, rows = 3, id, ...props },
    ref,
  ) {
    const generated = useId();
    const areaId = id ?? generated;
    return (
      <Labelled
        id={areaId}
        label={label}
        labelHidden={labelHidden}
        hint={hint}
        error={error}
      >
        <textarea
          {...props}
          ref={ref}
          id={areaId}
          rows={rows}
          aria-describedby={describedBy(areaId, hint, error)}
          aria-invalid={error ? true : undefined}
          className={cx(
            CONTROL,
            "w-full rounded-2xl",
            FOCUS,
            "resize-y px-4 py-3 leading-relaxed placeholder:text-[#9b9ba1]",
            !!error && "border-danger",
            className,
          )}
        />
      </Labelled>
    );
  },
);
