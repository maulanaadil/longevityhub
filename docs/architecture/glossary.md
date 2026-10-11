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

| Concept                   | Code type             | DB column            | Values                                                                                                       | SRS                                  |
| ------------------------- | --------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| Registration status       | `RegistrationStatus`  | `status_registrasi`  | `BELUM_LENGKAP`, `MENUNGGU_REVIEW`, `PERLU_PERBAIKAN`, `TERVERIFIKASI`, `DITOLAK`                            | A2 (adapted for self-service review) |
| Review result             | `ReviewResult`        | `hasil`              | `DISETUJUI`, `PERLU_PERBAIKAN`, `DITOLAK`                                                                    | M2.4                                 |
| Account status            | `AccountStatus`       | `status_akun`        | `DIUNDANG` (staff), `AKTIF`, `TERKUNCI`, `NONAKTIF`                                                          | X-R01                                |
| Role                      | `Role`                | `peran`              | `SUPER_ADMIN_IT`, `HUB_LEAD`, `ADMIN_CRM`, `DOKTER`, `HEALTH_COACH`, `FINANCE`, `MEMBER`                     | A2                                   |
| Consent decision          | `ConsentDecision`     | `keputusan`          | `SETUJU`, `TIDAK_SETUJU`                                                                                     | M2-R03, X-R02                        |
| Consent type              | `ConsentType`         | `jenis`              | `PRIVASI`, `KOMUNIKASI`, `FOTO`, `HAK_KEWAJIBAN`, `PROGRAM`                                                  | X-R02                                |
| Duplicate review          | `DuplicateStatus`     | `status`             | `PERLU_REVIEW`, `BUKAN_DUPLIKAT`, `GUNAKAN_PROFIL_LAMA`                                                      | M2-R01                               |
| Requirement gap           | `GapStatus`           | `status`             | `TERBUKA`, `SELESAI`, `DIBATALKAN`                                                                           | M2-R02                               |
| Correction request        | `CorrectionStatus`    | `status`             | `DIAJUKAN`, `DISETUJUI`, `DITOLAK`                                                                           | A2, M1-R09                           |
| Membership _(Phase 2)_    | `MembershipStatus`    | `status_membership`  | `AKTIF`, `TIDAK_AKTIF` (+ reason: `BELUM_MULAI`, `KEDALUWARSA`, `JEDA`, `SUSPEND`, `BERHENTI`, `DIHENTIKAN`) | A2, M2.3                             |
| Clinical _(Phase 2)_      | `ClinicalStatus`      | `status_klinis`      | `HIJAU`, `KUNING`, `MERAH` (+ `BELUM_DISKRINING`)                                                            | A2                                   |
| Invoice _(Phase 2)_       | `InvoiceStatus`       | `status_invoice`     | `DRAF`, `TERBIT`, `SEBAGIAN`, `LUNAS`, `BATAL` (+ overdue flag)                                              | M2.5                                 |
| Payment _(Phase 2)_       | `PaymentStatus`       | `status_pembayaran`  | `MENUNGGU_VERIFIKASI`, `VALID`, `DITOLAK`                                                                    | M2.5                                 |
| Program _(Phase 4)_       | `ProgramStatus`       | `status_program`     | `PERSIAPAN`, `BERJALAN`, `JEDA`, `SELESAI`, `BERHENTI`, `DIHENTIKAN`, `DIRUJUK`                              | A2                                   |
| Daily record _(Phase 3)_  | `EntryStatus`         | `status_catatan`     | `DRAF`, `DIKIRIM`, `DITINJAU`, `PERLU_KOREKSI`, `DIKOREKSI`                                                  | M1.6                                 |
| Participation _(Phase 5)_ | `ParticipationStatus` | `status_partisipasi` | `ADA_PARTISIPASI`, `BELUM_ADA_PARTISIPASI`, `NA`                                                             | A2, M4.4                             |
| Attendance _(Phase 5)_    | `AttendanceStatus`    | `status_kehadiran`   | `BELUM_DIVERIFIKASI`, `HADIR`, `PARSIAL`, `IZIN`, `TIDAK_HADIR`                                              | M4.2                                 |
| Task _(Phase 2)_          | `TaskStatus`          | `status_tugas`       | `TERBUKA`, `DIKERJAKAN`, `MENUNGGU`, `SELESAI`, `DIBATALKAN`                                                 | B1                                   |

## Phase 1 tables

| Code (TS)                 | DB table                | SRS term                              |
| ------------------------- | ----------------------- | ------------------------------------- |
| `hub`                     | `hub`                   | Hub                                   |
| `roleAssignment`          | `penugasan_peran`       | Penugasan                             |
| `invitation`              | `undangan`              | — (staff only)                        |
| `memberProfile`           | `profil_member`         | Profil member tunggal                 |
| `registrationReview`      | `review_registrasi`     | Review kelayakan / verifikasi         |
| `hubRef`                  | `hub_ref`               | Hub (projection)                      |
| `contactLog`              | `log_kontak`            | Log komunikasi (X-R04)                |
| `emergencyContact`        | `kontak_darurat`        | Kontak darurat                        |
| `communityOrigin`         | `asal_komunitas`        | Asal dan komunitas                    |
| `communicationPreference` | `preferensi_komunikasi` | Preferensi                            |
| `consentText`             | `teks_persetujuan`      | Consent versi                         |
| `consent`                 | `persetujuan`           | Consent / teach-back                  |
| `memberDocument`          | `dokumen_member`        | Dokumen dan bukti                     |
| `registrationRuleSet`     | `aturan_registrasi`     | Konfigurasi berversi (X-R05)          |
| `registrationGap`         | `kekurangan_registrasi` | Daftar kekurangan dengan PIC (M2-R02) |
| `duplicateCandidate`      | `kandidat_duplikat`     | Calon duplikat                        |
| `correctionRequest`       | `permintaan_koreksi`    | Permintaan koreksi                    |
| `memberNumberSequence`    | `urutan_nomor_member`   | —                                     |
| `auditLog`                | `log_audit`             | Audit (X-R03)                         |

## Selected Phase 1 columns

| Code (TS)                                                   | DB column                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------------ |
| `memberNumber`                                              | `nomor_member`                                                     |
| `fullName` / `nickname`                                     | `nama_lengkap` / `nama_panggilan`                                  |
| `normalizedName`                                            | `nama_normal`                                                      |
| `birthDate`                                                 | `tanggal_lahir`                                                    |
| `sex`                                                       | `jenis_kelamin`                                                    |
| `phone` / `phoneVerifiedAt`                                 | `telepon` / `telepon_terverifikasi_pada`                           |
| `address` / `city` / `province`                             | `alamat` / `kota` / `provinsi`                                     |
| `identityType` / `identityNumberEnc` / `identityNumberHmac` | `jenis_identitas` / `nomor_identitas_enc` / `nomor_identitas_hmac` |
| `registrationHubId`                                         | `hub_registrasi_id`                                                |
| `verifiedAt` / `verifiedBy`                                 | `terverifikasi_pada` / `diverifikasi_oleh`                         |
| `interestedPackage` / `referralName`                        | `paket_diminati` / `nama_referrer`                                 |
| `referralSource`                                            | `sumber_referral`                                                  |
| `submittedAt`                                               | `diajukan_pada`                                                    |
| `relationship`                                              | `hubungan`                                                         |
| `timezone`                                                  | `zona_waktu`                                                       |
