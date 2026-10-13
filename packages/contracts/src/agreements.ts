import { z } from "zod";
import { AgreementType } from "./enums";

export type AgreementDocument = {
  type: AgreementType;
  version: string;
  title: string;
  required: boolean;
  intro?: string;
  sections?: { title: string; points: string[] }[];
  items: { code: string; text: string }[];
};

/** Texts follow SOP-MLCH-ADM-002 Lampiran 1 and SOP-MLCH-ADM-001 §5. DRAF until Management approves them. */
export const AGREEMENT_DOCUMENTS: Record<AgreementType, AgreementDocument> = {
  HAK_KEWAJIBAN: {
    type: "HAK_KEWAJIBAN",
    version: "SOP-MLCH-ADM-002/R00-DRAF",
    title: "Hak dan kewajiban member",
    required: true,
    intro:
      "Bacalah hak dan kewajiban Anda. Tanyakan kepada petugas Hub bila ada yang belum jelas sebelum menyetujui.",
    sections: [
      {
        title: "Hak Anda",
        points: [
          "Mendapat penjelasan yang benar tentang manfaat, batas, risiko, durasi, jadwal, dan biaya.",
          "Memilih, menunda, atau menolak layanan tanpa tekanan.",
          "Mendapat skrining awal, pembatasan yang relevan, dan arahan rujukan bila perlu.",
          "Data identitas dan kesehatan dijaga kerahasiaannya.",
          "Menerima hasil assessment dan rencana sesuai paket.",
          "Diperlakukan hormat dan setara, meminta koreksi data, serta mengajukan keluhan tanpa pembalasan.",
          "Diberi tahu bila ada perubahan layanan dan dapat mengakhiri membership sesuai perjanjian.",
        ],
      },
      {
        title: "Kewajiban Anda",
        points: [
          "Memberikan data identitas, riwayat, kondisi, obat/suplemen, dan alergi dengan jujur dan terkini.",
          "Mengutamakan keselamatan: ikuti pembatasan dan rujukan; Hub bukan layanan gawat darurat.",
          "Mengikuti jadwal assessment, coaching, dan monitoring, atau memberi kabar bila berhalangan.",
          "Segera melaporkan gejala, cedera, perubahan obat, kehamilan, atau rawat inap.",
          "Menghormati anggota lain dan menjaga privasi komunitas.",
          "Tidak meminjamkan akun, benefit, atau Member ID kepada orang lain.",
          "Membayar sesuai jadwal dan mengikuti prosedur reservasi/pembatalan.",
          "Menggunakan produk sesuai petunjuk dan tidak mengganti terapi medis tanpa arahan tenaga kesehatan.",
        ],
      },
    ],
    items: [
      {
        code: "HK1",
        text: "Saya memahami bahwa Longevity Hub bukan rumah sakit dan bukan layanan kegawatdaruratan.",
      },
      {
        code: "HK2",
        text: "Saya telah menerima penjelasan manfaat, batas, risiko, jadwal, biaya, serta layanan yang termasuk/tidak termasuk.",
      },
      {
        code: "HK3",
        text: "Saya memahami hak atas privasi, akses hasil sesuai paket, pelayanan setara, pertanyaan, koreksi data, dan pengaduan.",
      },
      {
        code: "HK4",
        text: "Saya memahami kewajiban memberikan data yang jujur dan melaporkan perubahan kondisi/obat/suplemen.",
      },
      {
        code: "HK5",
        text: "Saya memahami kewajiban mengikuti arahan keselamatan dan rujukan.",
      },
      {
        code: "HK6",
        text: "Saya memahami tata tertib komunitas dan kewajiban menjaga privasi anggota lain.",
      },
      {
        code: "HK7",
        text: "Saya memahami kewajiban pembayaran, reservasi, pembatalan, dan penggunaan akun/Member ID.",
      },
      {
        code: "HK8",
        text: "Saya telah melakukan teach-back dan memperoleh jawaban atas pertanyaan saya.",
      },
      {
        code: "HK9",
        text: "Saya menerima salinan ketentuan dan mengetahui kanal bantuan/pengaduan.",
      },
    ],
  },
  PRIVASI_DATA: {
    type: "PRIVASI_DATA",
    version: "PRIVASI/R00-DRAF",
    title: "Privasi dan pemrosesan data",
    required: true,
    items: [
      {
        code: "PD1",
        text: "Saya menyetujui data identitas, kontak, kesehatan, dan hasil assessment saya diproses hanya untuk tujuan layanan Hub dan diakses sesuai kewenangan petugas.",
      },
    ],
  },
  KEIKUTSERTAAN_PROGRAM: {
    type: "KEIKUTSERTAAN_PROGRAM",
    version: "PROGRAM/R00-DRAF",
    title: "Keikutsertaan program",
    required: true,
    items: [
      {
        code: "KP1",
        text: "Saya mengikuti program secara sukarela dan memahami bahwa program tidak menjanjikan penyembuhan atau perpanjangan usia tertentu.",
      },
    ],
  },
  KANAL_KOMUNITAS: {
    type: "KANAL_KOMUNITAS",
    version: "KOMUNITAS/R00-DRAF",
    title: "Kanal digital dan komunitas",
    required: false,
    items: [
      {
        code: "KK1",
        text: "Saya bersedia dimasukkan ke kanal digital dan grup komunitas Hub, dan akan menjaga privasi anggota lain.",
      },
    ],
  },
};

export const AgreementDecision = z.object({
  type: AgreementType,
  version: z.string().min(1),
  accepted: z.boolean(),
  items: z.array(z.string().min(1)).max(20),
});

export const SubmitAgreementsRequest = z
  .object({
    decisions: z.array(AgreementDecision).length(AgreementType.options.length),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine(
    (r) => new Set(r.decisions.map((d) => d.type)).size === r.decisions.length,
    {
      path: ["decisions"],
      message: "Setiap dokumen hanya boleh diputuskan sekali",
    },
  );
export type SubmitAgreementsRequest = z.infer<typeof SubmitAgreementsRequest>;

export const AgreementRecordView = z.object({
  type: AgreementType,
  version: z.string(),
  accepted: z.boolean(),
  items: z.array(z.string()),
  notes: z.string().nullable(),
  decidedAt: z.string(),
});
export type AgreementRecordView = z.infer<typeof AgreementRecordView>;

/** Complete when every required document is accepted on its current version. */
export const agreementsComplete = (records: AgreementRecordView[]) =>
  AgreementType.options.every((type) => {
    const doc = AGREEMENT_DOCUMENTS[type];
    if (!doc.required) return true;
    const r = records.find((x) => x.type === type);
    return !!r && r.accepted && r.version === doc.version;
  });
