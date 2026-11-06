"use client";

import {
  useController,
  type Control,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";

import { Input, Textarea, type InputProps, type TextareaProps } from "./input";
import { Select, type SelectProps } from "./select";

type Bound<TValues extends FieldValues> = {
  control: Control<TValues>;
  name: FieldPath<TValues>;
};

/** The DOM value stays in react-hook-form, while the form post still reads it by `name`. */
export function ControlledInput<TValues extends FieldValues>({
  control,
  name,
  ...props
}: Bound<TValues> & Omit<InputProps, "name" | "defaultValue">) {
  const { field, fieldState } = useController({ control, name });
  return (
    <Input
      {...props}
      {...field}
      value={field.value ?? ""}
      error={fieldState.error?.message}
    />
  );
}

export function ControlledTextarea<TValues extends FieldValues>({
  control,
  name,
  ...props
}: Bound<TValues> & Omit<TextareaProps, "name" | "defaultValue">) {
  const { field, fieldState } = useController({ control, name });
  return (
    <Textarea
      {...props}
      {...field}
      value={field.value ?? ""}
      error={fieldState.error?.message}
    />
  );
}

export function ControlledSelect<TValues extends FieldValues>({
  control,
  name,
  ...props
}: Bound<TValues> & Omit<SelectProps, "name" | "defaultValue">) {
  const { field, fieldState } = useController({ control, name });
  return (
    <Select
      {...props}
      {...field}
      value={field.value ?? ""}
      error={fieldState.error?.message}
    />
  );
}
