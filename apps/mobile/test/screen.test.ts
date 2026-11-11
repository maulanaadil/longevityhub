import { brand } from "@repo/ui/tokens";
import { cloneElement, createElement } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({ Platform: { OS: "android" }, RefreshControl: "RefreshControl" }));
vi.mock("react-native-keyboard-controller", () => ({ KeyboardAwareScrollView: "KeyboardAwareScrollView" }));
vi.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock("@/components/keyboard-bar", () => ({ KEYBOARD_BAR_HEIGHT: 42, KeyboardBar: () => null }));

const { Refresh } = await import("@/components/screen");

describe("Refresh", () => {
  it("keeps the scroll view and its style when Android's ScrollView wraps itself in the refresh control", () => {
    const onRefresh = () => {};
    const scrollView = createElement("NativeScrollView");
    const style = { flex: 1 };
    const wrapped = cloneElement(createElement(Refresh, { refreshing: false, onRefresh }), { style }, scrollView);

    const rendered = Refresh(wrapped.props);

    expect(rendered.props).toMatchObject({
      children: scrollView,
      style,
      refreshing: false,
      onRefresh,
      tintColor: brand.primary,
      colors: [brand.primary],
    });
  });
});
