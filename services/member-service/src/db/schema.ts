import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type {
  NotificationTarget,
  PaymentInstructions,
  ProgramExercise,
  ProgramMealPattern,
  ProgramNutrition,
  RedFlag,
} from "@repo/contracts";
import { tstz, uuidv7 } from "@repo/service-kit";

export { auditLog } from "@repo/service-kit";

export const registrationStatusEnum = pgEnum("status_registrasi", [
  "MENUNGGU_VERIFIKASI",
  "TERVERIFIKASI",
  "DITOLAK",
]);
export const sexEnum = pgEnum("jenis_kelamin", ["LAKI_LAKI", "PEREMPUAN"]);
export const documentTypeEnum = pgEnum("jenis_dokumen", [
  "KTP",
  "VIDEO_MOTIVASI",
  "DOKUMEN_KESEHATAN",
]);
export const screeningStatusEnum = pgEnum("status_skrining", [
  "MENUNGGU_SKRINING",
  "SELESAI",
]);
export const healthStatusEnum = pgEnum("status_kesehatan", [
  "HIJAU",
  "KUNING",
  "MERAH",
]);
export const agreementTypeEnum = pgEnum("jenis_persetujuan", [
  "HAK_KEWAJIBAN",
  "PRIVASI_DATA",
  "KEIKUTSERTAAN_PROGRAM",
  "KANAL_KOMUNITAS",
]);
export const invoiceStatusEnum = pgEnum("status_tagihan", [
  "MENUNGGU_PEMBAYARAN",
  "MENUNGGU_VERIFIKASI",
  "LUNAS",
  "DIBATALKAN",
]);
export const proofStatusEnum = pgEnum("status_bukti", [
  "MENUNGGU_VERIFIKASI",
  "DITERIMA",
  "DITOLAK",
]);
export const communicationPreferenceEnum = pgEnum("preferensi_komunikasi", [
  "WHATSAPP",
  "TELEPON",
  "EMAIL",
]);
export const baselineDomainEnum = pgEnum("domain_baseline", [
  "INDEKS_TUBUH",
  "AKTIVITAS_HARIAN",
  "EXERCISE_KEMAMPUAN_FISIK",
  "TIDUR",
  "POLA_MAKAN",
  "NUTRISI_KHUSUS",
  "STATUS_PSIKOLOGIS",
  "SOCIAL_ENGAGEMENT",
]);
export const baselineDataStatusEnum = pgEnum("status_data_baseline", [
  "TERSEDIA",
  "BELUM_DIUKUR",
  "TIDAK_BERLAKU",
]);
export const scheduleTypeEnum = pgEnum("jenis_jadwal", [
  "SKRINING",
  "BASELINE",
  "MONITORING_MINGGU_6",
  "MONITORING_MINGGU_12",
  "ONBOARDING",
  "KONSULTASI",
  "SESI_COACHING",
]);
export const scheduleStatusEnum = pgEnum("status_jadwal", [
  "TERJADWAL",
  "SELESAI",
  "DIBATALKAN",
]);
export const attendanceEnum = pgEnum("kehadiran", [
  "HADIR",
  "TIDAK_HADIR",
  "IZIN",
]);
export const billingPeriodEnum = pgEnum("periode_tagihan", [
  "BULANAN",
  "TAHUNAN",
]);
export const screeningDirectiveEnum = pgEnum("arahan_skrining", [
  "LANJUT_ASESMEN",
  "LANJUT_DENGAN_MONITORING",
  "TUNDA",
  "RUJUK",
  "TINDAK_LANJUT",
]);

export const programStatusEnum = pgEnum("status_program", [
  "MENUNGGU_PROGRAM",
  "MENUNGGU_PERSETUJUAN",
  "PERLU_REVISI",
  "PILIH_COACH",
  "MENUNGGU_JADWAL",
  "BERJALAN",
]);
export const programDecisionEnum = pgEnum("keputusan_program", [
  "DISETUJUI",
  "DITOLAK",
]);
export const notificationTypeEnum = pgEnum("jenis_notifikasi", [
  "ORDER_PROGRAM",
  "PROGRAM_SIAP_DITINJAU",
  "PROGRAM_DITOLAK",
  "PROGRAM_DISETUJUI",
  "PERLU_JADWAL_PELAKSANAAN",
  "PROGRAM_BERJALAN",
  "SESI_KOMUNITAS",
]);

/** Copy of identity-service hubs, loaded at startup and refreshed when an unknown hub is requested. */
export const hubRefs = pgTable("hub_ref", {
  hubId: uuid("hub_id").primaryKey(),
  code: text("kode").notNull(),
  name: text("nama").notNull(),
  timezone: text("zona_waktu").notNull(),
  status: text("status").notNull(),
  updatedAt: tstz("diperbarui_pada").notNull().defaultNow(),
});

const id = () =>
  uuid("id")
    .primaryKey()
    .$defaultFn(() => uuidv7());
const timestamps = () => ({
  createdAt: tstz("dibuat_pada").notNull().defaultNow(),
  updatedAt: tstz("diperbarui_pada")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const profiles = pgTable(
  "profil_member",
  {
    id: id(),
    userId: uuid("user_id").notNull(),
    hubId: uuid("hub_id").notNull(),
    status: registrationStatusEnum("status")
      .notNull()
      .default("MENUNGGU_VERIFIKASI"),
    memberNumber: text("nomor_member"),
    fullName: text("nama_lengkap").notNull(),
    birthDate: date("tanggal_lahir", { mode: "string" }).notNull(),
    sex: sexEnum("jenis_kelamin").notNull(),
    phone: text("telepon"),
    verifiedAt: tstz("diverifikasi_pada"),
    verifiedBy: uuid("diverifikasi_oleh"),
    rejectionReason: text("alasan_penolakan"),
    reappliedAt: tstz("diajukan_ulang_pada"),
    nik: text("nik"),
    motivationNote: text("catatan_motivasi"),
    address: text("alamat"),
    communicationPreference: communicationPreferenceEnum(
      "preferensi_komunikasi",
    ),
    emergencyContactName: text("kontak_darurat_nama"),
    emergencyContactRelationship: text("kontak_darurat_hubungan"),
    emergencyContactPhone: text("kontak_darurat_telepon"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("profil_member_user_uq").on(t.userId),
    uniqueIndex("profil_member_nomor_uq")
      .on(t.memberNumber)
      .where(sql`${t.memberNumber} is not null`),
    uniqueIndex("profil_member_nik_uq")
      .on(t.nik)
      .where(sql`${t.nik} is not null`),
    index("profil_member_status_idx").on(t.status, t.hubId),
  ],
);

/** KTP photo and motivation video; a row counts once its upload is confirmed and the latest per type is current. */
export const registrationDocuments = pgTable(
  "dokumen_pendaftaran",
  {
    id: id(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    type: documentTypeEnum("jenis").notNull(),
    objectKey: text("object_key").notNull(),
    fileName: text("nama_file").notNull(),
    contentType: text("tipe_mime").notNull(),
    sizeBytes: integer("ukuran_byte").notNull(),
    uploadedAt: tstz("diunggah_pada"),
    createdAt: tstz("dibuat_pada").notNull().defaultNow(),
  },
  (t) => [index("dokumen_pendaftaran_profil_idx").on(t.profileId, t.type)],
);

/** First screening, opened when the member is verified (SLA ≤ 2 hari kerja): member health info + Form Hasil Skrining by the doctor. */
export const screenings = pgTable(
  "skrining_awal",
  {
    id: id(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    hubId: uuid("hub_id").notNull(),
    status: screeningStatusEnum("status")
      .notNull()
      .default("MENUNGGU_SKRINING"),
    dueAt: tstz("tenggat").notNull(),
    complaintsGoals: text("keluhan_tujuan"),
    medicalHistory: text("riwayat_kesehatan"),
    medicationsAllergies: text("obat_suplemen_alergi"),
    activityLimitations: text("keterbatasan_aktivitas"),
    redFlags: text("tanda_bahaya").array().$type<RedFlag[]>(),
    healthInfoSubmittedAt: tstz("diisi_member_pada"),
    anamnesisComplaintsGoals: text("anamnesis_keluhan_tujuan"),
    anamnesisRelevantHistory: text("anamnesis_riwayat_relevan"),
    anamnesisMedicationsAllergies: text("anamnesis_obat_suplemen_alergi"),
    examination: text("pemeriksaan_hasil"),
    clinicalAssessment: text("pertimbangan_klinis"),
    healthStatus: healthStatusEnum("status_kesehatan"),
    directive: screeningDirectiveEnum("arahan"),
    directiveNotes: text("catatan_arahan"),
    location: text("lokasi"),
    doctorId: uuid("dokter_id"),
    decidedAt: tstz("diputuskan_pada"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("skrining_awal_profil_uq").on(t.profileId),
    index("skrining_awal_status_idx").on(t.status, t.hubId, t.dueAt),
  ],
);

/** Package catalogue for every hub (SOP Registrasi langkah 6); managed by SUPER_ADMIN_IT only. */
export const packages = pgTable(
  "paket",
  {
    id: id(),
    code: text("kode").notNull(),
    name: text("nama").notNull(),
    description: text("deskripsi").notNull().default(""),
    duration: text("durasi").notNull(),
    schedule: text("jadwal").notNull().default(""),
    benefits: text("manfaat").array().notNull(),
    included: text("termasuk").array().notNull(),
    excluded: text("tidak_termasuk").array().notNull(),
    active: boolean("aktif").notNull().default(true),
    sortOrder: integer("urutan").notNull().default(0),
    ...timestamps(),
  },
  (t) => [uniqueIndex("paket_kode_uq").on(t.code)],
);

/** One price per billing period; amounts in whole rupiah. */
export const packagePrices = pgTable(
  "harga_paket",
  {
    id: id(),
    packageId: uuid("paket_id")
      .notNull()
      .references(() => packages.id, { onDelete: "cascade" }),
    period: billingPeriodEnum("periode").notNull(),
    price: integer("harga").notNull(),
    discountPercent: integer("diskon_persen").notNull().default(0),
    ...timestamps(),
  },
  (t) => [uniqueIndex("harga_paket_periode_uq").on(t.packageId, t.period)],
);

/** Every acknowledgement/consent decision (SOP Registrasi langkah 7–8); append-only, the latest row per type counts. */
export const agreements = pgTable(
  "persetujuan_member",
  {
    id: id(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    type: agreementTypeEnum("jenis").notNull(),
    version: text("versi_dokumen").notNull(),
    accepted: boolean("disetujui").notNull(),
    items: text("butir_disetujui").array().notNull(),
    notes: text("catatan"),
    decidedAt: tstz("diputuskan_pada").notNull().defaultNow(),
  },
  (t) => [index("persetujuan_member_profil_idx").on(t.profileId, t.type)],
);

/** Invoice with a snapshot of package, price and payment account at the time it was issued (SOP langkah 9). */
export const invoices = pgTable(
  "tagihan",
  {
    id: id(),
    invoiceNumber: text("nomor_tagihan").notNull(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    hubId: uuid("hub_id").notNull(),
    packageId: uuid("paket_id")
      .notNull()
      .references(() => packages.id),
    packageCode: text("kode_paket").notNull(),
    packageName: text("nama_paket").notNull(),
    period: billingPeriodEnum("periode").notNull(),
    price: integer("harga").notNull(),
    discountPercent: integer("diskon_persen").notNull(),
    total: integer("total").notNull(),
    status: invoiceStatusEnum("status")
      .notNull()
      .default("MENUNGGU_PEMBAYARAN"),
    paymentInstructions: jsonb("instruksi_pembayaran")
      .$type<PaymentInstructions>()
      .notNull(),
    verificationDueAt: tstz("tenggat_verifikasi"),
    paidAt: tstz("lunas_pada"),
    paidVerifiedBy: uuid("lunas_diverifikasi_oleh"),
    cancelledAt: tstz("dibatalkan_pada"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("tagihan_nomor_uq").on(t.invoiceNumber),
    uniqueIndex("tagihan_terbuka_uq")
      .on(t.profileId)
      .where(
        sql`${t.status} in ('MENUNGGU_PEMBAYARAN', 'MENUNGGU_VERIFIKASI')`,
      ),
    index("tagihan_status_idx").on(t.status, t.hubId),
  ],
);

/** Proof of transfer; a row is created with the upload URL and counts only once the upload is confirmed. */
export const paymentProofs = pgTable(
  "bukti_pembayaran",
  {
    id: id(),
    invoiceId: uuid("tagihan_id")
      .notNull()
      .references(() => invoices.id),
    objectKey: text("object_key").notNull(),
    fileName: text("nama_file").notNull(),
    contentType: text("tipe_mime").notNull(),
    sizeBytes: integer("ukuran_byte").notNull(),
    status: proofStatusEnum("status").notNull().default("MENUNGGU_VERIFIKASI"),
    uploadedAt: tstz("diunggah_pada"),
    rejectionReason: text("alasan_penolakan"),
    reviewedBy: uuid("diperiksa_oleh"),
    reviewedAt: tstz("diperiksa_pada"),
    createdAt: tstz("dibuat_pada").notNull().defaultNow(),
  },
  (t) => [index("bukti_pembayaran_tagihan_idx").on(t.invoiceId)],
);

/** Membership period opened automatically when the invoice is paid (SOP Registrasi langkah 10). */
export const memberships = pgTable(
  "periode_membership",
  {
    id: id(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    hubId: uuid("hub_id").notNull(),
    invoiceId: uuid("tagihan_id")
      .notNull()
      .references(() => invoices.id),
    packageId: uuid("paket_id").notNull(),
    packageName: text("nama_paket").notNull(),
    period: billingPeriodEnum("periode").notNull(),
    startDate: date("mulai", { mode: "string" }).notNull(),
    endDate: date("berakhir", { mode: "string" }).notNull(),
    coachUserId: uuid("coach_user_id"),
    coachName: text("coach_nama"),
    onboardingCompletedAt: tstz("onboarding_selesai_pada"),
    onboardingVersion: text("versi_onboarding"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("periode_membership_tagihan_uq").on(t.invoiceId),
    index("periode_membership_profil_idx").on(t.profileId, t.startDate),
  ],
);

export const passports = pgTable(
  "paspor_sehat",
  {
    id: id(),
    passportNumber: text("nomor_paspor").notNull(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    membershipId: uuid("membership_id")
      .notNull()
      .references(() => memberships.id),
    issuedAt: tstz("diterbitkan_pada").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("paspor_sehat_nomor_uq").on(t.passportNumber),
    uniqueIndex("paspor_sehat_membership_uq").on(t.membershipId),
  ],
);

/** Append-only: every change to a domain is a new version; validation applies to that version only (SRS M1-R02). */
export const baselineEntries = pgTable(
  "baseline_paspor",
  {
    id: id(),
    passportId: uuid("paspor_id")
      .notNull()
      .references(() => passports.id),
    domain: baselineDomainEnum("domain").notNull(),
    version: integer("versi").notNull(),
    status: baselineDataStatusEnum("status_data").notNull(),
    finding: text("temuan"),
    measuredOn: date("tanggal_ukur", { mode: "string" }),
    source: text("sumber"),
    reason: text("alasan"),
    changeReason: text("alasan_perubahan"),
    recordedBy: uuid("diisi_oleh").notNull(),
    recordedByName: text("diisi_oleh_nama").notNull(),
    validatedBy: uuid("divalidasi_oleh"),
    validatedByName: text("divalidasi_oleh_nama"),
    validatedAt: tstz("divalidasi_pada"),
    createdAt: tstz("dibuat_pada").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("baseline_paspor_versi_uq").on(
      t.passportId,
      t.domain,
      t.version,
    ),
  ],
);

/** Appointments set by Admin Hub or Health Coach: the screening visit before membership, then baseline, week 6 and week 12. */
export const schedules = pgTable(
  "jadwal_member",
  {
    id: id(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    hubId: uuid("hub_id").notNull(),
    membershipId: uuid("membership_id").references(() => memberships.id),
    type: scheduleTypeEnum("jenis").notNull(),
    startsAt: tstz("mulai").notNull(),
    durationMinutes: integer("durasi_menit").notNull(),
    location: text("lokasi").notNull(),
    officerUserId: uuid("petugas_user_id").notNull(),
    officerName: text("petugas_nama").notNull(),
    notes: text("catatan"),
    status: scheduleStatusEnum("status").notNull().default("TERJADWAL"),
    createdBy: uuid("dibuat_oleh"),
    ...timestamps(),
  },
  (t) => [
    index("jadwal_member_hub_idx").on(t.hubId, t.status, t.startsAt),
    index("jadwal_member_profil_idx").on(t.profileId),
  ],
);

/** Order program: opened when the agreements are complete, built by the doctor, approved by the member, then scheduled. */
export const programs = pgTable(
  "program_member",
  {
    id: id(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    hubId: uuid("hub_id").notNull(),
    status: programStatusEnum("status").notNull().default("MENUNGGU_PROGRAM"),
    orderedAt: tstz("dipesan_pada").notNull().defaultNow(),
    coachUserId: uuid("coach_user_id"),
    coachName: text("coach_nama"),
    coachChosenAt: tstz("coach_dipilih_pada"),
    startDate: date("mulai", { mode: "string" }),
    endDate: date("berakhir", { mode: "string" }),
    scheduledBy: uuid("dijadwalkan_oleh"),
    scheduledAt: tstz("dijadwalkan_pada"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("program_member_profil_uq").on(t.profileId),
    index("program_member_status_idx").on(t.status, t.hubId),
  ],
);

/** Append-only: every program the doctor sends is a new version; the member's decision is recorded on it. */
export const programVersions = pgTable(
  "versi_program",
  {
    id: id(),
    programId: uuid("program_id")
      .notNull()
      .references(() => programs.id),
    version: integer("versi").notNull(),
    exercises: jsonb("latihan").$type<ProgramExercise[]>().notNull(),
    mealPattern: jsonb("pola_makan").$type<ProgramMealPattern>().notNull(),
    nutrition: jsonb("nutrisi_khusus").$type<ProgramNutrition[]>().notNull(),
    notes: text("catatan"),
    createdBy: uuid("dibuat_oleh").notNull(),
    createdByName: text("dibuat_oleh_nama").notNull(),
    createdAt: tstz("dibuat_pada").notNull().defaultNow(),
    decision: programDecisionEnum("keputusan_member"),
    rejectionReason: text("alasan_penolakan"),
    decidedAt: tstz("diputuskan_pada"),
  },
  (t) => [uniqueIndex("versi_program_uq").on(t.programId, t.version)],
);

/** Weekly sesi komunitas at the hub (2 jam: 1 jam edukasi, 1 jam latihan bersama), created by Admin Hub. */
export const communityEvents = pgTable(
  "acara_komunitas",
  {
    id: id(),
    hubId: uuid("hub_id").notNull(),
    seriesId: uuid("seri_id").notNull(),
    startsAt: tstz("mulai").notNull(),
    durationMinutes: integer("durasi_menit").notNull(),
    location: text("lokasi").notNull(),
    educationTopic: text("topik_edukasi").notNull(),
    exerciseFocus: text("latihan_bersama").notNull(),
    notes: text("catatan"),
    status: scheduleStatusEnum("status").notNull().default("TERJADWAL"),
    createdBy: uuid("dibuat_oleh").notNull(),
    ...timestamps(),
  },
  (t) => [
    index("acara_komunitas_hub_idx").on(t.hubId, t.startsAt),
    index("acara_komunitas_seri_idx").on(t.seriesId, t.startsAt),
  ],
);

export const communityParticipants = pgTable(
  "peserta_acara",
  {
    id: id(),
    eventId: uuid("acara_id")
      .notNull()
      .references(() => communityEvents.id),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    assignedBy: uuid("ditugaskan_oleh").notNull(),
    assignedAt: tstz("ditugaskan_pada").notNull().defaultNow(),
    attendance: attendanceEnum("kehadiran"),
    attendanceRecordedBy: uuid("kehadiran_dicatat_oleh"),
    attendanceRecordedAt: tstz("kehadiran_dicatat_pada"),
  },
  (t) => [
    uniqueIndex("peserta_acara_uq").on(t.eventId, t.profileId),
    index("peserta_acara_profil_idx").on(t.profileId),
  ],
);

/** In-app inbox; push messages mirror it without any health content. */
export const notifications = pgTable(
  "notifikasi",
  {
    id: id(),
    userId: uuid("user_id").notNull(),
    hubId: uuid("hub_id"),
    type: notificationTypeEnum("jenis").notNull(),
    title: text("judul").notNull(),
    body: text("isi").notNull(),
    target: jsonb("tautan").$type<NotificationTarget>(),
    readAt: tstz("dibaca_pada"),
    createdAt: tstz("dibuat_pada").notNull().defaultNow(),
  },
  (t) => [index("notifikasi_user_idx").on(t.userId, t.createdAt)],
);

export const pushDevices = pgTable(
  "perangkat_push",
  {
    id: id(),
    userId: uuid("user_id").notNull(),
    token: text("token").notNull(),
    platform: text("platform").notNull(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("perangkat_push_token_uq").on(t.token),
    index("perangkat_push_user_idx").on(t.userId),
  ],
);
