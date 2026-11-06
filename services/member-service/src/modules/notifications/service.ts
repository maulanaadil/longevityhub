import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type {
  NotificationTarget,
  NotificationType,
  NotificationView,
  RegisterDeviceRequest,
  Role,
} from "@repo/contracts";
import { notifications, pushDevices } from "./schema";
import type { MemberDeps } from "../../shared/data";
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
 * Runs after the business transaction commits: queues stay the source of truth, so a failure here is
 * logged and never fails the caller's request.
 */
export const notify = async (deps: MemberDeps, notice: Notice) => {
  const userIds = [...new Set(notice.userIds)];
  if (!userIds.length) return;
  try {
    const rows = await deps.db
      .insert(notifications)
      .values(
        userIds.map((userId) => ({
          userId,
          hubId: notice.hubId,
          type: notice.type,
          title: notice.copy.title,
          body: notice.copy.body,
          target: notice.target,
        })),
      )
      .returning({ id: notifications.id, userId: notifications.userId });
    const devices = await deps.db
      .select()
      .from(pushDevices)
      .where(inArray(pushDevices.userId, userIds));
    if (!devices.length) return;
    const idByUser = new Map(rows.map((r) => [r.userId, r.id]));
    const { invalidTokens } = await deps.push.send(
      devices.map((d) => ({
        to: d.token,
        title: notice.copy.title,
        body: notice.copy.body,
        data: {
          notificationId: idByUser.get(d.userId),
          type: notice.type,
          ...(notice.target ? { target: notice.target } : {}),
        },
      })),
    );
    if (invalidTokens.length)
      await deps.db
        .delete(pushDevices)
        .where(inArray(pushDevices.token, invalidTokens));
  } catch (err) {
    deps.logger.warn({ err, type: notice.type }, "notification not delivered");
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

const toView = (n: typeof notifications.$inferSelect): NotificationView => ({
  notificationId: n.id,
  type: n.type,
  title: n.title,
  body: n.body,
  target: n.target,
  readAt: n.readAt?.toISOString() ?? null,
  createdAt: n.createdAt.toISOString(),
});

export const listMine = async (deps: MemberDeps, userId: string) => {
  const items = await deps.db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(50);
  const [{ unread }] = (await deps.db
    .select({ unread: sql<number>`count(*)::int` })
    .from(notifications)
    .where(
      and(eq(notifications.userId, userId), isNull(notifications.readAt)),
    )) as [{ unread: number }];
  return { items: items.map(toView), unreadCount: unread };
};

export const markRead = async (
  deps: MemberDeps,
  userId: string,
  ids: string[] | undefined,
) => {
  await deps.db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.userId, userId),
        isNull(notifications.readAt),
        ids ? inArray(notifications.id, ids) : undefined,
      ),
    );
  return listMine(deps, userId);
};

/** A device token belongs to whoever signed in last on that phone. */
export const registerDevice = async (
  deps: MemberDeps,
  userId: string,
  input: RegisterDeviceRequest,
) => {
  await deps.db
    .insert(pushDevices)
    .values({ userId, token: input.token, platform: input.platform })
    .onConflictDoUpdate({
      target: pushDevices.token,
      set: { userId, platform: input.platform, updatedAt: new Date() },
    });
};

export const unregisterDevice = async (
  deps: MemberDeps,
  userId: string,
  token: string,
) => {
  await deps.db
    .delete(pushDevices)
    .where(and(eq(pushDevices.userId, userId), eq(pushDevices.token, token)));
};
