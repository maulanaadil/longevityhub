import type { ComponentProps, ReactElement, ReactNode, Ref } from "react";
import { Platform, RefreshControl, type RefreshControlProps } from "react-native";
import { KeyboardAwareScrollView, type KeyboardAwareScrollViewRef } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { KEYBOARD_BAR_HEIGHT, KeyboardBar } from "@/components/keyboard-bar";
import { brand, colors } from "@/theme/colors";

/** iOS adjusts scroll insets for the status bar and native tab bar itself; Android needs explicit padding. */
export const useScreenPadding = (hasTopBar = false) => {
  const insets = useSafeAreaInsets();
  const top = hasTopBar ? 8 : Platform.OS === "ios" ? 16 : insets.top + 16;
  return { paddingHorizontal: 24, paddingTop: top, paddingBottom: 48, gap: 20 };
};

/** Android's ScrollView clones this with the native scroll view as its child and its outer style, so pass every prop through. */
export function Refresh(props: RefreshControlProps) {
  return <RefreshControl tintColor={brand.primary} colors={[brand.primary]} {...props} />;
}

type KeyboardScrollProps = ComponentProps<typeof KeyboardAwareScrollView> & {
  doneBar?: boolean;
};

export function KeyboardScroll({ doneBar, ...props }: KeyboardScrollProps) {
  return (
    <>
      <KeyboardAwareScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        bottomOffset={doneBar ? 24 + KEYBOARD_BAR_HEIGHT : 24}
        {...props}
      />
      {doneBar && <KeyboardBar />}
    </>
  );
}

type Props = {
  children: ReactNode;
  testID?: string;
  hasTopBar?: boolean;
  contentGap?: number;
  refreshControl?: ReactElement<RefreshControlProps>;
  ref?: Ref<KeyboardAwareScrollViewRef>;
  doneBar?: boolean;
};

export function ScreenScroll({ children, testID, hasTopBar, contentGap, refreshControl, ref, doneBar }: Props) {
  const padding = useScreenPadding(hasTopBar);
  return (
    <KeyboardScroll
      ref={ref}
      testID={testID}
      doneBar={doneBar}
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[padding, contentGap === undefined ? undefined : { gap: contentGap }]}
      refreshControl={refreshControl}>
      {children}
    </KeyboardScroll>
  );
}
