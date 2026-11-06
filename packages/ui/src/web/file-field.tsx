"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";

import { cx, FOCUS } from "./control";

const BUTTON = cx(
  "inline-flex h-11 cursor-pointer items-center rounded-full border border-field bg-white px-5 text-md font-semibold text-ink transition-colors hover:bg-fill",
  FOCUS,
);

export type ImageFieldProps = {
  name: string;
  label: string;
  hint?: ReactNode;
  accept: readonly string[];
  maxBytes: number;
  currentUrl?: string | null;
  removeName?: string;
  typeError: string;
  sizeError: string;
  onPick?: (file: File | null) => void;
};

/**
 * Picks an image and previews it in a reserved box, so choosing a file never
 * shifts the layout. The bytes travel with the form, not with a browser upload.
 */
export function ImageField({
  name,
  label,
  hint,
  accept,
  maxBytes,
  currentUrl,
  removeName = "removeImage",
  typeError,
  sizeError,
  onPick,
}: ImageFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const preview = picked ?? (removed ? null : (currentUrl ?? null));
  const buttonId = `${name}-pick`;

  /** React clears the file input when the action settles, so drop the stale preview with it. */
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const onReset = () => {
      setPicked((url) => {
        if (url) URL.revokeObjectURL(url);
        return null;
      });
      setRemoved(false);
      setError(null);
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  const choose = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setError(null);
    if (!file) return;
    const reject = (message: string) => {
      setError(message);
      if (input.current) input.current.value = "";
      onPick?.(null);
    };
    if (!accept.includes(file.type)) return reject(typeError);
    if (file.size > maxBytes) return reject(sizeError);
    setPicked(URL.createObjectURL(file));
    setRemoved(false);
    onPick?.(file);
  };

  const clear = () => {
    if (picked) URL.revokeObjectURL(picked);
    setPicked(null);
    setError(null);
    if (input.current) input.current.value = "";
    if (currentUrl) setRemoved(true);
    onPick?.(null);
  };

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor={buttonId} className="text-md font-medium">
        {label}
      </label>
      <div className="flex flex-wrap items-start gap-5">
        <div className="relative aspect-[4/3] w-44 shrink-0 overflow-hidden rounded-2xl border border-field bg-fill">
          {preview ? (
            <img
              src={preview}
              alt={`Pratinjau ${label.toLowerCase()}`}
              className="size-full object-cover"
            />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center px-3 text-center text-sm text-muted">
              Belum ada gambar
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap gap-3">
            <button
              id={buttonId}
              type="button"
              onClick={() => input.current?.click()}
              aria-describedby={error ? `${name}-error` : `${name}-hint`}
              className={BUTTON}
            >
              {preview ? "Ganti gambar" : "Pilih gambar"}
            </button>
            {preview && (
              <button type="button" onClick={clear} className={BUTTON}>
                Hapus gambar
              </button>
            )}
          </div>
          {hint && (
            <p id={`${name}-hint`} className="text-sm text-muted">
              {hint}
            </p>
          )}
          {error && (
            <p
              id={`${name}-error`}
              role="alert"
              className="text-sm font-medium text-danger"
            >
              {error}
            </p>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        name={name}
        tabIndex={-1}
        accept={accept.join(",")}
        onChange={choose}
        className="sr-only"
      />
      {removed && <input type="hidden" name={removeName} value="on" />}
    </div>
  );
}
