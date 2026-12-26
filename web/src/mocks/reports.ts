import type { ExecutiveKpiResponse, FraudAlert, RuleHistoryEntry } from "@/types/fraud";
import { getLocalDateKey } from "@/lib/format";

export interface MockReportCatalogItem {
  id: string;
  title: string;
  type: "FRAUD_SUMMARY" | "ALERT_SUMMARY" | "RISK_ANALYSIS" | "TRANSACTION_ANALYSIS";
  typeLabel: string;
  createdAt: string;
  periodLabel: string;
  author: string;
  status: "READY" | "REVIEWED";
}

export interface UnifiedAuditLogItem {
  id: string;
  timestamp: string;
  operator: string;
  category: "ALERT_TRIAGE" | "FREEZE_SIMULATION" | "RULE_CHANGE";
  action: string;
  targetId: string;
  note: string;
}

export function createMockReportCatalog(): MockReportCatalogItem[] {
  const today = getLocalDateKey(new Date());
  const d1 = new Date();
  d1.setDate(d1.getDate() - 1);
  const d6 = new Date();
  d6.setDate(d6.getDate() - 6);

  return [
    {
      id: "RPT-2026-001",
      title: "รายงานสรุปภาพรวมความเสี่ยงทุจริตประจำวัน (Daily Fraud Summary)",
      type: "FRAUD_SUMMARY",
      typeLabel: "Fraud Summary",
      createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
      periodLabel: `7 วันล่าสุด (${getLocalDateKey(d6)} – ${today})`,
      author: "OP-101 พิมพ์ชนก (จำลอง)",
      status: "READY",
    },
    {
      id: "RPT-2026-002",
      title: "รายงานสรุปคิวแจ้งเตือนและการปิดเคสรายวัน (Alert Summary)",
      type: "ALERT_SUMMARY",
      typeLabel: "Alert Summary",
      createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
      periodLabel: `ย้อนหลังถึง ${today}`,
      author: "OP-102 ธนวัฒน์ (จำลอง)",
      status: "REVIEWED",
    },
    {
      id: "RPT-2026-003",
      title: "รายงานวิเคราะห์ประสิทธิภาพกฎตรวจจับ 12 ข้อ (Risk Analysis)",
      type: "RISK_ANALYSIS",
      typeLabel: "Risk Analysis",
      createdAt: new Date(d1.getTime()).toISOString(),
      periodLabel: "ชุดข้อมูลจำลองทั้งหมด",
      author: "OP-104 ศิริศักดิ์ (จำลอง)",
      status: "REVIEWED",
    },
    {
      id: "RPT-2026-004",
      title: "รายงานปริมาณและมูลค่าธุรกรรมผิดปกติตามช่องทาง (Transaction Analysis)",
      type: "TRANSACTION_ANALYSIS",
      typeLabel: "Transaction Analysis",
      createdAt: new Date(d1.getTime() - 5 * 60 * 60 * 1000).toISOString(),
      periodLabel: `7 วันล่าสุด (${getLocalDateKey(d6)} – ${today})`,
      author: "OP-103 กมลชนก (จำลอง)",
      status: "READY",
    },
  ];
}

export function extractMockAuditLogs(
  alerts: FraudAlert[],
  ruleHistory: RuleHistoryEntry[]
): UnifiedAuditLogItem[] {
  const logs: UnifiedAuditLogItem[] = [];

  for (const a of alerts) {
    for (const [idx, entry] of (a.auditLog || []).entries()) {
      const isFreeze =
        entry.toStatus === "FROZEN" || entry.action.includes("อายัด");
      logs.push({
        id: `AUD-${a.id}-${idx}`,
        timestamp: entry.timestamp,
        operator: entry.operator,
        category: isFreeze ? "FREEZE_SIMULATION" : "ALERT_TRIAGE",
        action: entry.action,
        targetId: `${a.id} (${a.accountNo})`,
        note: entry.note || "-",
      });
    }
  }

  for (const h of ruleHistory) {
    logs.push({
      id: `AUD-${h.id}`,
      timestamp: h.modifiedAt,
      operator: h.modifiedBy,
      category: "RULE_CHANGE",
      action:
        h.action === "CREATE"
          ? `เพิ่มกฎใหม่ ${h.code}`
          : h.action === "RESTORE"
            ? `ย้อนเวอร์ชันกฎ ${h.code}`
            : `ปรับค่ากฎ ${h.code} (${h.shortName})`,
      targetId: h.code,
      note: `เกณฑ์: ${h.after.thresholdValue} ${h.after.thresholdUnit} · น้ำหนัก: ${h.after.weight} · สถานะ: ${h.after.enabled ? "เปิด" : "ปิด"}`,
    });
  }

  return logs.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
}

export function createMockExecutiveKpi(
  alerts: FraudAlert[],
  params?: { startDate?: string; endDate?: string }
): ExecutiveKpiResponse {
  const startDate = params?.startDate || "";
  const endDate = params?.endDate || "";
  const all = alerts.filter((a) => {
    if (startDate && a.businessDate < startDate) return false;
    if (endDate && a.businessDate > endDate) return false;
    return true;
  });

  const savedAlerts = all.filter(
    (a) => a.status === "FROZEN" || a.status === "CONFIRMED_FRAUD"
  );
  const amountSaved = savedAlerts.reduce((s, a) => s + a.amount, 0);
  const totalAtRisk = all
    .filter((a) => a.status !== "RESOLVED_SAFE")
    .reduce((s, a) => s + a.amount, 0);

  const tp = all.filter((a) => a.humanLabel === "TRUE_POSITIVE").length;
  const fp = all.filter((a) => a.humanLabel === "FALSE_POSITIVE").length;
  const labeled = tp + fp;
  const precisionRate = labeled > 0 ? Number(((tp / labeled) * 100).toFixed(1)) : 0;
  const falsePositiveRate = labeled > 0 ? Number(((fp / labeled) * 100).toFixed(1)) : 0;

  const closed = all.filter((a) => a.status !== "OPEN");
  const avgResolutionMins =
    closed.length > 0
      ? Number(
          (
            closed.reduce((sum, a) => {
              const diff = Math.max(
                0.5,
                (new Date(a.updatedAt).getTime() - new Date(a.timestamp).getTime()) / 60000
              );
              return sum + Math.min(diff, 45);
            }, 0) / closed.length
          ).toFixed(1)
        )
      : 0;

  const byDate = new Map<
    string,
    {
      date: string;
      total: number;
      fraudOrFrozen: number;
      safe: number;
      closedCount: number;
      openCount: number;
      amountSaved: number;
    }
  >();
  for (const a of all) {
    if (!byDate.has(a.businessDate)) {
      byDate.set(a.businessDate, {
        date: a.businessDate,
        total: 0,
        fraudOrFrozen: 0,
        safe: 0,
        closedCount: 0,
        openCount: 0,
        amountSaved: 0,
      });
    }
    const row = byDate.get(a.businessDate)!;
    row.total += 1;
    if (a.status === "OPEN") row.openCount += 1;
    else row.closedCount += 1;
    if (a.status === "FROZEN" || a.status === "CONFIRMED_FRAUD") {
      row.fraudOrFrozen += 1;
      row.amountSaved += a.amount;
    } else if (a.status === "RESOLVED_SAFE") {
      row.safe += 1;
    }
  }
  const dailyTrend = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));

  let periodComparison: ExecutiveKpiResponse["periodComparison"] = null;
  if (dailyTrend.length >= 2) {
    const latest = dailyTrend[dailyTrend.length - 1];
    const prev = dailyTrend[dailyTrend.length - 2];
    const pct = (cur: number, old: number) =>
      old > 0 ? Number((((cur - old) / old) * 100).toFixed(1)) : null;
    periodComparison = {
      currentDate: latest.date,
      previousDate: prev.date,
      alertsDeltaPct: pct(latest.total, prev.total),
      fraudDeltaPct: pct(latest.fraudOrFrozen, prev.fraudOrFrozen),
      savedDeltaPct: pct(latest.amountSaved, prev.amountSaved),
    };
  }

  const byOp = new Map<
    string,
    {
      operator: string;
      handled: number;
      confirmedFraud: number;
      frozen: number;
      safe: number;
      amountSaved: number;
    }
  >();
  for (const a of all) {
    if (!a.assignedTo) continue;
    if (!byOp.has(a.assignedTo)) {
      byOp.set(a.assignedTo, {
        operator: a.assignedTo,
        handled: 0,
        confirmedFraud: 0,
        frozen: 0,
        safe: 0,
        amountSaved: 0,
      });
    }
    const op = byOp.get(a.assignedTo)!;
    op.handled += 1;
    if (a.status === "CONFIRMED_FRAUD") {
      op.confirmedFraud += 1;
      op.amountSaved += a.amount;
    } else if (a.status === "FROZEN") {
      op.frozen += 1;
      op.amountSaved += a.amount;
    } else if (a.status === "RESOLVED_SAFE") {
      op.safe += 1;
    }
  }

  const byBranch = new Map<string, { branch: string; province: string; count: number; amount: number }>();
  for (const a of all) {
    const key = `${a.branch}-${a.province}`;
    if (!byBranch.has(key)) {
      byBranch.set(key, { branch: a.branch, province: a.province, count: 0, amount: 0 });
    }
    const b = byBranch.get(key)!;
    b.count += 1;
    b.amount += a.amount;
  }

  const byChannel = new Map<string, { channel: string; count: number; amount: number }>();
  for (const a of all) {
    if (!byChannel.has(a.channel)) {
      byChannel.set(a.channel, { channel: a.channel, count: 0, amount: 0 });
    }
    const ch = byChannel.get(a.channel)!;
    ch.count += 1;
    ch.amount += a.amount;
  }

  return {
    startDate: startDate || null,
    endDate: endDate || null,
    totalAlerts: all.length,
    closedCount: closed.length,
    openCount: all.length - closed.length,
    investigatingCount: all.filter((a) => a.status === "INVESTIGATING").length,
    frozenCount: all.filter((a) => a.status === "FROZEN").length,
    confirmedFraudCount: all.filter((a) => a.status === "CONFIRMED_FRAUD").length,
    resolvedSafeCount: all.filter((a) => a.status === "RESOLVED_SAFE").length,
    amountSaved,
    totalAtRisk,
    truePositiveCount: tp,
    falsePositiveCount: fp,
    pendingLabelCount: all.filter((a) => !a.humanLabel || a.humanLabel === "PENDING").length,
    labelSource: "SIMULATED_HITL",
    precisionRate,
    falsePositiveRate,
    avgResolutionMins,
    periodComparison,
    dailyTrend,
    channelBreakdown: Array.from(byChannel.values()).sort((a, b) => b.count - a.count),
    riskBreakdown: {
      CRITICAL: all.filter((a) => a.riskLevel === "CRITICAL").length,
      HIGH: all.filter((a) => a.riskLevel === "HIGH").length,
      MEDIUM: all.filter((a) => a.riskLevel === "MEDIUM").length,
      LOW: all.filter((a) => a.riskLevel === "LOW").length,
    },
    recentCriticalAlerts: all
      .filter((a) => a.riskLevel === "CRITICAL" || a.riskLevel === "HIGH")
      .slice(0, 6)
      .map((a) => ({
        id: a.id,
        businessDate: a.businessDate,
        timestamp: a.timestamp,
        accountNo: a.accountNo,
        accountName: a.accountName,
        branch: a.branch,
        amount: a.amount,
        riskScore: a.riskScore,
        riskLevel: a.riskLevel,
        status: a.status,
        primaryRuleLabel: a.primaryRuleLabel,
        todayBehavior: a.todayBehavior,
        matchedRuleCount: a.matchedRuleCount,
      })),
    operatorStats: Array.from(byOp.values()).sort((a, b) => b.amountSaved - a.amountSaved),
    topBranches: Array.from(byBranch.values())
      .sort((a, b) => b.count - a.count || b.amount - a.amount)
      .slice(0, 6),
    generatedAt: new Date().toISOString(),
  };
}
