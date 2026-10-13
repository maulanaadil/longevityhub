import { Title } from "@/components/header";
import { ScreenScroll } from "@/components/screen";
import { EmptyState } from "@/components/states";

export function NoTasks() {
  return (
    <ScreenScroll testID="no-tasks">
      <Title>Tugas</Title>
      <EmptyState
        title="Belum ada tugas di aplikasi untuk peran Anda"
        message="Verifikasi member dilakukan di dashboard admin. Skrining awal tersedia di aplikasi untuk Dokter dan Hub Lead."
      />
    </ScreenScroll>
  );
}
