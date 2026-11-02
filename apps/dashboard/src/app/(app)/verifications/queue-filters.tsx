"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { PERIOD_OPTIONS } from "./queue-params";

const SEARCH_DELAY_MS = 300;

const selectClass =
  "h-11 cursor-pointer rounded-full border border-field bg-white pr-9 pl-4 text-[15px] text-ink outline-none transition-colors hover:border-muted focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20";

export function QueueFilters({
  hubs,
}: {
  hubs: { id: string; name: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const current = params.get("q") ?? "";
  const [query, setQuery] = useState(current);
  const [pushed, setPushed] = useState(current);
  const [seen, setSeen] = useState(current);
  if (current !== seen) {
    setSeen(current);
    if (current !== pushed) setQuery(current);
    setPushed(current);
  }
  const searchRef = useRef<HTMLInputElement>(null);

  const apply = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.delete("cursor");
    if ("q" in changes) setPushed(changes.q ?? "");
    const search = next.toString();
    startTransition(() =>
      router.replace(search ? `${pathname}?${search}` : pathname, {
        scroll: false,
      }),
    );
  };

  const applyRef = useRef(apply);
  useEffect(() => {
    applyRef.current = apply;
  });

  useEffect(() => {
    if (query.trim() === current) return;
    const timer = setTimeout(
      () => applyRef.current({ q: query.trim() || null }),
      SEARCH_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [query, current]);

  useEffect(() => {
    const focusSearch = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        e.key !== "/" ||
        target.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
      )
        return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const hubId = params.get("hubId") ?? "";
  const period = params.get("periode") ?? "";
  const filtered = !!(current || hubId || period);

  return (
    <div
      role="search"
      aria-label="Cari dan saring pendaftar"
      className="mb-4 flex flex-wrap items-center gap-3"
    >
      <div className="relative min-w-[260px] flex-1">
        <label htmlFor="queue-search" className="sr-only">
          Cari nama, Member ID atau nomor HP
        </label>
        <svg
          viewBox="0 0 20 20"
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted"
        >
          <circle
            cx="9"
            cy="9"
            r="5.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="M13 13l3.5 3.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
        <input
          ref={searchRef}
          id="queue-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") apply({ q: query.trim() || null });
            if (e.key === "Escape" && query) {
              e.preventDefault();
              setQuery("");
            }
          }}
          placeholder="Cari nama, Member ID atau nomor HP"
          autoComplete="off"
          className="h-11 w-full rounded-full border border-field bg-white pr-12 pl-11 text-[15px] text-ink outline-none transition-colors placeholder:text-[#8a8a90] hover:border-muted focus:border-brand focus:ring-2 focus:ring-brand/20 [&::-webkit-search-cancel-button]:hidden"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              searchRef.current?.focus();
            }}
            aria-label="Hapus pencarian"
            className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted transition-colors hover:bg-fill hover:text-ink"
          >
            <svg viewBox="0 0 16 16" aria-hidden className="size-3.5">
              <path
                d="M4 4l8 8M12 4l-8 8"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
        ) : (
          <kbd className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 rounded-md border border-line px-1.5 text-[12px] text-muted">
            /
          </kbd>
        )}
      </div>

      {hubs.length > 1 && (
        <>
          <label htmlFor="queue-hub" className="sr-only">
            Hub
          </label>
          <select
            id="queue-hub"
            value={hubId}
            onChange={(e) => apply({ hubId: e.target.value || null })}
            className={selectClass}
          >
            <option value="">Semua Hub</option>
            {hubs.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </>
      )}

      <label htmlFor="queue-period" className="sr-only">
        Tanggal daftar
      </label>
      <select
        id="queue-period"
        value={period}
        onChange={(e) => apply({ periode: e.target.value || null })}
        className={selectClass}
      >
        <option value="">Semua tanggal daftar</option>
        {PERIOD_OPTIONS.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </select>

      {filtered && (
        <button
          type="button"
          onClick={() => {
            setQuery("");
            apply({ q: null, hubId: null, periode: null });
          }}
          className="h-11 cursor-pointer rounded-full px-4 text-[15px] font-semibold text-brand transition-colors hover:bg-brand-tint"
        >
          Hapus filter
        </button>
      )}

      <span
        role="status"
        className={`text-[13px] text-muted transition-opacity ${pending ? "opacity-100" : "opacity-0"}`}
      >
        {pending ? "Memuat…" : ""}
      </span>
    </div>
  );
}
