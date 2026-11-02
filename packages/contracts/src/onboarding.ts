import { z } from "zod";

export type OnboardingSection = {
  code: string;
  title: string;
  intro: string;
  points: string[];
  /** Safety message shown emphasised (red flags). */
  warning?: string;
};

/** SOP Registrasi langkah 12 (Onboarding). Texts follow the SOPs and the Paspor Sehat; DRAF until Management approves them. */
export const ONBOARDING_GUIDE = {
  version: "ONBOARDING/R00-DRAF",
  sections: [
    {
      code: "COACH",
      title: "Kenali Health Coach Anda",
      intro:
        "Health Coach mendampingi Anda menyusun target, memantau kemajuan, dan menyesuaikan rencana setiap minggu.",
      points: [
        "Bersama coach Anda menyusun tiga target prioritas yang realistis dan aman.",
        "Coach meninjau Paspor Sehat Anda pada evaluasi mingguan.",
        "Pertanyaan medis diteruskan coach kepada dokter Hub.",
      ],
    },
    {
      code: "BANTUAN",
      title: "Jalur bantuan",
      intro:
        "Hubungi Admin Hub bila ada pertanyaan jadwal, pembayaran, atau akun.",
      points: [
        "Gunakan WhatsApp resmi Hub atau datang langsung ke Hub pada jam layanan.",
      ],
      warning:
        "Hub bukan layanan gawat darurat. Bila ada nyeri dada, sesak berat, pingsan, atau kelemahan mendadak, hentikan aktivitas dan segera ke fasilitas kesehatan terdekat.",
    },
    {
      code: "TATA_TERTIB",
      title: "Tata tertib komunitas",
      intro: "Komunitas yang aman membuat semua anggota nyaman berproses.",
      points: [
        "Hormati anggota lain; tidak ada perundungan, pelecehan, diskriminasi, atau promosi tanpa izin.",
        "Jangan merekam atau menyebarkan cerita, foto, data, atau hasil anggota lain tanpa izin.",
        "Jangan meminjamkan akun, benefit, atau Member ID kepada orang lain.",
      ],
    },
    {
      code: "TRACKING",
      title: "Cara mencatat di Paspor Sehat",
      intro:
        "Catat setiap hari dengan jujur; catatan yang apa adanya membantu program lebih tepat.",
      points: [
        "Isi makan & minum, aktivitas fisik, jam tidur, serta kualitas tidur dan energi dengan skala 1–5.",
        "Bagian yang tidak berlaku atau tidak Anda isi boleh dibiarkan kosong.",
        "Bawa paspor saat bertemu Health Coach untuk evaluasi mingguan.",
      ],
    },
    {
      code: "JADWAL",
      title: "Jadwal kegiatan Anda",
      intro:
        "Baseline, monitoring minggu 6 dan 12, serta kegiatan komunitas tampil di menu Beranda.",
      points: [
        "Datang tepat waktu atau kabari Hub bila berhalangan.",
        "Laporkan segera bila ada keluhan, cedera, perubahan obat, kehamilan, atau rawat inap.",
      ],
    },
    {
      code: "PENGADUAN",
      title: "Kanal pengaduan",
      intro:
        "Anda boleh bertanya dan mengadu tanpa khawatir layanan dikurangi.",
      points: [
        "Sampaikan keluhan kepada Admin Hub; keluhan dicatat dan ditanggapi paling lambat 2 hari kerja.",
        "Keluhan tentang privasi data diteruskan kepada penanggung jawab perlindungan data.",
      ],
    },
  ] satisfies OnboardingSection[],
} as const;

export const CompleteOnboardingRequest = z.object({
  version: z.string().min(1),
});
export type CompleteOnboardingRequest = z.infer<
  typeof CompleteOnboardingRequest
>;
