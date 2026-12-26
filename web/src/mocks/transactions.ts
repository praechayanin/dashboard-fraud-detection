import type { TelemetryResponse } from "@/types/fraud";
import { getLocalDateKey } from "@/lib/format";

// Only specific peak anomaly hours spike above normal (>= 3 alerts) so red dots highlight real anomalies
const ANOMALY_HOUR_ALERTS: Record<number, number> = {
  2: 3,
  10: 4,
  14: 5,
  19: 4,
  21: 3,
};

export function createMockTelemetry(businessDate: string): TelemetryResponse {
  const now = new Date();
  const currentHour = now.getHours();
  const today = getLocalDateKey(now);

  const hours = Array.from({ length: 24 }, (_, hour) => {
    const stopAtNow = businessDate === today || businessDate === "ALL";
    const isFuture = stopAtNow && hour > currentHour;
    const isAnomalyHour = Boolean(ANOMALY_HOUR_ALERTS[hour]);
    const txCount = isFuture
      ? 0
      : (isAnomalyHour ? 760_000 : 380_000) + ((hour * 41_000) % 240_000);
    return {
      hour,
      label: `${String(hour).padStart(2, "0")}:00`,
      txCount,
      ruleHits: isFuture ? 0 : Math.round(txCount * (isAnomalyHour ? 0.0028 : 0.0012)),
      alertCount: isFuture ? 0 : ANOMALY_HOUR_ALERTS[hour] ?? (hour % 5 === 0 ? 1 : 0),
      isCurrent: stopAtNow && hour === currentHour,
      isFuture,
    };
  });

  const totalScannedTx = hours.reduce((s, h) => s + h.txCount, 0);
  const totalRuleHits = hours.reduce((s, h) => s + h.ruleHits, 0);

  return {
    businessDate,
    isToday: businessDate === today,
    currentHour,
    totalScannedTx,
    projectedDailyTotal: 12_100_000,
    liveTps: 148,
    peakStatus: "NORMAL",
    totalRuleHits,
    uniqueAccountsFlagged: 24,
    filterReductionPct: 99.9998,
    hours,
    generatedAt: now.toISOString(),
  };
}
