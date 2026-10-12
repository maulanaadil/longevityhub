import { EditableSection } from "@repo/contracts";
import { Stack, useLocalSearchParams } from "expo-router";

import { SECTION_TITLES, SectionForm } from "@/screens/member/section-form";

export default function SectionRoute() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const parsed = EditableSection.safeParse(section);
  if (!parsed.success) return null;
  return (
    <>
      <Stack.Screen options={{ title: SECTION_TITLES[parsed.data] }} />
      <SectionForm section={parsed.data} />
    </>
  );
}
