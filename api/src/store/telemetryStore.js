import { formatLocalDateKey } from "../data/baacGenerator.js";

// Realistic BAAC banking-hours distribution curve (~12,000,000 tx/day):
// Low overnight, ramps up at 08:30 (branch/market peak), dips around 12:00 (lunch),
// afternoon peak 13:30-15:30, then drops after 16:30 (branch close)
const HOURLY_WEIGHTS = [
  0.009, // 00:00
  0.006, // 01:00
  0.005, // 02:00
  0.005, // 03:00
  0.007, // 04:00
  0.015, // 05:00
  0.032, // 06:00
  0.052, // 07:00
  0.084, // 08:30 Morning Peak
  0.092, // 09:00 Peak
  0.086, // 10:00
  0.068, // 11:00
  0.044, // 12:00 Lunch Dip (matches diagram)
  0.072, // 13:00 Afternoon ramp
  0.083, // 14:00 Afternoon Peak
  0.079, // 15:00
  0.056, // 16:30 Branch Close Drop
  0.049, // 17:00
  0.042, // 18:00
  0.034, // 19:00
  0.026, // 20:00
  0.021, // 21:00
  0.018, // 22:00
  0.015, // 23:00
];

const TARGET_DAILY_VOLUME = 12_000_000;

class TelemetryStore {
  constructor() {
    this.externalHourlyByDate = new Map();
    this.extraScannedSinceStart = 0;
    this.startedAt = Date.now();
  }

  // Allow external pipeline to push real hourly counts
  setExternalHourly(businessDate, hourlyData) {
    if (!businessDate || !Array.isArray(hourlyData)) return;
    this.externalHourlyByDate.set(businessDate, hourlyData);
  }

  getTelemetry(businessDate, alertsInScope) {
    const now = new Date();
    const todayKey = formatLocalDateKey(now);
    const targetDate = !businessDate || businessDate === "ALL" ? todayKey : businessDate;
    const isToday = targetDate === todayKey;
    const currentHour = now.getHours();
    const currentMinuteRatio = (now.getMinutes() * 60 + now.getSeconds()) / 3600;

    // Count actual alerts per hour in the selected date
    const alertsPerHour = new Array(24).fill(0);
    for (const a of alertsInScope) {
      if (businessDate !== "ALL" && a.businessDate !== targetDate) continue;
      const h = new Date(a.timestamp).getHours();
      if (h >= 0 && h < 24) alertsPerHour[h] += 1;
    }

    const external = this.externalHourlyByDate.get(targetDate);
    let hours;

    if (external) {
      hours = external.map((item, idx) => ({
        hour: idx,
        label: `${String(idx).padStart(2, "0")}:00`,
        txCount: Number(item.txCount || 0),
        ruleHits: Number(item.ruleHits || 0),
        alertCount: item.alertCount !== undefined ? Number(item.alertCount) : alertsPerHour[idx],
        isFuture: isToday && idx > currentHour,
        isCurrent: isToday && idx === currentHour,
      }));
    } else {
      // Deterministic slight variance per date so each day looks natural around 11.4M - 12.6M
      const dateSeed = targetDate.split("-").reduce((acc, p) => acc + Number(p), 0);
      const dayMultiplier = 0.96 + ((dateSeed % 9) * 0.012);

      hours = HOURLY_WEIGHTS.map((weight, idx) => {
        const isFuture = isToday && idx > currentHour;
        const isCurrent = isToday && idx === currentHour;
        const baseFullHourTx = Math.round(TARGET_DAILY_VOLUME * weight * dayMultiplier);
        const txCount = isFuture
          ? 0
          : isCurrent
            ? Math.round(baseFullHourTx * Math.max(0.08, currentMinuteRatio))
            : baseFullHourTx;

        // ~0.18% - 0.25% of raw transactions hit at least 1 soft rule
        const hitRate = idx >= 0 && idx <= 4 ? 0.0032 : 0.0019;
        const ruleHits = Math.round(txCount * hitRate);

        return {
          hour: idx,
          label: `${String(idx).padStart(2, "0")}:00`,
          txCount,
          ruleHits,
          alertCount: alertsPerHour[idx],
          isFuture,
          isCurrent,
        };
      });
    }

    const totalScannedTx = hours.reduce((s, h) => s + h.txCount, 0);
    const totalRuleHits = hours.reduce((s, h) => s + h.ruleHits, 0);
    const currentWeight = HOURLY_WEIGHTS[currentHour] || 0.04;
    const baseTps = Math.round((TARGET_DAILY_VOLUME * currentWeight) / 3600);
    const liveTps = Math.max(12, baseTps + Math.round(Math.sin(Date.now() / 3000) * (baseTps * 0.08)));

    const peakStatus =
      liveTps >= 220 ? "PEAK" : liveTps >= 110 ? "NORMAL" : "LOW";

    const projectedDailyTotal = Math.round(
      TARGET_DAILY_VOLUME * (0.96 + ((targetDate.split("-").reduce((a, b) => a + Number(b), 0) % 9) * 0.012))
    );

    const uniqueAccountsFlagged = new Set(
      alertsInScope
        .filter((a) => businessDate === "ALL" || a.businessDate === targetDate)
        .map((a) => a.accountNo)
    ).size;

    // Count actual alerts per calendar date for weekly/monthly charts
    const alertsByDate = new Map();
    for (const a of alertsInScope) {
      alertsByDate.set(a.businessDate, (alertsByDate.get(a.businessDate) || 0) + 1);
    }

    const buildPeriodSeries = (daysCount) => {
      const [ty, tm, td] = targetDate.split("-").map(Number);
      const anchor = new Date(ty, (tm || 1) - 1, td || 1);
      const list = [];
      const thaiMonths = [
        "ม.ค.",
        "ก.พ.",
        "มี.ค.",
        "เม.ย.",
        "พ.ค.",
        "มิ.ย.",
        "ก.ค.",
        "ส.ค.",
        "ก.ย.",
        "ต.ค.",
        "พ.ย.",
        "ธ.ค.",
      ];
      const thaiDays = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

      for (let offset = daysCount - 1; offset >= 0; offset--) {
        const d = new Date(anchor);
        d.setDate(anchor.getDate() - offset);
        const dateKey = formatLocalDateKey(d);
        const dow = d.getDay();
        const isWeekend = dow === 0 || dow === 6;
        const seed = dateKey.split("-").reduce((acc, p) => acc + Number(p), 0);
        // Weekday ~11.6M - 12.8M, Weekend ~9.2M - 10.4M; Today uses actual totalScannedTx
        const baseDayTx =
          dateKey === targetDate && isToday
            ? totalScannedTx
            : Math.round(
                TARGET_DAILY_VOLUME *
                  (isWeekend ? 0.78 + (seed % 7) * 0.015 : 0.96 + (seed % 9) * 0.012)
              );
        const ruleHits =
          dateKey === targetDate && isToday
            ? totalRuleHits
            : Math.round(baseDayTx * 0.002);

        list.push({
          date: dateKey,
          label: `${d.getDate()} ${thaiMonths[d.getMonth()]}`,
          shortLabel:
            daysCount <= 7
              ? `${thaiDays[dow]} ${d.getDate()}/${d.getMonth() + 1}`
              : `${d.getDate()}/${d.getMonth() + 1}`,
          txCount: baseDayTx,
          ruleHits,
          alertCount: alertsByDate.get(dateKey) || 0,
          isToday: dateKey === todayKey,
          isWeekend,
        });
      }
      return list;
    };

    const weekly = buildPeriodSeries(7);
    const monthly = buildPeriodSeries(30);

    return {
      businessDate: targetDate,
      isToday,
      currentHour,
      totalScannedTx,
      projectedDailyTotal,
      liveTps,
      peakStatus,
      totalRuleHits,
      uniqueAccountsFlagged,
      filterReductionPct:
        totalScannedTx > 0
          ? Number((((totalScannedTx - uniqueAccountsFlagged) / totalScannedTx) * 100).toFixed(4))
          : 99.99,
      hours,
      weekly,
      monthly,
      generatedAt: now.toISOString(),
    };
  }
}

export const telemetryStore = new TelemetryStore();
