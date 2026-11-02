import type { RegistrationStatus } from "@repo/contracts";
import { router } from "expo-router";
import { useState } from "react";

import { Title } from "@/components/header";
import { RegistrationStatusPill } from "@/components/profile";
import { Segmented } from "@/components/segmented";
import { useRegistrationQueue } from "@/hooks/verification/use-verification";
import { formatDate } from "@/lib/format";
import { STATUS_FILTERS } from "@/lib/labels";

import { QueueList, QueueRow } from "./queue-list";

type Filter = RegistrationStatus | "SEMUA";

const FILTERS: { value: Filter; label: string }[] = [{ value: "SEMUA", label: "Semua" }, ...STATUS_FILTERS];

const EMPTY: Record<Filter, { title: string; message: string }> = {
  SEMUA: { title: "Belum ada pendaftar", message: "Calon Member yang mendaftar di Hub Anda akan muncul di sini." },
  MENUNGGU_VERIFIKASI: {
    title: "Tidak ada antrean",
    message: "Calon Member yang baru mendaftar di Hub Anda akan muncul di sini.",
  },
  TERVERIFIKASI: { title: "Belum ada member terverifikasi", message: "Member yang sudah Anda verifikasi akan muncul di sini." },
  DITOLAK: { title: "Tidak ada pendaftaran ditolak", message: "Pendaftaran yang ditolak akan muncul di sini." },
};

export function VerificationQueue() {
  const [status, setStatus] = useState<Filter>("SEMUA");
  const queue = useRegistrationQueue(status === "SEMUA" ? undefined : status);

  return (
    <QueueList
      testID="verification-queue"
      header={
        <>
          <Title subtitle="Periksa data Calon Member, lalu verifikasi untuk menerbitkan Member ID.">Verifikasi</Title>
          <Segmented value={status} options={FILTERS} onChange={setStatus} testIDPrefix="registration-filter" />
        </>
      }
      items={queue.data}
      error={queue.error}
      isLoading={queue.isLoading}
      isRefetching={queue.isRefetching && !queue.isFetchingNextPage}
      refetch={() => queue.refetch()}
      hasNextPage={queue.hasNextPage}
      fetchNextPage={() => queue.fetchNextPage()}
      keyOf={(i) => i.profileId}
      empty={EMPTY[status]}
      renderItem={(item) => (
        <QueueRow
          testID={`registration-row-${item.profileId}`}
          title={item.fullName}
          subtitle={item.memberNumber ?? item.hubName}
          meta={`Daftar ${formatDate(item.createdAt)}`}
          pills={<RegistrationStatusPill profile={item} />}
          onPress={() => router.push({ pathname: "/registration/[profileId]", params: { profileId: item.profileId } })}
        />
      )}
    />
  );
}
