import type {
  NotificationTarget,
  NotificationType,
  Role,
} from "@repo/contracts";
import {
  AppError,
  enqueueEvent,
  type ActionContext,
  type Tx,
} from "@repo/service-kit";
import type { MemberDeps } from "../../shared/data";
import { staffOfHub } from "../membership/service";

/**
 * Only the templates below can build one (the private member makes the type nominal), so every
 * title and body that reaches a lock screen is reviewed here.
 */
class LockScreenCopy {
  private readonly lockScreenSafe = true;
  constructor(
    readonly title: string,
    readonly body: string,
  ) {}
}
export type { LockScreenCopy };

const copy = (title: string, body: string) => new LockScreenCopy(title, body);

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

/**
 * Lock-screen safe: names, diagnoses and program details stay in the app (UU PDP). Only reviewed
 * values go in: dates and the hub name, never text staff type (a session's free-text location).
 */
export const NOTIFICATION_COPY = {
  ORDER_PROGRAM: () =>
    copy(
      "Order program baru",
      "Seorang member sudah menyetujui ketentuan. Susun programnya di tab Program.",
    ),
  PROGRAM_SIAP_DITINJAU: () =>
    copy(
      "Program Anda siap ditinjau",
      "Dokter sudah menyusun program Anda. Baca, lalu setujui atau tulis alasan bila belum sesuai.",
    ),
  PROGRAM_DITOLAK: () =>
    copy(
      "Program perlu direvisi",
      "Member belum menyetujui program dan menuliskan alasannya. Buka order untuk merevisi.",
    ),
  PROGRAM_DISETUJUI: () =>
    copy(
      "Program disetujui",
      "Member menyetujui program yang Anda susun. Berikutnya member memilih Health Coach.",
    ),
  PERLU_JADWAL_PELAKSANAAN: () =>
    copy(
      "Perlu jadwal pelaksanaan",
      "Member sudah memilih Health Coach dan membership-nya aktif. Atur tanggal mulai dan sesi komunitasnya.",
    ),
  PROGRAM_BERJALAN: (a: { startDate: string; timezone: string }) =>
    copy(
      "Program dimulai",
      `Program 12 minggu dimulai ${longDate(a.startDate, a.timezone)}. Pilih jam coaching mingguan di aplikasi.`,
    ),
  PROGRAM_BERJALAN_COACH: (a: { startDate: string; timezone: string }) =>
    copy(
      "Member baru untuk Anda",
      `Program member Anda dimulai ${longDate(a.startDate, a.timezone)}. Lihat jadwalnya di tab Jadwal.`,
    ),
  SESI_KOMUNITAS: (a: { startsAt: Date; hub: string; timezone: string }) =>
    copy(
      "Anda terdaftar di sesi komunitas",
      `${longDate(a.startsAt, a.timezone)}, ${clock(a.startsAt, a.timezone)} di ${a.hub}. 1 jam edukasi, lalu 1 jam latihan bersama.`,
    ),
  PEMBAYARAN_PERLU_REFUND: () =>
    copy(
      "Pembayaran perlu dikembalikan",
      "Satu tagihan menerima pembayaran ganda atau setelah dibatalkan. Periksa log audit tagihan dan proses refund.",
    ),
  SESI_KOMUNITAS_DIUBAH: (a: {
    startsAt: Date;
    hub: string;
    timezone: string;
  }) =>
    copy(
      "Sesi komunitas diperbarui",
      `Jadwal terbaru: ${longDate(a.startsAt, a.timezone)}, ${clock(a.startsAt, a.timezone)} di ${a.hub}. Buka aplikasi untuk lokasi dan detailnya.`,
    ),
} as const;

export type Notice = {
  userIds: string[];
  hubId: string | null;
  type: NotificationType;
  copy: LockScreenCopy;
  target: NotificationTarget | null;
};

/**
 * Writes the notice to the outbox in the caller's transaction (a `withTransaction` one, so the
 * publisher wakes on commit): it is sent exactly when the business change commits.
 */
export const notify = async (tx: Tx, ctx: ActionContext, notice: Notice) => {
  const userIds = [...new Set(notice.userIds)];
  const [first] = userIds;
  if (!first) return;
  await enqueueEvent(tx, ctx, {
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
  });
};

/**
 * Staff of a hub with any of the roles, looked up before the transaction opens so no row lock waits
 * on identity. Null when identity is down: `requireStaff` then fails only an action that needs them.
 */
export const hubStaffIds = async (
  deps: MemberDeps,
  hubId: string,
  roles: readonly Role[],
): Promise<string[] | null> => {
  try {
    const lists = await Promise.all(
      roles.map((role) => staffOfHub(deps, role, hubId)),
    );
    return lists.flat().map((s) => s.userId);
  } catch (err) {
    deps.logger.warn({ err, hubId }, "staff lookup for notification failed");
    return null;
  }
};

export const requireStaff = (userIds: string[] | null) => {
  if (!userIds) throw new AppError("UPSTREAM_UNAVAILABLE");
  return userIds;
};
