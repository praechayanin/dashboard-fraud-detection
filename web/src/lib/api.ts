import type {
  AlertStatus,
  AlertsResponse,
  ExecutiveKpiResponse,
  FeedbackResponse,
  FraudAlert,
  MetaResponse,
  ModelMeta,
  NetworkResponse,
  RiskLevel,
  RuleBacktestResult,
  RuleHistoryEntry,
  RuleWithStats,
  SummaryResponse,
  TelemetryResponse,
} from "@/types/fraud";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export interface AlertFilterParams {
  businessDate?: string;
  detectionModule?: string;
  riskLevel?: string;
  ruleCode?: string;
  minRules?: string | number;
  status?: string;
  channel?: string;
  search?: string;
  sortBy?: "timestamp" | "riskScore" | "amount" | "matchedRuleCount";
  sortOrder?: "asc" | "desc";
  limit?: number;
  offset?: number;
}

export async function fetchMeta(): Promise<MetaResponse> {
  const res = await fetch(`${API_BASE_URL}/api/meta`, { cache: "no-store" });
  if (!res.ok) throw new Error("ไม่สามารถโหลดรายการเงื่อนไขได้");
  return res.json();
}

export async function fetchSummary(businessDate = "ALL"): Promise<SummaryResponse> {
  const query = businessDate && businessDate !== "ALL" ? `?businessDate=${encodeURIComponent(businessDate)}` : "";
  const res = await fetch(`${API_BASE_URL}/api/summary${query}`, { cache: "no-store" });
  if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลสรุปได้");
  return res.json();
}

export async function fetchTelemetry(businessDate = "ALL"): Promise<TelemetryResponse> {
  const query = businessDate && businessDate !== "ALL" ? `?businessDate=${encodeURIComponent(businessDate)}` : "";
  const res = await fetch(`${API_BASE_URL}/api/telemetry${query}`, { cache: "no-store" });
  if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลปริมาณธุรกรรมได้");
  return res.json();
}

export async function fetchAlerts(params: AlertFilterParams): Promise<AlertsResponse> {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== "" && val !== "ALL") {
      query.set(key, String(val));
    }
  });
  const res = await fetch(`${API_BASE_URL}/api/alerts?${query.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("ไม่สามารถโหลดรายการแจ้งเตือนได้");
  return res.json();
}

export async function claimAlert(id: string, operator: string): Promise<FraudAlert> {
  const res = await fetch(`${API_BASE_URL}/api/alerts/${encodeURIComponent(id)}/claim`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ operator }),
  });
  if (!res.ok) throw new Error("ไม่สามารถรับเคสได้");
  return res.json();
}

export async function updateAlertStatus(
  id: string,
  payload: { status: AlertStatus; analystNote?: string; operator?: string }
): Promise<FraudAlert> {
  const res = await fetch(`${API_BASE_URL}/api/alerts/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("ไม่สามารถอัปเดตสถานะเคสได้");
  return res.json();
}

export async function toggleSimulator(enabled?: boolean) {
  const res = await fetch(`${API_BASE_URL}/api/simulator/toggle`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(typeof enabled === "boolean" ? { enabled } : {}),
  });
  if (!res.ok) throw new Error("ไม่สามารถเปลี่ยนสถานะตัวจำลองได้");
  return res.json();
}

export async function triggerSimulatedAlert(riskLevel?: RiskLevel): Promise<FraudAlert> {
  const res = await fetch(`${API_BASE_URL}/api/simulator/trigger`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(riskLevel ? { riskLevel } : {}),
  });
  if (!res.ok) throw new Error("ไม่สามารถจำลองการแจ้งเตือนได้");
  return res.json();
}

export async function fetchNetwork(businessDate = "ALL"): Promise<NetworkResponse> {
  const query = businessDate && businessDate !== "ALL" ? `?businessDate=${encodeURIComponent(businessDate)}` : "";
  const res = await fetch(`${API_BASE_URL}/api/network${query}`, { cache: "no-store" });
  if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลเครือข่ายบัญชีได้");
  return res.json();
}

export async function fetchExecutiveKpi(params?: {
  startDate?: string;
  endDate?: string;
}): Promise<ExecutiveKpiResponse> {
  const query = new URLSearchParams();
  if (params?.startDate) query.set("startDate", params.startDate);
  if (params?.endDate) query.set("endDate", params.endDate);
  const qs = query.toString() ? `?${query.toString()}` : "";
  const res = await fetch(`${API_BASE_URL}/api/executive${qs}`, { cache: "no-store" });
  if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูล KPI ผู้บริหารได้");
  return res.json();
}

export async function fetchRulesWithStats(
  businessDate = "ALL"
): Promise<{ rules: RuleWithStats[]; history?: RuleHistoryEntry[]; modelMeta?: ModelMeta }> {
  const query = businessDate && businessDate !== "ALL" ? `?businessDate=${encodeURIComponent(businessDate)}` : "";
  const res = await fetch(`${API_BASE_URL}/api/rules${query}`, { cache: "no-store" });
  if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลกฎตรวจจับได้");
  return res.json();
}

export async function updateRuleConfig(
  code: string,
  payload: Partial<{
    enabled: boolean;
    thresholdValue: number;
    thresholdUnit: string;
    weight: number;
    shortName: string;
    name: string;
    modifiedBy: string;
  }>
) {
  const res = await fetch(`${API_BASE_URL}/api/rules/${encodeURIComponent(code)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("ไม่สามารถบันทึกการตั้งค่ากฎได้");
  return res.json();
}

export async function createRuleConfig(payload: {
  code: string;
  shortName: string;
  name: string;
  category: string;
  weight: number;
  thresholdValue: number;
  thresholdUnit: string;
  modifiedBy?: string;
}) {
  const res = await fetch(`${API_BASE_URL}/api/rules`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("ไม่สามารถเพิ่มกฎใหม่ได้");
  return res.json();
}

export async function backtestRuleConfig(
  code: string,
  payload: { weight?: number; enabled?: boolean }
): Promise<RuleBacktestResult> {
  const res = await fetch(`${API_BASE_URL}/api/rules/${encodeURIComponent(code)}/backtest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("ไม่สามารถทดสอบ Backtest ได้");
  return res.json();
}

export async function restoreRuleVersion(historyId: string, modifiedBy: string) {
  const res = await fetch(
    `${API_BASE_URL}/api/rules/history/${encodeURIComponent(historyId)}/restore`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modifiedBy }),
    }
  );
  if (!res.ok) throw new Error("ไม่สามารถย้อนเวอร์ชันกฎได้");
  return res.json();
}

export async function fetchFeedback(businessDate = "ALL"): Promise<FeedbackResponse> {
  const query = businessDate && businessDate !== "ALL" ? `?businessDate=${encodeURIComponent(businessDate)}` : "";
  const res = await fetch(`${API_BASE_URL}/api/feedback${query}`, { cache: "no-store" });
  if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูล Feedback ได้");
  return res.json();
}

export async function fetchAlertById(id: string): Promise<FraudAlert> {
  const res = await fetch(`${API_BASE_URL}/api/alerts/${encodeURIComponent(id)}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("ไม่พบรายละเอียดเคสที่ระบุ");
  return res.json();
}
