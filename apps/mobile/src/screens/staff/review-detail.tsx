import type { RequirementCode } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import Animated, { Easing, FadeInDown } from "react-native-reanimated";

import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
import { PressableScale } from "@/components/pressable-scale";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { StatusPill } from "@/components/status-pill";
import { useReview, useReviewCache, type StaffView } from "@/hooks/use-review";
import { api } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/format";
import { CONSENT_LABEL, MATCH_LABEL, REFERRAL_OPTIONS, SEX_OPTIONS } from "@/lib/labels";
import { useSession } from "@/lib/session";
import { brand, colors } from "@/theme/colors";

const APPROVED_ENTER = FadeInDown.duration(300).easing(Easing.bezier(0.23, 1, 0.32, 1));

const ADMIN_CHECKS: { code: RequirementCode; title: string }[] = [
  { code: "KONTAK_TERVERIFIKASI", title: "Telepon dikonfirmasi" },
  { code: "IDENTITAS_DIPERIKSA", title: "Identitas diperiksa" },
  { code: "TEACH_BACK", title: "Teach-back hak & kewajiban" },
  { code: "TIDAK_ADA_DUPLIKAT_TERBUKA", title: "Tidak ada calon duplikat" },
];

export function ReviewDetail({ profileId }: { profileId: string }) {
  const review = useReview(profileId);
  const cache = useReviewCache();
  const me = useSession((s) => s.user);

  const action = useMutation({
    mutationFn: async (kind: "claim" | "contact" | "identity" | "teach-back") => {
      const base = `/v1/registrations/${profileId}`;
      switch (kind) {
        case "claim":
          return api.post<StaffView>(`${base}/claim`);
        case "contact":
          return api.post<StaffView>(`${base}/contact-logs`, {
            channel: "WHATSAPP",
            outcome: "Nomor aktif, dikonfirmasi member",
            contactVerified: true,
          });
        case "identity":
          return api.post<StaffView>(`${base}/identity-check`, { checked: true });
        case "teach-back":
          return api.post<StaffView>(`${base}/teach-back`, { understood: true });
      }
    },
    onSuccess: (view) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      cache(view);
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const approve = useMutation({
    mutationFn: () => api.post<{ memberNumber: string }>(`/v1/registrations/${profileId}/approve`),
    onSuccess: async () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache(await api.get<StaffView>(`/v1/registrations/${profileId}`));
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const openDocument = async (documentId: string) => {
    const { url } = await api.get<{ url: string }>(`/v1/profiles/${profileId}/documents/${documentId}/download-url`);
    await WebBrowser.openBrowserAsync(url);
  };

  const v = review.data;
  if (!v) {
    if (review.error) return <ErrorState error={review.error} onRetry={() => review.refetch()} />;
    return <LoadingState />;
  }

  const underReview = v.status === "MENUNGGU_REVIEW";
  const claimedByMe = v.reviewerId === me?.id;
  const openGaps = new Set(v.gaps.map((g) => g.code));
  const busy = action.isPending || approve.isPending;
  const s = v.sections;

  return (
    <ScrollView
      testID="review-detail"
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 140 }}
      refreshControl={<RefreshControl refreshing={review.isRefetching} onRefresh={() => review.refetch()} />}>
      <View style={{ gap: 8 }}>
        <Text selectable style={{ color: colors.label, fontSize: 26, fontWeight: "700" }}>
          {s.identity.fullName ?? "Tanpa nama"}
        </Text>
        <StatusPill status={v.status} testID="review-status" />
        {underReview && (
          <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>
            Putaran {v.currentRound} · tenggat {formatDateTime(v.reviewDueAt)}
          </Text>
        )}
      </View>

      {v.status === "TERVERIFIKASI" && v.memberNumber && (
        <Animated.View entering={APPROVED_ENTER}>
          <Card>
            <Text style={{ color: brand.success, fontSize: 15, fontWeight: "600" }}>Pendaftaran disetujui</Text>
            <Text testID="approved-member-number" selectable style={{ color: colors.label, fontSize: 24, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
              {v.memberNumber}
            </Text>
          </Card>
        </Animated.View>
      )}

      {underReview && !claimedByMe && (
        <Button testID="review-claim" label="Ambil untuk ditinjau" loading={action.isPending && action.variables === "claim"} onPress={() => action.mutate("claim")} />
      )}

      {underReview && claimedByMe && (
        <Card title="Pemeriksaan petugas">
          {ADMIN_CHECKS.map((c) => {
            const done = !openGaps.has(c.code);
            const kind = c.code === "KONTAK_TERVERIFIKASI" ? "contact" : c.code === "IDENTITAS_DIPERIKSA" ? "identity" : c.code === "TEACH_BACK" ? "teach-back" : null;
            return (
              <View key={c.code} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <SymbolView
                  name={done ? { ios: "checkmark.circle.fill", android: "check_circle" } : { ios: "circle", android: "radio_button_unchecked" }}
                  tintColor={done ? brand.success : (colors.tertiaryLabel as string)}
                  size={22}
                />
                <Text style={{ color: colors.label, fontSize: 15, flex: 1 }}>{c.title}</Text>
                {!done && kind && (
                  <PressableScale
                    testID={`check-${kind}`}
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => action.mutate(kind)}
                    style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.fill }}>
                    <Text style={{ color: brand.primary, fontSize: 14, fontWeight: "600" }}>Tandai</Text>
                  </PressableScale>
                )}
              </View>
            );
          })}
        </Card>
      )}

      {v.duplicates.length > 0 && (
        <Card title="Calon duplikat">
          {v.duplicates.map((d) => (
            <PressableScale
              key={d.id}
              accessibilityRole="button"
              disabled={d.status !== "PERLU_REVIEW"}
              onPress={() => router.push({ pathname: "/duplicate/[id]", params: { id: d.id, profileId } })}
              style={{ gap: 2 }}>
              <Text style={{ color: d.status === "PERLU_REVIEW" ? brand.warning : colors.secondaryLabel, fontSize: 15, fontWeight: "600" }}>
                {MATCH_LABEL[d.matchType] ?? d.matchType}
              </Text>
              <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>
                {d.matchedProfile?.fullName ?? "Profil hub lain"} · {d.matchedProfile?.memberNumber ?? "belum ada Nomor Member"} ·{" "}
                {d.status === "PERLU_REVIEW" ? "perlu diputuskan Hub Lead" : d.status === "BUKAN_DUPLIKAT" ? "bukan duplikat" : "profil lama dipakai"}
              </Text>
            </PressableScale>
          ))}
        </Card>
      )}

      <Card title="Data diri">
        <Row label="Nama" value={s.identity.fullName} />
        <Row label="Tanggal lahir" value={formatDate(s.identity.birthDate)} />
        <Row label="Jenis kelamin" value={SEX_OPTIONS.find((o) => o.value === s.identity.sex)?.label} />
        <Row label={s.identity.identityType ?? "Identitas"} value={v.identityNumber ?? s.identity.identityNumberMasked} testID="review-identity-number" />
      </Card>
      <Card title="Kontak & alamat">
        <Row label="Telepon" value={s.contact.phone} />
        <Row label="Email" value={s.contact.email} />
        <Row label="Alamat" value={[s.address.address, s.address.city, s.address.province].filter(Boolean).join(", ")} />
        <Row label="Referral" value={REFERRAL_OPTIONS.find((o) => o.value === s.interest.referralSource)?.label} />
      </Card>
      <Card title="Kontak darurat">
        {v.emergencyContacts.map((c) => (
          <Row key={c.id} label={`${c.name} (${c.relationship})`} value={c.phone} />
        ))}
      </Card>
      <Card title="Dokumen & persetujuan">
        {v.documents
          .filter((d) => d.uploadedAt)
          .map((d) => (
            <Button key={d.id} label={`Lihat ${d.fileName}`} variant="secondary" onPress={() => openDocument(d.id)} />
          ))}
        {v.consents.map((c) => (
          <Row key={c.id} label={`${CONSENT_LABEL[c.type]} v${c.version}`} value={c.decision === "SETUJU" ? "Setuju" : "Tidak setuju"} />
        ))}
      </Card>

      {v.reviews.length > 0 && (
        <Card title="Riwayat tinjauan">
          {v.reviews.map((r) => (
            <Row key={r.id} label={`Putaran ${r.round}`} value={r.result ? `${r.result} · ${formatDateTime(r.finishedAt)}` : "Sedang berjalan"} />
          ))}
        </Card>
      )}

      <InlineError error={action.error ?? approve.error} />
      {underReview && claimedByMe && (
        <View style={{ gap: 10 }}>
          <Button
            testID="review-approve"
            label="Setujui & terbitkan Nomor Member"
            loading={approve.isPending}
            disabled={busy || openGaps.size > 0}
            onPress={() => approve.mutate()}
          />
          <Button
            testID="review-request-fixes"
            label="Minta perbaikan"
            variant="secondary"
            disabled={busy}
            onPress={() => router.push({ pathname: "/fixes/[profileId]", params: { profileId } })}
          />
          <Button
            testID="review-reject"
            label="Tolak pendaftaran"
            variant="destructive"
            disabled={busy}
            onPress={() => router.push({ pathname: "/reject/[profileId]", params: { profileId } })}
          />
        </View>
      )}
    </ScrollView>
  );
}
