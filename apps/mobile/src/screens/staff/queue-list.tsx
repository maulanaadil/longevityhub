import { SymbolView } from "expo-symbols";
import type { ReactElement } from "react";
import { FlatList, Text, View } from "react-native";

import { CHEVRON } from "@/components/list";
import { PressableScale } from "@/components/pressable-scale";
import { Refresh, useScreenPadding } from "@/components/screen";
import { EmptyState, InlineError, LoadingState } from "@/components/states";
import { brand, colors } from "@/theme/colors";

type QueueProps<T> = {
  testID: string;
  header: ReactElement;
  items: T[] | undefined;
  error: unknown;
  isLoading: boolean;
  isRefetching: boolean;
  refetch: () => void;
  hasNextPage: boolean;
  fetchNextPage: () => void;
  keyOf: (item: T) => string;
  renderItem: (item: T) => ReactElement;
  empty: { title: string; message: string };
};

export function QueueList<T>(props: QueueProps<T>) {
  const padding = useScreenPadding();
  return (
    <FlatList
      testID={props.testID}
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ ...padding, gap: 12 }}
      data={props.items ?? []}
      keyExtractor={props.keyOf}
      refreshControl={<Refresh refreshing={props.isRefetching} onRefresh={props.refetch} />}
      onEndReachedThreshold={0.4}
      onEndReached={() => {
        if (props.hasNextPage) props.fetchNextPage();
      }}
      ListHeaderComponent={<View style={{ gap: 20, marginBottom: 8 }}>{props.header}</View>}
      ListEmptyComponent={
        props.isLoading ? (
          <LoadingState />
        ) : props.error ? (
          <InlineError error={props.error} />
        ) : (
          <EmptyState title={props.empty.title} message={props.empty.message} testID={`${props.testID}-empty`} />
        )
      }
      renderItem={({ item }) => props.renderItem(item)}
    />
  );
}

export function QueueRow({
  testID,
  title,
  subtitle,
  meta,
  pills,
  onPress,
}: {
  testID: string;
  title: string;
  subtitle?: string | null;
  meta?: string | null;
  pills?: ReactElement;
  onPress: () => void;
}) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={{
        backgroundColor: colors.card,
        borderRadius: 20,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: colors.separator,
        padding: 20,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      }}>
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={{ color: colors.label, fontSize: 17, fontWeight: "600" }} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>{subtitle}</Text> : null}
        {meta ? <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>{meta}</Text> : null}
        {pills ? <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 4 }}>{pills}</View> : null}
      </View>
      <SymbolView
        name={CHEVRON}
        tintColor={colors.tertiaryLabel}
        size={14}
        weight="semibold"
      />
    </PressableScale>
  );
}

export const overdueColor = (overdue: boolean) => (overdue ? brand.warning : colors.secondaryLabel);
