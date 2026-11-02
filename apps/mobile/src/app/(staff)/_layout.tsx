import { NativeTabs } from "expo-router/unstable-native-tabs";

import { useRole } from "@/lib/session";
import { brand } from "@/theme/colors";

export default function StaffTabs() {
  const { isHubAdmin, isDoctor, isCoach } = useRole();
  return (
    <NativeTabs tintColor={brand.primary}>
      <NativeTabs.Trigger name="(verify)" hidden={!isHubAdmin} testID="tab-verify">
        <NativeTabs.Trigger.Icon sf={{ default: "checkmark.seal", selected: "checkmark.seal.fill" }} md="verified" />
        <NativeTabs.Trigger.Label>Verifikasi</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(payments)" hidden={!isHubAdmin} testID="tab-payments">
        <NativeTabs.Trigger.Icon sf={{ default: "creditcard", selected: "creditcard.fill" }} md="payments" />
        <NativeTabs.Trigger.Label>Pembayaran</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(schedules)" hidden={!isHubAdmin && !isCoach} testID="tab-schedules">
        <NativeTabs.Trigger.Icon sf={{ default: "calendar", selected: "calendar" }} md="event" />
        <NativeTabs.Trigger.Label>Jadwal</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(screening)" hidden={!isDoctor} testID="tab-screening">
        <NativeTabs.Trigger.Icon sf={{ default: "stethoscope", selected: "stethoscope" }} md="medical_services" />
        <NativeTabs.Trigger.Label>Skrining</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(program)" hidden={!isDoctor && !isHubAdmin} testID="tab-program">
        <NativeTabs.Trigger.Icon sf={{ default: "list.clipboard", selected: "list.clipboard.fill" }} md="assignment" />
        <NativeTabs.Trigger.Label>Program</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="tasks" hidden={isHubAdmin || isDoctor || isCoach} testID="tab-tasks">
        <NativeTabs.Trigger.Icon sf={{ default: "tray", selected: "tray.fill" }} md="inbox" />
        <NativeTabs.Trigger.Label>Tugas</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="account" testID="tab-account">
        <NativeTabs.Trigger.Icon sf={{ default: "person.crop.circle", selected: "person.crop.circle.fill" }} md="account_circle" />
        <NativeTabs.Trigger.Label>Profil</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
