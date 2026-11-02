"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/** Side panel on the native <dialog>: Esc, backdrop and focus return come from the browser. */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-[520px] bg-white p-0 shadow-2xl backdrop:bg-black/40 open:flex open:flex-col sm:rounded-l-[24px]"
    >
      <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
        <div>
          <h2 id={titleId} className="text-[20px] font-semibold text-ink">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1 text-[15px] text-muted">{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="flex size-10 items-center justify-center rounded-full text-[22px] leading-none text-muted transition-colors hover:bg-fill hover:text-ink"
        >
          ×
        </button>
      </header>
      {open && children}
    </dialog>
  );
}
