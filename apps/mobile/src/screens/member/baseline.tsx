import { router } from "expo-router";
import { View } from "react-native";

import { BaselineDomainCard } from "@/components/baseline";
import { Title, TopBar } from "@/components/header";
import { ScreenScroll } from "@/components/screen";
import { ErrorState, LoadingState } from "@/components/states";
import { useMyBaseline } from "@/hooks/passport/use-baseline";
import { colors } from "@/theme/colors";

export function MemberBaseline() {
  const baseline = useMyBaseline();
  const view = baseline.data;
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      {!view ? (
        baseline.error ? (
          <ErrorState error={baseline.error} onRetry={() => baseline.refetch()} />
        ) : (
          <LoadingState />
        )
      ) : (
        <ScreenScroll testID="member-baseline" hasTopBar>
          <Title subtitle="Gambaran kondisi awal Anda, diisi Health Coach dari hasil skrining dan asesmen. Bandingkan perkembangan dengan kondisi awal Anda sendiri, bukan dengan member lain.">
            Kondisi awal
          </Title>
          {view.domains.map(({ domain, current }, index) => (
            <BaselineDomainCard key={domain} index={index} domain={domain} entry={current} />
          ))}
        </ScreenScroll>
      )}
    </View>
  );
}
