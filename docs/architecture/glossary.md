# Glossary: Code (EN) ↔ Database (ID) ↔ SRS

Single reference for the naming convention in [cross-cutting §7](./cross-cutting.md#7-language--naming-convention). **Add a row in the same PR that introduces a new table, column or status.**

## Common columns

| Code (TS)                 | DB column                         | Meaning                                        |
| ------------------------- | --------------------------------- | ---------------------------------------------- |
| `id`                      | `id`                              | UUIDv7                                         |
| `createdAt` / `updatedAt` | `dibuat_pada` / `diperbarui_pada` | UTC `timestamptz`                              |
| `createdBy` / `updatedBy` | `dibuat_oleh` / `diperbarui_oleh` | user id                                        |
| `version`                 | `versi`                           | optimistic lock (`If-Match`)                   |
| `archivedAt`              | `diarsipkan_pada`                 | soft archive (no hard delete of business data) |
| `reason`                  | `alasan`                          | mandatory on status changes/overrides          |
| `picUserId`               | `pic_user_id`                     | person in charge (PIC)                         |
| `dueAt`                   | `tenggat`                         | due date/time                                  |

## Statuses (stored values)

| Concept                           | Code type                  | DB enum / column        | Values                                                                                                                                                                                        | SRS                             |
| --------------------------------- | -------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Registration status               | `RegistrationStatus`       | `status_registrasi`     | `MENUNGGU_VERIFIKASI` (Calon Member), `TERVERIFIKASI`, `DITOLAK`                                                                                                                              | A2, M2.3                        |
| First screening status            | `ScreeningStatus`          | `status_skrining`       | `MENUNGGU_SKRINING`, `SELESAI`                                                                                                                                                                | PO procedure step 5             |
| Health status (screening)         | `HealthStatus`             | `status_kesehatan`      | `HIJAU`, `KUNING`, `MERAH`                                                                                                                                                                    | SOP Skrining §6                 |
| Screening directive               | `ScreeningDirective`       | `arahan_skrining`       | `LANJUT_ASESMEN`, `LANJUT_DENGAN_MONITORING`, `TUNDA`, `RUJUK`, `TINDAK_LANJUT`                                                                                                               | SOP Skrining Lampiran 1         |
| Eligibility (derived, not stored) | `Eligibility`              | –                       | `LAYAK`, `LAYAK_BERSYARAT`, `DITUNDA`, `DIRUJUK`                                                                                                                                              | SOP Registrasi §7               |
| Red flag (`tanda_bahaya`)         | `RedFlag`                  | – (text[])              | `NYERI_DADA`, `SESAK_BERAT`, `PINGSAN`, `KELEMAHAN_MENDADAK`                                                                                                                                  | Paspor Sehat p.5                |
| Sex                               | `Sex`                      | `jenis_kelamin`         | `LAKI_LAKI`, `PEREMPUAN`                                                                                                                                                                      | M2.2                            |
| Registration document type        | `RegistrationDocumentType` | `jenis_dokumen`         | `KTP`, `VIDEO_MOTIVASI` (video perkenalan: kenapa ingin bergabung), `DOKUMEN_KESEHATAN` (surat dokter, optional when re-applying)                                                             | Revisi alur registrasi Okt 2026 |
| Billing period                    | `BillingPeriod`            | `periode_tagihan`       | `BULANAN`, `TAHUNAN`                                                                                                                                                                          | SOP Registrasi langkah 6        |
| Agreement type                    | `AgreementType`            | `jenis_persetujuan`     | `HAK_KEWAJIBAN`, `PRIVASI_DATA`, `KEIKUTSERTAAN_PROGRAM`, `KANAL_KOMUNITAS`                                                                                                                   | SOP Registrasi langkah 7–8      |
| Invoice status                    | `InvoiceStatus`            | `status_tagihan`        | `MENUNGGU_PEMBAYARAN`, `MENUNGGU_VERIFIKASI`, `LUNAS`, `DIBATALKAN`                                                                                                                           | SOP Registrasi langkah 9        |
| Payment proof status              | `ProofStatus`              | `status_bukti`          | `MENUNGGU_VERIFIKASI`, `DITERIMA`, `DITOLAK`                                                                                                                                                  | SOP Registrasi langkah 9        |
| Payment method                    | `PaymentMethod`            | `metode_pembayaran`     | `TRANSFER_MANUAL`, `MIDTRANS` (set when the invoice turns `LUNAS`)                                                                                                                            | Midtrans Nov 2026               |
| Midtrans transaction status       | –                          | `status_transaksi_midtrans`| `MENUNGGU`, `BERHASIL`, `GAGAL` (one Snap checkout per attempt)                                                                                                                               | Midtrans Nov 2026               |
| Communication preference          | `CommunicationPreference`  | `preferensi_komunikasi` | `WHATSAPP`, `TELEPON`, `EMAIL`                                                                                                                                                                | Paspor Sehat p.3                |
| Membership status (derived)       | `MembershipStatus`         | –                       | `AKTIF`, `BERAKHIR`                                                                                                                                                                           | SOP Registrasi langkah 10       |
| Baseline domain                   | `BaselineDomain`           | `domain_baseline`       | `INDEKS_TUBUH`, `AKTIVITAS_HARIAN`, `EXERCISE_KEMAMPUAN_FISIK`, `TIDUR`, `POLA_MAKAN`, `NUTRISI_KHUSUS`, `STATUS_PSIKOLOGIS`, `SOCIAL_ENGAGEMENT`                                             | Paspor pp. 6–10, SRS M1.2       |
| Baseline data status              | `BaselineDataStatus`       | `status_data_baseline`  | `TERSEDIA`, `BELUM_DIUKUR`, `TIDAK_BERLAKU` (N/A); the last two need `alasan`                                                                                                                 | SRS M1.2                        |
| Schedule type                     | `ScheduleType`             | `jenis_jadwal`          | `SKRINING` (kunjungan skrining awal di Hub), `BASELINE`, `MONITORING_MINGGU_6`, `MONITORING_MINGGU_12`, `ONBOARDING`, `KONSULTASI`, `SESI_COACHING` (1:1 mingguan, dipesan member)            | SOP Registrasi langkah 5 & 11   |
| Schedule status                   | `ScheduleStatus`           | `status_jadwal`         | `TERJADWAL`, `SELESAI`, `DIBATALKAN`                                                                                                                                                          | SOP Registrasi langkah 11       |
| Attendance                        | `Attendance`               | `kehadiran`             | `HADIR`, `TIDAK_HADIR`, `IZIN` (absen dengan pemberitahuan); kosong = belum dicatat                                                                                                           | Sesi komunitas mingguan         |
| Account status                    | `AccountStatus`            | `status_akun`           | `DIUNDANG` (staff), `AKTIF`, `TERKUNCI`, `NONAKTIF`                                                                                                                                           | X-R01                           |
| Role                              | `Role`                     | `peran`                 | `SUPER_ADMIN_IT`, `HUB_LEAD`, `ADMIN_CRM`, `DOKTER`, `HEALTH_COACH`, `FINANCE`, `MEMBER`                                                                                                      | A2                              |
| Clinical _(Phase 2)_              | `ClinicalStatus`           | `status_klinis`         | `HIJAU`, `KUNING`, `MERAH` (+ `BELUM_DISKRINING`)                                                                                                                                             | A2                              |
| Payment _(Phase 2)_               | `PaymentStatus`            | `status_pembayaran`     | `MENUNGGU_VERIFIKASI`, `VALID`, `DITOLAK`                                                                                                                                                     | M2.5                            |
| Program status                    | `ProgramStatus`            | `status_program`        | `MENUNGGU_PROGRAM` (Order program), `MENUNGGU_PERSETUJUAN`, `PERLU_REVISI`, `PILIH_COACH`, `MENUNGGU_JADWAL`, `BERJALAN`; Phase 4 adds `JEDA`, `SELESAI`, `BERHENTI`, `DIHENTIKAN`, `DIRUJUK` | Alur order program Nov 2026     |
| Program decision                  | `ProgramDecision`          | `keputusan_program`     | `DISETUJUI`, `DITOLAK` (alasan wajib)                                                                                                                                                         | Alur order program Nov 2026     |
| Meal time                         | `MealTime`                 | – (jsonb key)           | `PAGI`, `SIANG`, `MALAM`                                                                                                                                                                      | Paspor Sehat Pola Makan         |
| Notification type                 | `NotificationType`         | `jenis_notifikasi`      | `ORDER_PROGRAM`, `PROGRAM_SIAP_DITINJAU`, `PROGRAM_DITOLAK`, `PROGRAM_DISETUJUI`, `PERLU_JADWAL_PELAKSANAAN`, `PROGRAM_BERJALAN`, `SESI_KOMUNITAS`, `SESI_KOMUNITAS_DIUBAH`, `PEMBAYARAN_PERLU_REFUND` | Alur order program Nov 2026     |
| Daily record _(Phase 3)_          | `EntryStatus`              | `status_catatan`        | `DRAF`, `DIKIRIM`, `DITINJAU`, `PERLU_KOREKSI`, `DIKOREKSI`                                                                                                                                   | M1.6                            |
| Participation _(Phase 5)_         | `ParticipationStatus`      | `status_partisipasi`    | `ADA_PARTISIPASI`, `BELUM_ADA_PARTISIPASI`, `NA`                                                                                                                                              | A2, M4.4                        |
| Attendance _(Phase 5)_            | `AttendanceStatus`         | `status_kehadiran`      | `BELUM_DIVERIFIKASI`, `HADIR`, `PARSIAL`, `IZIN`, `TIDAK_HADIR`                                                                                                                               | M4.2                            |
| Task _(Phase 2)_                  | `TaskStatus`               | `status_tugas`          | `TERBUKA`, `DIKERJAKAN`, `MENUNGGU`, `SELESAI`, `DIBATALKAN`                                                                                                                                  | B1                              |

## Phase 1 tables

| Code (TS)               | DB table              | SRS term                                                                                                 |
| ----------------------- | --------------------- | -------------------------------------------------------------------------------------------------------- |
| `hub`                   | `hub`                 | Hub                                                                                                      |
| `roleAssignment`        | `penugasan_peran`     | Penugasan                                                                                                |
| `invitation`            | `undangan`            | — (staff only)                                                                                           |
| `profiles`              | `profil_member`       | Profil member tunggal                                                                                    |
| `screenings`            | `skrining_awal`       | Skrining awal (moves to screening later)                                                                 |
| `hubRefs`               | `hub_ref`             | Hub (copy in member-service)                                                                             |
| `packages`              | `paket`               | Paket layanan (katalog untuk semua Hub)                                                                  |
| `packagePrices`         | `harga_paket`         | Harga paket per periode                                                                                  |
| `agreements`            | `persetujuan_member`  | Persetujuan & pengakuan member (append-only)                                                             |
| `invoices`              | `tagihan`             | Tagihan paket (snapshot harga + rekening tujuan)                                                         |
| `paymentProofs`         | `bukti_pembayaran`    | Bukti transfer per unggahan                                                                              |
| `midtransTransactions`  | `transaksi_midtrans`  | Checkout Midtrans Snap per percobaan (`order_id` unik)                                                   |
| `registrationDocuments` | `dokumen_pendaftaran` | Foto KTP dan video perkenalan per unggahan (sebelum verifikasi)                                          |
| `memberships`           | `periode_membership`  | Periode membership (dibuka otomatis saat lunas)                                                          |
| `passports`             | `paspor_sehat`        | Paspor Sehat per periode membership                                                                      |
| `baselineEntries`       | `baseline_paspor`     | Baseline 8 domain per Paspor, append-only per versi; divalidasi Health Coach member                      |
| `schedules`             | `jadwal_member`       | Jadwal skrining di Hub/baseline/monitoring/onboarding per member (`membership_id` kosong untuk skrining) |
| `programs`              | `program_member`      | Program 12 minggu per member: order program → persetujuan → coach → jadwal pelaksanaan                   |
| `programVersions`       | `versi_program`       | Versi program dari dokter (3–5 latihan, pola makan, nutrisi khusus) + keputusan member, append-only      |
| `communityEvents`       | `acara_komunitas`     | Sesi komunitas mingguan di Hub (2 jam: edukasi + latihan), dibuat Health Coach/Admin Hub                 |
| `communityParticipants` | `peserta_acara`       | Peserta otomatis dari program berjalan (maks. satu sesi per minggu) + kehadiran                          |
| `communityImages`       | `gambar_acara_komunitas` | Gambar sesi komunitas yang diunggah staf Hub; object key selalu dibuat server                         |
| `notifications`         | `notifikasi`          | Kotak masuk pemberitahuan per pengguna (notification-service)                                                                   |
| `pushDevices`           | `perangkat_push`      | Token Expo push per perangkat (notification-service)                                                                            |
| `auditLog`              | `log_audit`           | Audit (X-R03)                                                                                            |

## Selected Phase 1 columns

| Code (TS)                                     | DB column                                                    | Table                                                                         |
| --------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `memberNumber`                                | `nomor_member`                                               | `profil_member`                                                               |
| `fullName`                                    | `nama_lengkap`                                               | `profil_member`                                                               |
| `birthDate`                                   | `tanggal_lahir`                                              | `profil_member`                                                               |
| `sex`                                         | `jenis_kelamin`                                              | `profil_member`                                                               |
| `phone`                                       | `telepon`                                                    | `profil_member` (from identity)                                               |
| `hubId`                                       | `hub_id`                                                     | `profil_member`, `skrining_awal`                                              |
| `verifiedAt` / `verifiedBy`                   | `diverifikasi_pada` / `diverifikasi_oleh`                    | `profil_member`                                                               |
| `rejectionReason`                             | `alasan_penolakan`                                           | `profil_member`                                                               |
| `reappliedAt`                                 | `diajukan_ulang_pada`                                        | `profil_member` (latest re-application after `DITOLAK`)                       |
| `nik`                                         | `nik`                                                        | `profil_member` (from the KTP, recorded by Admin Hub at verification; unique) |
| `motivationNote`                              | `catatan_motivasi`                                           | `profil_member` (Admin Hub summary of the motivation video)                   |
| `profileId`                                   | `profil_id`                                                  | `skrining_awal`                                                               |
| `dueAt`                                       | `tenggat`                                                    | `skrining_awal`                                                               |
| `complaintsGoals`                             | `keluhan_tujuan`                                             | `skrining_awal`                                                               |
| `medicalHistory`                              | `riwayat_kesehatan`                                          | `skrining_awal`                                                               |
| `medicationsAllergies`                        | `obat_suplemen_alergi`                                       | `skrining_awal`                                                               |
| `activityLimitations`                         | `keterbatasan_aktivitas`                                     | `skrining_awal`                                                               |
| `redFlags`                                    | `tanda_bahaya`                                               | `skrining_awal`                                                               |
| `healthInfoSubmittedAt`                       | `diisi_member_pada`                                          | `skrining_awal`                                                               |
| `anamnesisComplaintsGoals`                    | `anamnesis_keluhan_tujuan`                                   | `skrining_awal`                                                               |
| `anamnesisRelevantHistory`                    | `anamnesis_riwayat_relevan`                                  | `skrining_awal`                                                               |
| `anamnesisMedicationsAllergies`               | `anamnesis_obat_suplemen_alergi`                             | `skrining_awal`                                                               |
| `examination`                                 | `pemeriksaan_hasil`                                          | `skrining_awal`                                                               |
| `clinicalAssessment`                          | `pertimbangan_klinis`                                        | `skrining_awal`                                                               |
| `healthStatus`                                | `status_kesehatan`                                           | `skrining_awal`                                                               |
| `directive`                                   | `arahan`                                                     | `skrining_awal`                                                               |
| `directiveNotes`                              | `catatan_arahan`                                             | `skrining_awal`                                                               |
| `location`                                    | `lokasi`                                                     | `skrining_awal`                                                               |
| `code`                                        | `kode`                                                       | `paket`                                                                       |
| `name`                                        | `nama`                                                       | `paket`                                                                       |
| `description`                                 | `deskripsi`                                                  | `paket`                                                                       |
| `duration`                                    | `durasi`                                                     | `paket`                                                                       |
| `schedule`                                    | `jadwal`                                                     | `paket`                                                                       |
| `benefits`                                    | `manfaat`                                                    | `paket`                                                                       |
| `included`                                    | `termasuk`                                                   | `paket`                                                                       |
| `excluded`                                    | `tidak_termasuk`                                             | `paket`                                                                       |
| `active`                                      | `aktif`                                                      | `paket`                                                                       |
| `sortOrder`                                   | `urutan`                                                     | `paket`                                                                       |
| `packageId`                                   | `paket_id`                                                   | `harga_paket`                                                                 |
| `period`                                      | `periode`                                                    | `harga_paket`                                                                 |
| `price`                                       | `harga (rupiah)`                                             | `harga_paket`                                                                 |
| `discountPercent`                             | `diskon_persen`                                              | `harga_paket`                                                                 |
| `type`                                        | `jenis`                                                      | `persetujuan_member`                                                          |
| `version`                                     | `versi_dokumen`                                              | `persetujuan_member`                                                          |
| `accepted`                                    | `disetujui`                                                  | `persetujuan_member`                                                          |
| `items`                                       | `butir_disetujui`                                            | `persetujuan_member`                                                          |
| `notes`                                       | `catatan`                                                    | `persetujuan_member`                                                          |
| `decidedAt`                                   | `diputuskan_pada`                                            | `persetujuan_member`                                                          |
| `invoiceNumber`                               | `nomor_tagihan`                                              | `tagihan`                                                                     |
| `packageCode / packageName`                   | `kode_paket / nama_paket`                                    | `tagihan`                                                                     |
| `total`                                       | `total (rupiah)`                                             | `tagihan`                                                                     |
| `paymentInstructions`                         | `instruksi_pembayaran`                                       | `tagihan`                                                                     |
| `verificationDueAt`                           | `tenggat_verifikasi`                                         | `tagihan`                                                                     |
| `paidAt / paidVerifiedBy`                     | `lunas_pada / lunas_diverifikasi_oleh`                       | `tagihan`                                                                     |
| `cancelledAt`                                 | `dibatalkan_pada`                                            | `tagihan`                                                                     |
| `paymentMethod`                               | `metode_pembayaran`                                          | `tagihan`                                                                     |
| `orderId / grossAmount`                       | `order_id / nominal`                                         | `transaksi_midtrans`                                                          |
| `snapToken / redirectUrl / expiresAt`         | `snap_token / redirect_url / kedaluwarsa_pada`               | `transaksi_midtrans`                                                          |
| `paymentType / midtransStatus`                | `jenis_pembayaran / status_midtrans`                         | `transaksi_midtrans`                                                          |
| `midtransTransactionId / lastStatusAt`        | `midtrans_transaction_id / status_terakhir_pada`             | `transaksi_midtrans`                                                          |
| `objectKey`                                   | `object_key`                                                 | `bukti_pembayaran`, `dokumen_pendaftaran`                                     |
| `fileName / contentType / sizeBytes`          | `nama_file / tipe_mime / ukuran_byte`                        | `bukti_pembayaran`, `dokumen_pendaftaran`                                     |
| `uploadedAt`                                  | `diunggah_pada`                                              | `bukti_pembayaran`, `dokumen_pendaftaran`                                     |
| `rejectionReason`                             | `alasan_penolakan`                                           | `bukti_pembayaran`                                                            |
| `reviewedBy / reviewedAt`                     | `diperiksa_oleh / diperiksa_pada`                            | `bukti_pembayaran`                                                            |
| `address`                                     | `alamat`                                                     | `profil_member`                                                               |
| `communicationPreference`                     | `preferensi_komunikasi`                                      | `profil_member`                                                               |
| `emergencyContactName / Relationship / Phone` | `kontak_darurat_nama / _hubungan / _telepon`                 | `profil_member`                                                               |
| `startDate / endDate`                         | `mulai / berakhir`                                           | `periode_membership`                                                          |
| `coachUserId / coachName`                     | `coach_user_id / coach_nama`                                 | `periode_membership`                                                          |
| `onboardingCompletedAt / onboardingVersion`   | `onboarding_selesai_pada / versi_onboarding`                 | `periode_membership`                                                          |
| `passportNumber`                              | `nomor_paspor`                                               | `paspor_sehat`                                                                |
| `membershipId`                                | `membership_id`                                              | `paspor_sehat, jadwal_member`                                                 |
| `issuedAt`                                    | `diterbitkan_pada`                                           | `paspor_sehat`                                                                |
| `startsAt / durationMinutes`                  | `mulai / durasi_menit`                                       | `jadwal_member`                                                               |
| `location`                                    | `lokasi`                                                     | `jadwal_member`                                                               |
| `officerUserId / officerName`                 | `petugas_user_id / petugas_nama`                             | `jadwal_member`                                                               |
| `createdBy`                                   | `dibuat_oleh`                                                | `jadwal_member`                                                               |
| `name (staff)`                                | `nama`                                                       | `pengguna (identity)`                                                         |
| `doctorId`                                    | `dokter_id`                                                  | `skrining_awal`                                                               |
| `decidedAt`                                   | `diputuskan_pada`                                            | `skrining_awal`                                                               |
| `timezone`                                    | `zona_waktu`                                                 | `hub`, `hub_ref`                                                              |
| `version / changeReason`                      | `versi / alasan_perubahan`                                   | `baseline_paspor`                                                             |
| `finding / measuredOn / source / reason`      | `temuan / tanggal_ukur / sumber / alasan`                    | `baseline_paspor`                                                             |
| `recordedBy / validatedBy / validatedAt`      | `diisi_oleh / divalidasi_oleh / divalidasi_pada` (+ `_nama`) | `baseline_paspor`                                                             |
| `orderedAt`                                   | `dipesan_pada`                                               | `program_member`                                                              |
| `coachUserId / coachName / coachChosenAt`     | `coach_user_id / coach_nama / coach_dipilih_pada`            | `program_member`                                                              |
| `startDate / endDate`                         | `mulai / berakhir`                                           | `program_member` (12 minggu)                                                  |
| `scheduledBy / scheduledAt`                   | `dijadwalkan_oleh / dijadwalkan_pada`                        | `program_member`                                                              |
| `exercises / mealPattern / nutrition / notes` | `latihan / pola_makan / nutrisi_khusus / catatan`            | `versi_program`                                                               |
| `createdBy / createdByName`                   | `dibuat_oleh / dibuat_oleh_nama`                             | `versi_program`                                                               |
| `decision / rejectionReason / decidedAt`      | `keputusan_member / alasan_penolakan / diputuskan_pada`      | `versi_program`                                                               |
| `seriesId`                                    | `seri_id`                                                    | `acara_komunitas` (sesi mingguan yang dibuat sekaligus)                       |
| `educationTopic / exerciseFocus`              | `topik_edukasi / latihan_bersama`                            | `acara_komunitas`                                                             |
| `imageId`                                     | `gambar_id`                                                  | `acara_komunitas` (opsional, menunjuk `gambar_acara_komunitas`)               |
| `eventId / assignedBy / assignedAt`           | `acara_id / ditugaskan_oleh / ditugaskan_pada`               | `peserta_acara`                                                               |
| `attendance`                                  | `kehadiran`                                                  | `peserta_acara` (dicatat Health Coach di hari sesi)                           |
| `attendanceRecordedBy / attendanceRecordedAt` | `kehadiran_dicatat_oleh / kehadiran_dicatat_pada`            | `peserta_acara`                                                               |
| `type / title / body / target / readAt`       | `jenis / judul / isi / tautan / dibaca_pada`                 | `notifikasi`                                                                  |
| `sourceEventId` | `id_event_sumber` | `notifikasi` (event `notification.requested.v1` yang membuat baris ini; unik per pengguna) |
| `token / platform`                            | `token / platform`                                           | `perangkat_push`                                                              |
