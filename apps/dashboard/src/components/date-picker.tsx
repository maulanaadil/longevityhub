"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";

import { addDays, shift, visibleDays } from "@/lib/calendar";

const monthLabel = new Intl.DateTimeFormat("id-ID", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dayLabel = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const STEP: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
const firstOfMonth = (day: string) => `${day.slice(0, 7)}-01`;

export function DatePicker({
  id,
  name,
  defaultValue,
  min,
  today,
}: {
  id: string;
  name: string;
  defaultValue: string;
  min?: string;
  today: string;
}) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(firstOfMonth(defaultValue || today));
  const [focused, setFocused] = useState(defaultValue || today);
  const trigger = useRef<HTMLButtonElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const isDisabled = (day: string) => !!min && day < min;
  const days = visibleDays("month", month);

  const focusDay = (day: string) => {
    setFocused(day);
    if (firstOfMonth(day) !== month) setMonth(firstOfMonth(day));
    requestAnimationFrame(() =>
      grid.current
        ?.querySelector<HTMLButtonElement>(`[data-day="${day}"]`)
        ?.focus(),
    );
  };

  const choose = (day: string) => {
    setValue(day);
    setOpen(false);
    trigger.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      // Keep the surrounding drawer open; Esc only closes the calendar.
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
      return;
    }
    const step = STEP[e.key];
    if (step) {
      e.preventDefault();
      focusDay(addDays(focused, step));
    }
  };

  return (
    <div
      className="flex flex-col gap-2"
      onKeyDown={open ? onKeyDown : undefined}
    >
      <input type="hidden" name={name} value={value} />
      <button
        ref={trigger}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen((o) => !o);
          setMonth(firstOfMonth(value || today));
          setFocused(value || today);
        }}
        className={`flex h-14 w-full items-center justify-between gap-3 rounded-2xl border bg-white px-5 text-left text-[17px] outline-none transition-colors focus-visible:border-brand ${open ? "border-brand" : "border-field"}`}
      >
        <span className={value ? "text-ink" : "text-[#9b9ba1]"}>
          {value ? dayLabel.format(asDate(value)) : "Pilih tanggal"}
        </span>
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="size-5 shrink-0 text-muted"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
        >
          <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
        </svg>
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Pilih tanggal"
          className="rounded-2xl border border-line bg-white p-4 shadow-sm"
        >
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              aria-label="Bulan sebelumnya"
              disabled={!!min && shift("month", month, -1) < firstOfMonth(min)}
              onClick={() => setMonth(shift("month", month, -1))}
              className="flex size-10 items-center justify-center rounded-full text-[20px] text-ink hover:bg-fill disabled:opacity-30"
            >
              ‹
            </button>
            <p
              aria-live="polite"
              className="text-[15px] font-semibold capitalize text-ink"
            >
              {monthLabel.format(asDate(month))}
            </p>
            <button
              type="button"
              aria-label="Bulan berikutnya"
              onClick={() => setMonth(shift("month", month, 1))}
              className="flex size-10 items-center justify-center rounded-full text-[20px] text-ink hover:bg-fill"
            >
              ›
            </button>
          </div>
          <div ref={grid} className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((w) => (
              <span
                key={w}
                aria-hidden
                className="pb-1 text-[12px] font-semibold text-muted"
              >
                {w}
              </span>
            ))}
            {days.map((day) => {
              const selected = day === value;
              const outside = firstOfMonth(day) !== month;
              const disabled = isDisabled(day);
              return (
                <button
                  key={day}
                  type="button"
                  data-day={day}
                  tabIndex={day === focused ? 0 : -1}
                  disabled={disabled}
                  aria-pressed={selected}
                  aria-current={day === today ? "date" : undefined}
                  aria-label={dayLabel.format(asDate(day))}
                  onClick={() => choose(day)}
                  onFocus={() => setFocused(day)}
                  className={`mx-auto flex size-10 items-center justify-center rounded-full text-[15px] transition-colors disabled:cursor-not-allowed disabled:text-[#c7c7cc] ${
                    selected
                      ? "bg-brand font-semibold text-white"
                      : day === today
                        ? "font-semibold text-brand ring-1 ring-brand/40 hover:bg-brand-tint"
                        : outside
                          ? "text-muted hover:bg-fill"
                          : "text-ink hover:bg-fill"
                  }`}
                >
                  {Number(day.slice(8))}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex gap-2 border-t border-line pt-3">
            {[
              { label: "Hari ini", day: today },
              { label: "Besok", day: addDays(today, 1) },
            ].map((q) => (
              <button
                key={q.label}
                type="button"
                disabled={isDisabled(q.day)}
                onClick={() => choose(q.day)}
                className="rounded-full bg-fill px-4 py-2 text-[14px] font-medium text-ink hover:bg-brand-tint hover:text-brand disabled:opacity-40"
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
