import type {
  NotificationTarget,
  NotificationType,
  Role,
} from "@repo/contracts";
import {
  enqueueEvent,
  systemContext,
  withTransaction,
} from "@repo/service-kit";
import { SERVICE, type MemberDeps } from "../../shared/data";
import { staffOfHub } from "../membership/service";

type Copy = { title: string; body: string };

const longDate = (at: Date | string, timezone: string) =>
  new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: timezone,
  }).format(typeof at === "string" ? new Date(`${at}T12:00:00Z`) : at);

const clock = (at: Date, timezone: string) =>
  new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone,
  }).format(at);

/** Lock-screen safe: names, diagnoses and program details stay in the app (UU PDP). */
export const NOTIFICATION_COPY = {
  ORDER_PROGRAM: (): Copy => ({
    title: "Order program baru",
    body: "Seorang member sudah menyetujui ketentuan. Susun programnya di tab Program.",
  }),
  PROGRAM_SIAP_DITINJAU: (): Copy => ({
    title: "Program Anda siap ditinjau",
    body: "Dokter sudah menyusun program Anda. Baca, lalu setujui atau tulis alasan bila belum sesuai.",
  }),
  PROGRAM_DITOLAK: (): Copy => ({
    title: "Program perlu direvisi",
    body: "Member belum menyetujui program dan menuliskan alasannya. Buka order untuk merevisi.",
  }),
  PROGRAM_DISETUJUI: (): Copy => ({
    title: "Program disetujui",
    body: "Member menyetujui program yang Anda susun. Berikutnya member memilih Health Coach.",
  }),
  PERLU_JADWAL_PELAKSANAAN: (): Copy => ({
    title: "Perlu jadwal pelaksanaan",
    body: "Member sudah memilih Health Coach dan membership-nya aktif. Atur tanggal mulai dan sesi komunitasnya.",
  }),
  PROGRAM_BERJALAN: (a: { startDate: string; timezone: string }): Copy => ({
    title: "Program dimulai",
    body: `Program 12 minggu dimulai ${longDate(a.startDate, a.timezone)}. Pilih jam coaching mingguan di aplikasi.`,
  }),
  PROGRAM_BERJALAN_COACH: (a: {
    startDate: string;
    timezone: string;
  }): Copy => ({
    title: "Member baru untuk Anda",
    body: `Program member Anda dimulai ${longDate(a.startDate, a.timezone)}. Lihat jadwalnya di tab Jadwal.`,
  }),
  SESI_KOMUNITAS: (a: {
    startsAt: Date;
    location: string;
    timezone: string;
  }): Copy => ({
    title: "Anda terdaftar di sesi komunitas",
    body: `${longDate(a.startsAt, a.timezone)}, ${clock(a.startsAt, a.timezone)} di ${a.location}. 1 jam edukasi, lalu 1 jam latihan bersama.`,
  }),
  SESI_KOMUNITAS_DIUBAH: (a: {
    startsAt: Date;
    location: string;
    timezone: string;
  }): Copy => ({
    title: "Sesi komunitas diperbarui",
    body: `Jadwal terbaru: ${longDate(a.startsAt, a.timezone)}, ${clock(a.startsAt, a.timezone)} di ${a.location}. Buka aplikasi untuk detailnya.`,
  }),
} as const;

export type Notice = {
  userIds: string[];
  hubId: string | null;
  type: NotificationType;
  copy: Copy;
  target: NotificationTarget | null;
};

/**
 * Runs after the business transaction commits and hands the notice to notification-service through
 * the outbox. Queues stay the source of truth, so a failure is logged and never fails the request.
 */
export const notify = async (deps: MemberDeps, notice: Notice) => {
  const userIds = [...new Set(notice.userIds)];
  const [first] = userIds;
  if (!first) return;
  try {
    await withTransaction(deps.db, (tx) =>
      enqueueEvent(tx, systemContext(SERVICE), {
        type: "notification.requested.v1",
        aggregateId: notice.target?.id ?? first,
        hubId: notice.hubId,
        data: {
          userIds,
          hubId: notice.hubId,
          type: notice.type,
          title: notice.copy.title,
          body: notice.copy.body,
          target: notice.target,
        },
      }),
    );
  } catch (err) {
    deps.logger.warn({ err, type: notice.type }, "notification not queued");
  }
};

/** Staff of a hub with any of the roles; identity has one role per query. */
export const hubStaffIds = async (
  deps: MemberDeps,
  hubId: string,
  roles: Role[],
) => {
  try {
    const lists = await Promise.all(
      roles.map((role) => staffOfHub(deps, role, hubId)),
    );
    return lists.flat().map((s) => s.userId);
  } catch (err) {
    deps.logger.warn({ err, hubId }, "staff lookup for notification failed");
    return [];
  }
};
