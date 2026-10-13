import type { ScreeningStatus } from "@repo/contracts";
import { router } from "expo-router";
import { useState } from "react";

import { Title } from "@/components/header";
import { Segmented } from "@/components/segmented";
import { StatusPill } from "@/components/status-pill";
import { useScreeningQueue } from "@/hooks/use-screening";
import { formatDueDate } from "@/lib/format";
import { HEALTH_STATUS_LABEL, HEALTH_STATUS_TONE, SCREENING_FILTERS } from "@/lib/labels";

import { QueueList, QueueRow } from "./queue-list";

const EMPTY: Record<ScreeningStatus, { title: string; message: string }> = {
  MENUNGGU_SKRINING: {
    title: "Tidak ada skrining menunggu",
    message: "Skrining awal dibuka otomatis setelah admin Hub memverifikasi Calon Member.",
  },
  SELESAI: { title: "Belum ada skrining selesai", message: "Skrining yang sudah diputuskan akan muncul di sini." },
};

export function ScreeningQueue() {
  const [status, setStatus] = useState<ScreeningStatus>("MENUNGGU_SKRINING");
  const queue = useScreeningQueue(status);

  return (
    <QueueList
      testID="screening-queue"
      header={
        <>
          <Title subtitle="Skrining awal wajib selesai maks. 2 hari kerja setelah verifikasi.">Skrining</Title>
          <Segmented value={status} options={SCREENING_FILTERS} onChange={setStatus} testIDPrefix="screening-filter" />
        </>
      }
      items={queue.data}
      error={queue.error}
      isLoading={queue.isLoading}
      isRefetching={queue.isRefetching && !queue.isFetchingNextPage}
      refetch={() => queue.refetch()}
      hasNextPage={queue.hasNextPage}
      fetchNextPage={() => queue.fetchNextPage()}
      keyOf={(i) => i.screeningId}
      empty={EMPTY[status]}
      renderItem={(item) => (
        <QueueRow
          testID={`screening-row-${item.screeningId}`}
          title={item.fullName}
          subtitle={[item.memberNumber, item.hubName].filter(Boolean).join(" · ")}
          meta={item.status === "MENUNGGU_SKRINING" ? `Tenggat ${formatDueDate(item.dueAt)}` : null}
          pills={
            item.healthStatus ? (
              <StatusPill label={HEALTH_STATUS_LABEL[item.healthStatus]} tone={HEALTH_STATUS_TONE[item.healthStatus]} />
            ) : item.overdue ? (
              <StatusPill label="Lewat tenggat" tone="warning" />
            ) : item.healthInfoSubmitted ? (
              <StatusPill label="Siap diskrining" tone="primary" />
            ) : (
              <StatusPill label="Menunggu data member" tone="neutral" />
            )
          }
          onPress={() => router.push({ pathname: "/screening/[screeningId]", params: { screeningId: item.screeningId } })}
        />
      )}
    />
  );
}
