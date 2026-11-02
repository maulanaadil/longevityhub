"use client";

import Link from "next/link";
import { useCallback, useState, type ComponentProps } from "react";

import { Drawer } from "@/components/drawer";

import { ScheduleForm } from "../../schedules/new/schedule-form";

type FormProps = Omit<
  ComponentProps<typeof ScheduleForm>,
  "stay" | "onCancel" | "onDone"
>;

export function ScheduleDrawer({
  triggerLabel,
  title,
  memberName,
  calendarHref,
  ...form
}: FormProps & {
  triggerLabel: string;
  title: string;
  memberName: string;
  calendarHref: string;
}) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSession((n) => n + 1);
          setOpen(true);
        }}
        aria-haspopup="dialog"
        className="mt-4 inline-flex h-11 items-center rounded-full bg-brand px-5 text-[15px] font-semibold text-white transition-colors hover:bg-brand-dark"
      >
        {triggerLabel}
      </button>
      <Drawer open={open} onClose={close} title={title} subtitle={memberName}>
        <Link
          href={calendarHref}
          className="mx-6 mt-4 self-start text-[14px] font-medium text-brand hover:underline"
        >
          Lihat kalender untuk memilih slot kosong →
        </Link>
        <ScheduleForm
          key={session}
          {...form}
          stay
          onCancel={close}
          onDone={close}
        />
      </Drawer>
    </>
  );
}
