-- DRAF v1 configuration (P1-D04, P1-D05). Placeholder texts until Management approves the final wording.
INSERT INTO "teks_persetujuan" ("id", "jenis", "versi_teks", "judul", "isi", "wajib", "berlaku_mulai", "draf") VALUES
  (gen_random_uuid(), 'PRIVASI', 1, 'Persetujuan Pemrosesan Data Pribadi (DRAF)',
   'DRAF — Saya menyetujui Indonesia Longevity Community Hub memproses data pribadi saya untuk keperluan pendaftaran, layanan membership, dan program sesuai kebijakan privasi yang berlaku (UU PDP).', true, '2026-01-01T00:00:00+07:00', true),
  (gen_random_uuid(), 'HAK_KEWAJIBAN', 1, 'Hak dan Kewajiban Member (DRAF)',
   'DRAF — Saya telah membaca dan memahami hak dan kewajiban sebagai member, termasuk ketentuan iuran, kehadiran, dan tata cara pengajuan keluhan.', true, '2026-01-01T00:00:00+07:00', true),
  (gen_random_uuid(), 'KOMUNIKASI', 1, 'Persetujuan Komunikasi (DRAF)',
   'DRAF — Saya bersedia dihubungi melalui telepon/WhatsApp/email untuk informasi layanan dan pengingat kegiatan.', false, '2026-01-01T00:00:00+07:00', true),
  (gen_random_uuid(), 'FOTO', 1, 'Persetujuan Foto dan Dokumentasi (DRAF)',
   'DRAF — Saya mengizinkan foto/video kegiatan yang memuat diri saya digunakan untuk dokumentasi dan publikasi Hub.', false, '2026-01-01T00:00:00+07:00', true);
--> statement-breakpoint
INSERT INTO "aturan_registrasi" ("id", "versi_aturan", "syarat", "berlaku_mulai", "draf") VALUES
  (gen_random_uuid(), 1, '[
    {"code": "PROFIL_WAJIB", "side": "MEMBER", "description": "Lengkapi hub, data diri, nomor telepon, dan alamat"},
    {"code": "IDENTITAS", "side": "MEMBER", "description": "Isi jenis dan nomor identitas"},
    {"code": "DOKUMEN_IDENTITAS", "side": "MEMBER", "description": "Unggah dokumen identitas"},
    {"code": "KONTAK_DARURAT", "side": "MEMBER", "description": "Tambahkan minimal satu kontak darurat"},
    {"code": "PERSETUJUAN_WAJIB", "side": "MEMBER", "description": "Setujui semua persetujuan wajib versi terbaru"},
    {"code": "HAK_KEWAJIBAN_DIBACA", "side": "MEMBER", "description": "Baca dan setujui hak dan kewajiban member"},
    {"code": "KONTAK_TERVERIFIKASI", "side": "ADMIN", "description": "Konfirmasi nomor telepon melalui telepon/WhatsApp"},
    {"code": "IDENTITAS_DIPERIKSA", "side": "ADMIN", "description": "Periksa data dan dokumen identitas"},
    {"code": "TEACH_BACK", "side": "ADMIN", "description": "Pastikan member memahami hak dan kewajiban (teach-back)"},
    {"code": "TIDAK_ADA_DUPLIKAT_TERBUKA", "side": "ADMIN", "description": "Selesaikan semua calon duplikat"}
  ]'::jsonb, '2026-01-01T00:00:00+07:00', true);
