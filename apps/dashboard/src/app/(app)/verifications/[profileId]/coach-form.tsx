"use client";

import type { CoachView } from "@repo/contracts";
import { useActionState } from "react";

import { Button } from "@/components/ui";

import { assignCoach, type ActionState } from "../actions";

export function CoachForm({
  membershipId,
  coaches,
  currentCoachId,
}: {
  membershipId: string;
  coaches: CoachView[];
  currentCoachId: string | null;
}) {
  const [state, action, saving] = useActionState<ActionState, FormData>(
    assignCoach.bind(null, membershipId),
    {},
  );
  if (!coaches.length)
    return (
      <p className="text-[15px] text-muted">
        Belum ada Health Coach di Hub ini.
      </p>
    );
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <select
        name="coachUserId"
        defaultValue={currentCoachId ?? ""}
        required
        className="h-12 min-w-64 rounded-2xl border border-field bg-white px-4 text-[15px] outline-none focus:border-brand"
      >
        <option value="" disabled>
          Pilih Health Coach
        </option>
        {coaches.map((c) => (
          <option key={c.userId} value={c.userId}>
            {c.name}
          </option>
        ))}
      </select>
      <Button type="submit" disabled={saving} className="h-12">
        {saving
          ? "Menyimpan…"
          : currentCoachId
            ? "Ganti coach"
            : "Simpan coach"}
      </Button>
      {state.error && (
        <p className="w-full text-[14px] text-danger">{state.error}</p>
      )}
    </form>
  );
}
