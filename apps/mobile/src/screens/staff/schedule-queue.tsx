import type { ScheduleView } from "@repo/contracts";
import { router } from "expo-router";
import { useState, type ReactElement } from "react";

import { Title } from "@/components/header";
import { ListRow, ListSection } from "@/components/list";
import { Segmented } from "@/components/segmented";
import { StatusPill } from "@/components/status-pill";
import { usePendingBaseline, useScheduleCache, useScheduleQueue } from "@/hooks/schedules/use-schedules";
import { formatDueDate, formatScheduleShort } from "@/lib/format";
import { SCHEDULE_TYPE_LABEL } from "@/lib/labels";

import { QueueList, QueueRow } from "./queue-list";

type Filter = "TERJADWAL" | "PERLU_DIJADWALKAN" | "SELESAI";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "TERJADWAL", label: "Mendatang" },
  { value: "PERLU_DIJADWALKAN", label: "Perlu dijadwalkan" },
  { value: "SELESAI", label: "Selesai" },
];

const EMPTY: Record<Filter, { title: string; message: string }> = {
  TERJADWAL: {
    title: "Tidak ada jadwal mendatang",
    message: "Baseline, monitoring, onboarding, dan konsultasi yang sudah dijadwalkan akan muncul di sini.",
  },
  PERLU_DIJADWALKAN: {
    title: "Semua member sudah dijadwalkan",
    message: "Member yang membership-nya aktif dan belum memiliki jadwal baseline akan muncul di sini.",
  },
  SELESAI: { title: "Belum ada jadwal selesai", message: "Jadwal yang sudah ditandai selesai akan muncul di sini." },
};

export function ScheduleQueue() {
  const [filter, setFilter] = useState<Filter>("TERJADWAL");
  const header = (
    <>
      <Title subtitle="Baseline maks. 3 hari kerja setelah membership aktif, lalu monitoring minggu 6 dan 12.">Jadwal</Title>
      <ListSection>
        <ListRow
          testID="schedule-community-open"
          icon={{ ios: "person.3.fill", android: "groups", web: "groups" }}
          label="Sesi komunitas"
          subtitle="Edukasi & latihan bersama tiap minggu"
          onPress={() => router.push("/community")}
        />
      </ListSection>
      <Segmented value={filter} options={FILTERS} onChange={setFilter} testIDPrefix="schedule-filter" />
    </>
  );
  return filter === "PERLU_DIJADWALKAN" ? (
    <PendingBaselineList header={header} />
  ) : (
    <ScheduleList key={filter} status={filter} header={header} />
  );
}

function ScheduleList({ status, header }: { status: "TERJADWAL" | "SELESAI"; header: ReactElement }) {
  const queue = useScheduleQueue(status);
  const cache = useScheduleCache();
  const open = (item: ScheduleView) => {
    cache.seed(item);
    router.push({ pathname: "/schedule/[scheduleId]", params: { scheduleId: item.scheduleId } });
  };

  return (
    <QueueList
      testID="schedule-queue"
      header={header}
      items={queue.data}
      error={queue.error}
      isLoading={queue.isLoading}
      isRefetching={queue.isRefetching && !queue.isFetchingNextPage}
      refetch={() => queue.refetch()}
      hasNextPage={queue.hasNextPage}
      fetchNextPage={() => queue.fetchNextPage()}
      keyOf={(i) => i.scheduleId}
      empty={EMPTY[status]}
      renderItem={(item) => (
        <QueueRow
          testID={`schedule-row-${item.scheduleId}`}
          title={item.fullName}
          subtitle={`${SCHEDULE_TYPE_LABEL[item.type]} · ${formatScheduleShort(item.startsAt)}`}
          meta={`${item.location} · ${item.officer.name}`}
          onPress={() => open(item)}
        />
      )}
    />
  );
}

function PendingBaselineList({ header }: { header: ReactElement }) {
  const pending = usePendingBaseline();

  return (
    <QueueList
      testID="pending-baseline"
      header={header}
      items={pending.data}
      error={pending.error}
      isLoading={pending.isLoading}
      isRefetching={pending.isRefetching}
      refetch={() => pending.refetch()}
      hasNextPage={false}
      fetchNextPage={() => undefined}
      keyOf={(i) => i.profileId}
      empty={EMPTY.PERLU_DIJADWALKAN}
      renderItem={(item) => (
        <QueueRow
          testID={`pending-row-${item.profileId}`}
          title={item.fullName}
          subtitle={`${item.packageName} · ${item.coach?.name ?? "Health Coach belum ditentukan"}`}
          meta={`Tenggat baseline ${formatDueDate(item.dueAt)}`}
          pills={item.overdue ? <StatusPill label="Lewat tenggat" tone="warning" /> : undefined}
          onPress={() =>
            router.push({
              pathname: "/new-schedule",
              params: { profileId: item.profileId, fullName: item.fullName, type: "BASELINE" },
            })
          }
        />
      )}
    />
  );
}
