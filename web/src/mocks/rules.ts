import type {
  FeedbackResponse,
  FraudAlert,
  ModelMeta,
  MuleRuleMeta,
  RuleBacktestResult,
  RuleHistoryEntry,
  RuleWithStats,
} from "@/types/fraud";

export interface MockRuleConfig extends MuleRuleMeta {
  enabled: boolean;
  thresholdValue: number;
  thresholdUnit: string;
  modifiedBy: string;
  lastModified: string;
}

export interface SimulatedModelPerformance {
  isSimulated: true;
  disclaimer: string;
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  confusionMatrix: {
    tp: number;
    fp: number;
    fn: number;
    tn: number;
  };
  modelComparison: Array<{
    name: string;
    accuracy: number;
    precision: number;
    recall: number;
    f1: number;
    active?: boolean;
  }>;
}

export const MOCK_RULES: MuleRuleMeta[] = [
  { id: 1, code: "#1", shortName: "Volume (ยอดเงินผิดปกติ)", name: "Rule #1 Volume: ยอดโอนเข้า/ออกสูงกว่าพฤติกรรมปกติมาก (เช่น ปกติ 70–90 บ. กระโดดเป็น 3,000+ บ.)", category: "Volume", weight: 20 },
  { id: 2, code: "#2", shortName: "Velocity (โอนรัวถี่ผิดปกติ)", name: "Rule #2 Velocity: ทำรายการถี่รัวๆ 10–20+ ครั้งติดกัน (เช่น โอนออกรัวจนหมดบัญชี)", category: "Velocity", weight: 22 },
  { id: 3, code: "#3", shortName: "Pass-through (รับแล้วโอนออกทันที)", name: "Rule #3 Pass-through: รับเงินเข้าแล้วโอนออกเกือบทั้งหมด (> 90%) ภายในไม่กี่นาที", category: "พฤติกรรมบัญชีม้า", weight: 18 },
  { id: 4, code: "#4", shortName: "Fan-in (รับจากผู้เสียหายหลายราย)", name: "Rule #4 Fan-in: รับโอนจากหลายบัญชีต้นทางที่ไม่เคยมีประวัติร่วมกัน", category: "เครือข่ายบัญชีม้า", weight: 15 },
  { id: 5, code: "#5", shortName: "Fan-out (โอนกระจายหลายปลายทาง)", name: "Rule #5 Fan-out: โอนกระจายออกหลายบัญชีปลายทางต่างธนาคารต่อเนื่อง", category: "เครือข่ายบัญชีม้า", weight: 15 },
  { id: 6, code: "#6", shortName: "Smurfing (แตกยอด < 50,000)", name: "Rule #6 Smurfing: แตกยอดโอนต่ำกว่า 50,000 บาทติดกันเพื่อหลบสแกนใบหน้า", category: "รูปแบบการโอน", weight: 16 },
  { id: 7, code: "#7", shortName: "New Account (บัญชีเปิดใหม่)", name: "Rule #7 New Account: บัญชีเปิดใหม่ (< 30 วัน) แต่มีเงินหมุนเวียนสูงผิดปกติ", category: "ลักษณะบัญชี", weight: 14 },
  { id: 8, code: "#8", shortName: "Dormant Wake-up (บัญชีนิ่งกลับมาโอน)", name: "Rule #8 Dormant Wake-up: บัญชีไม่มีความเคลื่อนไหวมานาน อยู่ๆ มีธุรกรรมรัวๆ", category: "ผิดพฤติกรรมเดิม", weight: 14 },
  { id: 9, code: "#9", shortName: "Watchlist (เชื่อมโยงบัญชีเฝ้าระวัง)", name: "Rule #9 Watchlist: เชื่อมโยงบัญชีปลายทางใน Watchlist / กลุ่มบัญชีม้า", category: "เครือข่ายบัญชีม้า", weight: 22 },
  { id: 10, code: "#10", shortName: "Device Takeover (เปลี่ยนเครื่องโอนทันที)", name: "Rule #10 Device Takeover: เปลี่ยนอุปกรณ์/ซิมใหม่บน Mobile แล้วโอนออกทันที", category: "ความปลอดภัยอุปกรณ์", weight: 16 },
  { id: 11, code: "#11", shortName: "Geo/IP Risk (พิกัด/IP เสี่ยงชายแดน)", name: "Rule #11 Geo/IP Risk: เข้าใช้งานจาก IP ต่างประเทศหรือพื้นที่เสี่ยงชายแดน", category: "ความปลอดภัยอุปกรณ์", weight: 18 },
  { id: 12, code: "#12", shortName: "Off-Hours (ทำรายการยามวิกาล)", name: "Rule #12 Off-Hours: ทำธุรกรรมยอดสูงช่วงเวลา 00:00–04:30 น. ผิดเวลาปกติ", category: "ผิดพฤติกรรมเดิม", weight: 10 },
];

const DEFAULT_THRESHOLDS: Record<string, { value: number; unit: string }> = {
  "#1": { value: 5, unit: "เท่าของค่าเฉลี่ย 30 วัน" },
  "#2": { value: 10, unit: "ครั้ง / 30 นาที" },
  "#3": { value: 90, unit: "% ภายใน 15 นาที" },
  "#4": { value: 5, unit: "บัญชีต้นทาง / ชม." },
  "#5": { value: 4, unit: "บัญชีปลายทาง / ชม." },
  "#6": { value: 50000, unit: "บาท (แตกยอดติดกัน)" },
  "#7": { value: 30, unit: "วัน (อายุบัญชี)" },
  "#8": { value: 180, unit: "วัน (ไม่มีความเคลื่อนไหว)" },
  "#9": { value: 1, unit: "บัญชีตรง Watchlist" },
  "#10": { value: 10, unit: "นาทีหลังเปลี่ยนเครื่อง" },
  "#11": { value: 1, unit: "IP ต่างประเทศ/VPN" },
  "#12": { value: 4, unit: "ชั่วโมงช่วงวิกาล (00-04 น.)" },
};

export function createInitialMockRuleConfigs(): MockRuleConfig[] {
  const baseIso = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  return MOCK_RULES.map((r) => ({
    ...r,
    enabled: true,
    thresholdValue: DEFAULT_THRESHOLDS[r.code]?.value ?? 1,
    thresholdUnit: DEFAULT_THRESHOLDS[r.code]?.unit ?? "ครั้ง",
    modifiedBy: "SYSTEM (Default)",
    lastModified: baseIso,
  }));
}

export const INITIAL_MOCK_RULE_HISTORY: RuleHistoryEntry[] = [
  {
    id: "RH-MOCK-001",
    code: "#2",
    shortName: "Velocity (โอนรัวถี่ผิดปกติ)",
    action: "UPDATE",
    modifiedBy: "OP-101 พิมพ์ชนก (จำลอง)",
    modifiedAt: new Date(Date.now() - 18 * 60 * 60 * 1000).toISOString(),
    before: { enabled: true, thresholdValue: 12, thresholdUnit: "ครั้ง / 30 นาที", weight: 20 },
    after: { enabled: true, thresholdValue: 10, thresholdUnit: "ครั้ง / 30 นาที", weight: 22 },
  },
  {
    id: "RH-MOCK-002",
    code: "#3",
    shortName: "Pass-through (รับแล้วโอนออกทันที)",
    action: "UPDATE",
    modifiedBy: "OP-104 ศิริศักดิ์ (จำลอง)",
    modifiedAt: new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString(),
    before: { enabled: true, thresholdValue: 85, thresholdUnit: "% ภายใน 15 นาที", weight: 16 },
    after: { enabled: true, thresholdValue: 90, thresholdUnit: "% ภายใน 15 นาที", weight: 18 },
  },
];

export const SIMULATED_MODEL_PERFORMANCE: SimulatedModelPerformance = {
  isSimulated: true,
  disclaimer:
    "ตัวชี้วัดและ Confusion Matrix ด้านล่างเป็นค่าจำลองเพื่อประกอบการนำเสนอเท่านั้น ไม่ใช่ผลประเมินจาก Production ML Model",
  accuracy: 94.2,
  precision: 82.6,
  recall: 88.4,
  f1Score: 85.4,
  confusionMatrix: {
    tp: 152,
    fp: 32,
    fn: 20,
    tn: 696,
  },
  modelComparison: [
    { name: "Rule Engine v1.0 (Prototype)", accuracy: 91.4, precision: 76.8, recall: 84.0, f1: 80.2, active: true },
    { name: "Hybrid Rules + XGBoost (Mock)", accuracy: 94.2, precision: 82.6, recall: 88.4, f1: 85.4 },
    { name: "Graph Anomaly GNN (Roadmap)", accuracy: 95.6, precision: 86.1, recall: 90.2, f1: 88.1 },
  ],
};

export function buildMockRulesWithStats(
  rules: MockRuleConfig[],
  alerts: FraudAlert[],
  businessDate: string
): RuleWithStats[] {
  const scope =
    businessDate && businessDate !== "ALL"
      ? alerts.filter((a) => a.businessDate === businessDate)
      : alerts;

  return rules.map((r) => {
    const hits = scope.filter((a) => a.matchedRuleCodes.includes(r.code));
    const tp = hits.filter((a) => a.humanLabel === "TRUE_POSITIVE").length;
    const fp = hits.filter((a) => a.humanLabel === "FALSE_POSITIVE").length;
    const labeled = tp + fp;
    return {
      ...r,
      hitCount: hits.length,
      tpCount: tp,
      fpCount: fp,
      precisionPct: labeled > 0 ? Math.round((tp / labeled) * 100) : null,
    };
  });
}

export function buildMockModelMeta(rules: MockRuleConfig[]): ModelMeta {
  return {
    version: "Rule Engine v1.0 (Prototype Mock)",
    status: "ONLINE",
    activeRulesCount: rules.filter((r) => r.enabled).length,
    totalRulesCount: rules.length,
    driftStatus: "UNAVAILABLE_IN_MOCK",
    mlStatus: "SIMULATED_ROADMAP",
    mlModelName: "BAAC Mule Anomaly ML (Simulated / Offline)",
    mlNote:
      "ข้อมูลและตัวชี้วัดทั้งหมดทำงานในโหมด Frontend Mock Data เพื่อการนำเสนอ ยังไม่ได้เชื่อมต่อ Production ML หรือระบบธนาคารจริง",
  };
}

export function computeMockBacktestResult(
  rules: MockRuleConfig[],
  alerts: FraudAlert[],
  code: string,
  payload: { weight?: number; enabled?: boolean; thresholdValue?: number }
): RuleBacktestResult {
  const rule = rules.find((r) => r.code === code) || rules[0];
  const proposedWeight = payload.weight !== undefined ? Number(payload.weight) : rule.weight;
  const proposedEnabled =
    typeof payload.enabled === "boolean" ? payload.enabled : rule.enabled !== false;
  const proposedThreshold =
    payload.thresholdValue !== undefined ? Number(payload.thresholdValue) : rule.thresholdValue;

  const affected = alerts.filter((a) => a.matchedRuleCodes.includes(rule.code));
  let beforeCritical = 0;
  let afterCritical = 0;
  let beforeHigh = 0;
  let afterHigh = 0;
  let beforeSum = 0;
  let afterSum = 0;

  for (const a of affected) {
    if (a.riskLevel === "CRITICAL") beforeCritical += 1;
    if (a.riskLevel === "HIGH") beforeHigh += 1;
    beforeSum += a.riskScore;

    const stillMatches =
      rule.code === "#2" && a.txCountInWindow > 0 ? a.txCountInWindow >= proposedThreshold : true;
    const delta = proposedEnabled && stillMatches ? proposedWeight - rule.weight : -rule.weight;
    const simScore = Math.min(99, Math.max(10, a.riskScore + delta));
    if (simScore >= 80) afterCritical += 1;
    else if (simScore >= 60) afterHigh += 1;
    afterSum += simScore;
  }

  return {
    code: rule.code,
    shortName: rule.shortName,
    evaluatedAlertsCount: alerts.length,
    affectedAlertsCount: affected.length,
    before: {
      weight: rule.weight,
      enabled: rule.enabled,
      thresholdValue: rule.thresholdValue,
      criticalCount: beforeCritical,
      highCount: beforeHigh,
      avgRiskScore: affected.length > 0 ? Number((beforeSum / affected.length).toFixed(1)) : 0,
    },
    after: {
      weight: proposedWeight,
      enabled: proposedEnabled,
      thresholdValue: proposedThreshold,
      criticalCount: afterCritical,
      highCount: afterHigh,
      avgRiskScore: affected.length > 0 ? Number((afterSum / affected.length).toFixed(1)) : 0,
    },
    note: `จำลองผลกระทบ (Before/After) จากชุดข้อมูลจำลอง ${alerts.length} เคส (กระทบ ${affected.length} เคสที่เข้ากฎ ${rule.code})`,
  };
}

export function buildMockFeedback(alerts: FraudAlert[], businessDate: string): FeedbackResponse {
  const scope =
    businessDate && businessDate !== "ALL"
      ? alerts.filter((a) => a.businessDate === businessDate)
      : alerts;
  const labeled = scope.filter((a) => a.humanLabel && a.humanLabel !== "PENDING");
  return {
    businessDate,
    totalLabeled: labeled.length,
    truePositiveCount: labeled.filter((a) => a.humanLabel === "TRUE_POSITIVE").length,
    falsePositiveCount: labeled.filter((a) => a.humanLabel === "FALSE_POSITIVE").length,
    items: labeled.map((a) => ({
      alertId: a.id,
      txId: a.txId,
      businessDate: a.businessDate,
      accountNo: a.accountNo,
      direction: a.direction,
      amount: a.amount,
      matchedRuleCodes: a.matchedRuleCodes,
      riskScore: a.riskScore,
      status: a.status,
      humanLabel: a.humanLabel || "PENDING",
      analystNote: a.analystNote,
      labeledAt: a.updatedAt,
    })),
  };
}
