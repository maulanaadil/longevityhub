import { NativeTabs } from "expo-router/unstable-native-tabs";

import { brand } from "@/theme/colors";

export default function StaffTabs() {
  return (
    <NativeTabs tintColor={brand.primary}>
      <NativeTabs.Trigger name="(queue)">
        <NativeTabs.Trigger.Icon sf={{ default: "tray.full", selected: "tray.full.fill" }} md="inbox" />
        <NativeTabs.Trigger.Label>Tinjauan</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="account">
        <NativeTabs.Trigger.Icon sf={{ default: "person.crop.circle", selected: "person.crop.circle.fill" }} md="account_circle" />
        <NativeTabs.Trigger.Label>Akun</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
