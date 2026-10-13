import type { PackageInput } from "@repo/contracts";

/**
 * DRAF catalogue from SOP-MLCH-ADM-001 (membership bulanan, Program 12 Minggu, assessment/reassessment).
 * Prices are placeholders: the SOP leaves them "[ditetapkan Manajemen]".
 */
export const DRAFT_PACKAGES: PackageInput[] = [
  {
    code: "MEMBERSHIP",
    name: "Membership Longevity Hub (DRAF)",
    description:
      "Akses ekosistem Hub untuk menjaga healthspan: assessment, rencana personal, coaching, komunitas, dan pemantauan berkala.",
    duration: "Berlangganan per bulan atau per tahun",
    schedule:
      "Coaching kelompok 2 kali sebulan; kegiatan komunitas mingguan sesuai kalender Hub",
    benefits: [
      "Longevity Assessment awal",
      "Personalized health plan",
      "Coaching kelompok dan edukasi",
      "Akses kegiatan komunitas",
      "Pemantauan digital melalui aplikasi",
    ],
    included: [
      "Konsultasi awal dengan Health Coach",
      "Grup komunitas Hub",
      "Laporan perkembangan berkala",
    ],
    excluded: [
      "Diagnosis dan pengobatan medis",
      "Pemeriksaan laboratorium",
      "Produk nutrisi dan suplemen",
      "Layanan kegawatdaruratan",
    ],
    sortOrder: 1,
    prices: [
      { period: "BULANAN", price: 750_000 },
      { period: "TAHUNAN", price: 9_000_000, discountPercent: 15 },
    ],
  },
  {
    code: "PROG-12M",
    name: "Program Sehat Metabolisme 12 Minggu (DRAF)",
    description:
      "Program terstruktur 12 minggu dengan baseline delapan domain, tiga target prioritas, dan pendampingan Health Coach.",
    duration: "12 minggu",
    schedule:
      "Baseline di awal; coaching tiap minggu; review minggu 4 dan 8; reassessment minggu 12",
    benefits: [
      "Asesmen kesehatan metabolik delapan domain",
      "Paspor Sehat Member",
      "Tiga target prioritas bersama Health Coach",
      "Coaching mingguan dan evaluasi berkala",
      "Reassessment di minggu ke-12",
    ],
    included: [
      "Health Coach pendamping",
      "Paspor Sehat cetak",
      "Evaluasi minggu 4, 8, dan 12",
    ],
    excluded: [
      "Diagnosis dan pengobatan medis",
      "Pemeriksaan laboratorium lanjutan",
      "Produk nutrisi dan suplemen",
      "Layanan kegawatdaruratan",
    ],
    sortOrder: 2,
    prices: [{ period: "BULANAN", price: 1_500_000 }],
  },
  {
    code: "ASSESSMENT",
    name: "Longevity Assessment & Reassessment (DRAF)",
    description:
      "Pemeriksaan kondisi awal dan pemeriksaan ulang untuk memantau perubahan dari waktu ke waktu.",
    duration: "2 kali setahun",
    schedule: "Assessment awal, lalu reassessment 6 bulan kemudian",
    benefits: [
      "Ringkasan kondisi delapan domain",
      "Perbandingan hasil dengan baseline",
      "Rekomendasi tindak lanjut",
    ],
    included: ["Pengukuran fisik dasar", "Sesi penjelasan hasil"],
    excluded: ["Diagnosis dan pengobatan medis", "Pemeriksaan laboratorium"],
    sortOrder: 3,
    prices: [{ period: "TAHUNAN", price: 2_500_000 }],
  },
];
