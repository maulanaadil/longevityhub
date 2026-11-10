import type { ReactElement, ReactNode, Ref } from "react";
import { Platform, RefreshControl, ScrollView, type RefreshControlProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { brand, colors } from "@/theme/colors";

/** iOS adjusts scroll insets for the status bar and native tab bar itself; Android needs explicit padding. */
export const useScreenPadding = (hasTopBar = false) => {
  const insets = useSafeAreaInsets();
  const top = hasTopBar ? 8 : Platform.OS === "ios" ? 16 : insets.top + 16;
  return { paddingHorizontal: 24, paddingTop: top, paddingBottom: 48, gap: 20 };
};

export function Refresh({ refreshing, onRefresh }: { refreshing: boolean; onRefresh: () => void }) {
  return <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={brand.primary} colors={[brand.primary]} />;
}

type Props = {
  children: ReactNode;
  testID?: string;
  hasTopBar?: boolean;
  contentGap?: number;
  refreshControl?: ReactElement<RefreshControlProps>;
  ref?: Ref<ScrollView>;
};

export function ScreenScroll({ children, testID, hasTopBar, contentGap, refreshControl, ref }: Props) {
  const padding = useScreenPadding(hasTopBar);
  return (
    <ScrollView
      ref={ref}
      testID={testID}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[padding, contentGap === undefined ? undefined : { gap: contentGap }]}
      refreshControl={refreshControl}>
      {children}
    </ScrollView>
  );
}
