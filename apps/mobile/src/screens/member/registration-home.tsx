import type { RegistrationSection, RegistrationView } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { SymbolView } from "expo-symbols";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import Animated, { Easing, FadeInDown } from "react-native-reanimated";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { PressableScale } from "@/components/pressable-scale";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { StatusPill } from "@/components/status-pill";
import { useHubs, useRegistration, useSetRegistration } from "@/hooks/use-registration";
import { api } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/format";
import { STATUS_HINT } from "@/lib/labels";
import { brand, colors } from "@/theme/colors";

const MEMBER_CARD_ENTER = FadeInDown.duration(300).easing(Easing.bezier(0.23, 1, 0.32, 1));

type SectionItem = {
  key: RegistrationSection;
  title: string;
  href: Href;
  optional?: boolean;
  done: (v: RegistrationView) => boolean;
  summary: (v: RegistrationView, hubName?: string) => string | undefined;
};

const SECTIONS: SectionItem[] = [
  { key: "hub", title: "Hub", href: "/section/hub", done: (v) => !!v.hubId, summary: (_, hub) => hub },
  {
    key: "identity",
    title: "Data diri & identitas",
    href: "/section/identity",
    done: (v) => !!v.sections.identity.fullName && !!v.sections.identity.identityNumberMasked,
    summary: (v) => v.sections.identity.fullName,
  },
  {
    key: "contact",
    title: "Kontak",
    href: "/section/contact",
    done: (v) => !!v.sections.contact.phone,
    summary: (v) => v.sections.contact.phone ?? undefined,
  },
  {
    key: "address",
    title: "Alamat",
    href: "/section/address",
    done: (v) => !!v.sections.address.address,
    summary: (v) => v.sections.address.city,
  },
  {
    key: "emergency-contacts",
    title: "Kontak darurat",
    href: "/emergency-contacts",
    done: (v) => v.emergencyContacts.length > 0,
    summary: (v) => (v.emergencyContacts.length ? `${v.emergencyContacts.length} kontak` : undefined),
  },
  {
    key: "documents",
    title: "Dokumen identitas",
    href: "/document",
    done: (v) => v.documents.some((d) => d.type === "IDENTITAS" && d.uploadedAt),
    summary: (v) => v.documents.find((d) => d.uploadedAt)?.fileName,
  },
  {
    key: "consents",
    title: "Persetujuan",
    href: "/consents",
    done: (v) => !v.gaps.some((g) => g.code === "PERSETUJUAN_WAJIB" || g.code === "HAK_KEWAJIBAN_DIBACA"),
    summary: (v) => (v.consents.length ? `${v.consents.filter((c) => c.decision === "SETUJU").length} disetujui` : undefined),
  },
  {
    key: "interest",
    title: "Minat & referral",
    href: "/section/interest",
    optional: true,
    done: (v) => !!v.sections.interest.referralSource,
    summary: (v) => v.sections.interest.interestedPackage,
  },
  {
    key: "preferences",
    title: "Preferensi komunikasi",
    href: "/section/preferences",
    optional: true,
    done: (v) => !!v.sections.preferences.preferredChannel,
    summary: () => undefined,
  },
  {
    key: "community-origin",
    title: "Asal komunitas",
    href: "/section/community-origin",
    optional: true,
    done: (v) => !!v.sections.communityOrigin.communityOrInstitution,
    summary: (v) => v.sections.communityOrigin.communityOrInstitution,
  },
];

export function RegistrationHome() {
  const registration = useRegistration();
  const hubs = useHubs();
  const setRegistration = useSetRegistration();

  const submit = useMutation({
    mutationFn: () => api.post<RegistrationView>("/v1/me/registration/submit"),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRegistration(view);
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const v = registration.data;
  if (!v) {
    if (registration.error) return <ErrorState error={registration.error} onRetry={() => registration.refetch()} />;
    return <LoadingState />;
  }

  const hubName = hubs.data?.find((h) => h.id === v.hubId)?.name;
  const editable = new Set(v.editableSections);
  const memberGaps = v.gaps.filter((g) => g.side === "MEMBER");
  const canSubmit = v.status === "BELUM_LENGKAP" || v.status === "PERLU_PERBAIKAN";

  return (
    <ScrollView
      testID="registration-home"
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 140 }}
      refreshControl={<RefreshControl refreshing={registration.isRefetching} onRefresh={() => registration.refetch()} />}>
      {v.status === "TERVERIFIKASI" && v.memberNumber ? (
        <Animated.View entering={MEMBER_CARD_ENTER}>
          <MemberCard view={v} hubName={hubName} />
        </Animated.View>
      ) : (
        <Card>
          <StatusPill status={v.status} testID="registration-status" />
          <Text style={{ color: colors.label, fontSize: 15, lineHeight: 21 }}>{STATUS_HINT[v.status]}</Text>
          {v.status === "MENUNGGU_REVIEW" && (
            <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>
              Diajukan {formatDateTime(v.submittedAt)} · target selesai {formatDateTime(v.reviewDueAt)}
            </Text>
          )}
          {v.fixRequest && (
            <View testID="fix-notes" style={{ gap: 6 }}>
              {Object.entries(v.fixRequest.notes).map(([section, note]) => (
                <Text key={section} selectable style={{ color: brand.warning, fontSize: 14 }}>
                  • {SECTIONS.find((s) => s.key === section)?.title ?? section}: {note}
                </Text>
              ))}
            </View>
          )}
        </Card>
      )}

      <View style={{ gap: 8 }}>
        <Text style={{ color: colors.secondaryLabel, fontSize: 13, fontWeight: "600", paddingHorizontal: 4 }}>
          Data pendaftaran
        </Text>
        <View style={{ backgroundColor: colors.card, borderRadius: 16, borderCurve: "continuous", overflow: "hidden" }}>
          {SECTIONS.map((s, i) => (
            <SectionRow
              key={s.key}
              item={s}
              view={v}
              hubName={hubName}
              editable={editable.has(s.key)}
              flagged={!!v.fixRequest?.notes[s.key]}
              last={i === SECTIONS.length - 1}
            />
          ))}
        </View>
      </View>

      {canSubmit && (
        <View style={{ gap: 10 }}>
          <InlineError error={submit.error} />
          <Button
            testID="registration-submit"
            label={v.status === "PERLU_PERBAIKAN" ? "Kirim ulang untuk ditinjau" : "Kirim untuk ditinjau"}
            loading={submit.isPending}
            disabled={memberGaps.length > 0}
            onPress={() => submit.mutate()}
          />
          {memberGaps.length > 0 && (
            <Text style={{ color: colors.secondaryLabel, fontSize: 13, textAlign: "center" }}>
              {memberGaps.length} persyaratan belum lengkap
            </Text>
          )}
        </View>
      )}
    </ScrollView>
  );
}

function SectionRow({
  item,
  view,
  hubName,
  editable,
  flagged,
  last,
}: {
  item: SectionItem;
  view: RegistrationView;
  hubName?: string;
  editable: boolean;
  flagged: boolean;
  last: boolean;
}) {
  const done = item.done(view);
  const summary = item.summary(view, hubName);
  return (
    <PressableScale
      testID={`section-${item.key}`}
      accessibilityRole="button"
      accessibilityLabel={item.title}
      disabled={!editable}
      onPress={() => router.push(item.href)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: last ? 0 : 0.5,
        borderBottomColor: colors.separator,
      }}>
      <SymbolView
        name={
          flagged
            ? { ios: "exclamationmark.circle.fill", android: "error" }
            : done
              ? { ios: "checkmark.circle.fill", android: "check_circle" }
              : { ios: "circle", android: "radio_button_unchecked" }
        }
        tintColor={flagged ? brand.warning : done ? brand.success : (colors.tertiaryLabel as string)}
        size={22}
      />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.label, fontSize: 16 }}>
          {item.title}
          {item.optional ? <Text style={{ color: colors.tertiaryLabel }}> · opsional</Text> : null}
        </Text>
        {summary ? (
          <Text numberOfLines={1} style={{ color: colors.secondaryLabel, fontSize: 13 }}>
            {summary}
          </Text>
        ) : null}
      </View>
      {editable && <SymbolView name={{ ios: "chevron.right", android: "chevron_right" }} tintColor={colors.tertiaryLabel as string} size={14} />}
    </PressableScale>
  );
}

function MemberCard({ view, hubName }: { view: RegistrationView; hubName?: string }) {
  return (
    <View
      testID="member-card"
      style={{
        backgroundColor: brand.primary,
        borderRadius: 22,
        borderCurve: "continuous",
        padding: 20,
        gap: 18,
        boxShadow: "0 8px 24px rgba(23, 105, 74, 0.25)",
      }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ color: "rgba(255,255,255,0.8)", fontSize: 13, fontWeight: "600", letterSpacing: 0.6 }}>
          MEMBER ILCH
        </Text>
        <Text style={{ color: brand.onPrimary, fontSize: 13, fontWeight: "600" }}>Terverifikasi</Text>
      </View>
      <View style={{ gap: 4 }}>
        <Text style={{ color: "rgba(255,255,255,0.8)", fontSize: 13 }}>Nomor Member</Text>
        <Text
          testID="member-number"
          selectable
          style={{ color: brand.onPrimary, fontSize: 26, fontWeight: "700", fontVariant: ["tabular-nums"], letterSpacing: 0.5 }}>
          {view.memberNumber}
        </Text>
      </View>
      <View style={{ gap: 2 }}>
        <Text style={{ color: brand.onPrimary, fontSize: 17, fontWeight: "600" }}>{view.sections.identity.fullName}</Text>
        <Text style={{ color: "rgba(255,255,255,0.8)", fontSize: 13 }}>
          {hubName ?? "Hub"} · sejak {formatDate(view.verifiedAt)}
        </Text>
      </View>
    </View>
  );
}
