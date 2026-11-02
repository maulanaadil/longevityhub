import type { CommunityCandidate } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { Button } from "@/components/button";
import { SectionLabel } from "@/components/card";
import { PressableScale } from "@/components/pressable-scale";
import { EmptyState, ErrorState, InlineError, LoadingState } from "@/components/states";
import { assignParticipants, useCommunityCache, useCommunityCandidates, useCommunityEvent } from "@/hooks/use-community";
import { ApiError } from "@/lib/api";
import { formatScheduleLong } from "@/lib/format";
import { brand, colors, type } from "@/theme/colors";

export function CommunityAssignSheet({ eventId }: { eventId: string }) {
  const event = useCommunityEvent(eventId).data;
  const candidates = useCommunityCandidates(eventId);
  const cache = useCommunityCache();
  const [picked, setPicked] = useState<string[]>([]);
  const [wholeSeries, setWholeSeries] = useState(true);

  const list = candidates.data;
  const selectable = (c: CommunityCandidate) => !c.assigned && !c.busyThatWeek;
  const selected = picked.filter((id) => list?.some((c) => c.profileId === id && selectable(c)));

  const save = useMutation({
    mutationFn: () => assignParticipants(eventId, { profileIds: selected, wholeSeries }),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache(view);
      router.back();
    },
    onError: (error) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (error instanceof ApiError && error.code === "COMMUNITY_WEEK_TAKEN") candidates.refetch();
    },
  });

  const toggle = (profileId: string) =>
    setPicked((current) => (current.includes(profileId) ? current.filter((id) => id !== profileId) : [...current, profileId]));

  return (
    <ScrollView
      testID="community-assign-sheet"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 24, paddingTop: 32, gap: 20, flexGrow: 1 }}>
      <View style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={[type.title, { fontSize: 26, lineHeight: 32 }]}>
          Tambah peserta
        </Text>
        <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
          {event
            ? `${formatScheduleLong(event.startsAt)} · ${event.location}. Satu member hanya ikut satu sesi komunitas per minggu.`
            : "Satu member hanya ikut satu sesi komunitas per minggu."}
        </Text>
      </View>

      {!list ? (
        candidates.error ? (
          <ErrorState error={candidates.error} onRetry={() => candidates.refetch()} />
        ) : (
          <LoadingState />
        )
      ) : list.length === 0 ? (
        <EmptyState
          testID="community-candidates-empty"
          title="Belum ada member yang bisa ditambahkan"
          message="Member muncul di sini setelah menyetujui program dan memilih Health Coach. Health Coach hanya melihat member dampingannya."
        />
      ) : (
        <>
          <View style={{ gap: 10 }}>
            {list.map((c) => (
              <CheckRow
                key={c.profileId}
                testID={`community-candidate-${c.profileId}`}
                label={c.fullName}
                description={
                  c.assigned
                    ? "Sudah terdaftar di sesi ini"
                    : c.busyThatWeek
                      ? "Sudah ikut sesi lain minggu ini"
                      : [c.memberNumber, c.coach ? `Coach ${c.coach.name}` : null].filter(Boolean).join(" · ")
                }
                checked={c.assigned || selected.includes(c.profileId)}
                disabled={!selectable(c)}
                onPress={() => toggle(c.profileId)}
              />
            ))}
          </View>

          <SectionLabel>Seri mingguan</SectionLabel>
          <CheckRow
            testID="community-whole-series"
            label="Ikutkan juga ke sesi berikutnya di seri ini"
            description="Minggu yang sudah ada sesi lain akan dilewati."
            checked={wholeSeries}
            onPress={() => setWholeSeries((v) => !v)}
          />

          <InlineError error={save.error} />
          <Button
            testID="community-assign-save"
            label={selected.length ? `Tambahkan ${selected.length} peserta` : "Pilih member dulu"}
            loading={save.isPending}
            disabled={!selected.length}
            onPress={() => save.mutate()}
          />
        </>
      )}
    </ScrollView>
  );
}

function CheckRow({
  label,
  description,
  checked,
  disabled,
  onPress,
  testID,
}: {
  label: string;
  description?: string | null;
  checked: boolean;
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityHint={description ?? undefined}
      accessibilityState={{ checked, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      style={{
        minHeight: 60,
        borderRadius: 16,
        borderCurve: "continuous",
        borderWidth: checked && !disabled ? 1.5 : 1,
        borderColor: checked && !disabled ? brand.primary : colors.border,
        backgroundColor: checked && !disabled ? brand.primaryTint : colors.card,
        paddingHorizontal: 16,
        paddingVertical: 14,
        opacity: disabled ? 0.55 : 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      }}>
      {checked ? (
        <SymbolView
          name={{ ios: "checkmark.square.fill", android: "check_box", web: "check_box" }}
          tintColor={disabled ? colors.tertiaryLabel : brand.primary}
          size={24}
        />
      ) : (
        <View style={{ width: 22, height: 22, margin: 1, borderRadius: 6, borderWidth: 1.5, borderColor: colors.border }} />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.label, fontSize: 17, fontWeight: checked && !disabled ? "600" : "400" }}>{label}</Text>
        {description ? <Text style={{ color: colors.secondaryLabel, fontSize: 14, lineHeight: 19 }}>{description}</Text> : null}
      </View>
    </PressableScale>
  );
}
