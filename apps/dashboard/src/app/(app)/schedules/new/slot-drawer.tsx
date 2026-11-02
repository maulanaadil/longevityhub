"use client";

import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";

import { Drawer } from "@/components/drawer";

import { ScheduleForm } from "./schedule-form";

/** The picked slot lives in the URL, so the drawer is open while a slot is selected. */
export function SlotDrawer({
  open,
  closeHref,
  title,
  memberName,
  ...form
}: Omit<ComponentProps<typeof ScheduleForm>, "stay" | "onCancel" | "onDone"> & {
  open: boolean;
  closeHref: string;
  title: string;
  memberName: string;
}) {
  const router = useRouter();
  const close = () => router.replace(closeHref, { scroll: false });
  return (
    <Drawer open={open} onClose={close} title={title} subtitle={memberName}>
      <ScheduleForm {...form} onCancel={close} />
    </Drawer>
  );
}
