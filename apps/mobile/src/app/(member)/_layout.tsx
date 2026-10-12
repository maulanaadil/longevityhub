import { NativeTabs } from "expo-router/unstable-native-tabs";

import { brand } from "@/theme/colors";

export default function MemberTabs() {
  return (
    <NativeTabs tintColor={brand.primary}>
      <NativeTabs.Trigger name="(home)">
        <NativeTabs.Trigger.Icon sf={{ default: "person.text.rectangle", selected: "person.text.rectangle.fill" }} md="badge" />
        <NativeTabs.Trigger.Label>Pendaftaran</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="account">
        <NativeTabs.Trigger.Icon sf={{ default: "person.crop.circle", selected: "person.crop.circle.fill" }} md="account_circle" />
        <NativeTabs.Trigger.Label>Akun</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
