import { Title } from "@/components/header";
import { ScreenScroll } from "@/components/screen";
import { EmptyState } from "@/components/states";

export function NoTasks() {
  return (
    <ScreenScroll testID="no-tasks">
      <Title>Tugas</Title>
      <EmptyState
        title="Belum ada tugas Fase 1 untuk peran Anda"
        message="Verifikasi pendaftaran tersedia untuk Admin CRM dan Hub Lead, sedangkan skrining awal untuk Dokter dan Hub Lead."
      />
    </ScreenScroll>
  );
}
