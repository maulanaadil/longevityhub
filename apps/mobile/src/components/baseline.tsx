import {
  BASELINE_DATA_STATUS_LABEL,
  BASELINE_DOMAIN_LABEL,
  type BaselineDomain,
  type BaselineEntryView,
} from "@repo/contracts";
import type { ReactNode } from "react";
import { Text } from "react-native";

import { Card } from "@/components/card";
import { Detail } from "@/components/profile";
import { StatusPill } from "@/components/status-pill";
import { formatDate, formatLocalDate } from "@/lib/format";
import { colors } from "@/theme/colors";

const pill = (entry: BaselineEntryView | null) =>
  !entry
    ? { label: "Belum diisi", tone: "neutral" as const }
    : entry.validatedAt
      ? { label: "Tervalidasi", tone: "success" as const }
      : { label: "Menunggu validasi", tone: "warning" as const };

export function BaselineDomainCard({
  index,
  domain,
  entry,
  children,
}: {
  index: number;
  domain: BaselineDomain;
  entry: BaselineEntryView | null;
  children?: ReactNode;
}) {
  const status = pill(entry);
  return (
    <Card title={`${index + 1}. ${BASELINE_DOMAIN_LABEL[domain]}`} testID={`baseline-${domain}`}>
      <StatusPill label={status.label} tone={status.tone} testID={`baseline-${domain}-status`} />
      {entry && (
        <>
          {entry.status === "TERSEDIA" ? (
            <>
              <Detail label="Temuan awal" value={entry.finding ?? "–"} />
              <Detail label="Tanggal / sumber" value={`${formatLocalDate(entry.measuredOn)} · ${entry.source ?? "–"}`} />
            </>
          ) : (
            <Detail label={BASELINE_DATA_STATUS_LABEL[entry.status]} value={entry.reason ?? "–"} />
          )}
          <Text style={{ color: colors.secondaryLabel, fontSize: 13, lineHeight: 18 }}>
            {`Versi ${entry.version} · diisi ${entry.recordedBy.name}, ${formatDate(entry.recordedAt)}`}
            {entry.validatedBy ? `\nDivalidasi ${entry.validatedBy.name}` : ""}
          </Text>
        </>
      )}
      {children}
    </Card>
  );
}
