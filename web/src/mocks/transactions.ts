import type { TelemetryResponse } from "@/types/fraud";
import { getLocalDateKey } from "@/lib/format";

export function createMockTelemetry(businessDate: string): TelemetryResponse {
  const now = new Date();
  const currentHour = now.getHours();
  const today = getLocalDateKey(now);

  const hours = Array.from({ length: 24 }, (_, hour) => {
    const isFuture = businessDate === today && hour > currentHour;
    const txCount = isFuture ? 0 : 380_000 + ((hour * 47_000) % 420_000);
    return {
      hour,
      label: `${String(hour).padStart(2, "0")}:00`,
      txCount,
      ruleHits: isFuture ? 0 : Math.round(txCount * 0.0018),
      alertCount: isFuture ? 0 : (hour % 4) + 1,
      isCurrent: businessDate === today && hour === currentHour,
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
