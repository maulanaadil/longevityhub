import { Title } from "@/components/header";
import { ScreenScroll } from "@/components/screen";
import { EmptyState } from "@/components/states";

export function NoTasks() {
  return (
    <ScreenScroll testID="no-tasks">
      <Title>Tugas</Title>
      <EmptyState
        title="Belum ada tugas di aplikasi untuk peran Anda"
        message="Verifikasi, pembayaran, dan jadwal member untuk Admin Hub (Admin CRM dan Hub Lead), skrining awal untuk Dokter, serta jadwal baseline dan monitoring untuk Health Coach."
      />
    </ScreenScroll>
  );
}
