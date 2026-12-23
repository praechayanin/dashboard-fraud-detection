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

const DEFAULT_TIMEOUT_MS = 15000;

async function fetchJson<T>(
  url: string,
  errorMessage: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal: externalSignal, ...init } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const res = await fetch(url, {
      cache: "no-store",
      ...init,
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(errorMessage);
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("คำขอหมดเวลาหรือถูกยกเลิก กรุณาลองใหม่อีกครั้ง");
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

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

export async function fetchMeta(signal?: AbortSignal): Promise<MetaResponse> {
  return fetchJson(`${API_BASE_URL}/api/meta`, "ไม่สามารถโหลดรายการเงื่อนไขได้", { signal });
}

export async function fetchSummary(
  businessDate = "ALL",
  signal?: AbortSignal
): Promise<SummaryResponse> {
  const query =
    businessDate && businessDate !== "ALL"
      ? `?businessDate=${encodeURIComponent(businessDate)}`
      : "";
  return fetchJson(`${API_BASE_URL}/api/summary${query}`, "ไม่สามารถโหลดข้อมูลสรุปได้", {
    signal,
  });
}

export async function fetchTelemetry(
  businessDate = "ALL",
  signal?: AbortSignal
): Promise<TelemetryResponse> {
  const query =
    businessDate && businessDate !== "ALL"
      ? `?businessDate=${encodeURIComponent(businessDate)}`
      : "";
  return fetchJson(
    `${API_BASE_URL}/api/telemetry${query}`,
    "ไม่สามารถโหลดข้อมูลปริมาณธุรกรรมได้",
    { signal }
  );
}

export async function fetchAlerts(
  params: AlertFilterParams,
  signal?: AbortSignal
): Promise<AlertsResponse> {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== "" && val !== "ALL") {
      query.set(key, String(val));
    }
  });
  return fetchJson(
    `${API_BASE_URL}/api/alerts?${query.toString()}`,
    "ไม่สามารถโหลดรายการแจ้งเตือนได้",
    { signal }
  );
}

export async function claimAlert(id: string, operator: string): Promise<FraudAlert> {
  return fetchJson(
    `${API_BASE_URL}/api/alerts/${encodeURIComponent(id)}/claim`,
    "ไม่สามารถรับเคสได้",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ operator }),
    }
  );
}

export async function updateAlertStatus(
  id: string,
  payload: { status: AlertStatus; analystNote?: string; operator?: string }
): Promise<FraudAlert> {
  return fetchJson(
    `${API_BASE_URL}/api/alerts/${encodeURIComponent(id)}/status`,
    "ไม่สามารถอัปเดตสถานะเคสได้",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
}

export async function toggleSimulator(enabled?: boolean) {
  return fetchJson<{ enabled: boolean; intervalMs: number; connectedClients: number }>(
    `${API_BASE_URL}/api/simulator/toggle`,
    "ไม่สามารถเปลี่ยนสถานะตัวจำลองได้",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(typeof enabled === "boolean" ? { enabled } : {}),
    }
  );
}

export async function triggerSimulatedAlert(riskLevel?: RiskLevel): Promise<FraudAlert> {
  return fetchJson(
    `${API_BASE_URL}/api/simulator/trigger`,
    "ไม่สามารถจำลองการแจ้งเตือนได้",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(riskLevel ? { riskLevel } : {}),
    }
  );
}

export async function fetchNetwork(
  businessDate = "ALL",
  signal?: AbortSignal
): Promise<NetworkResponse> {
  const query =
    businessDate && businessDate !== "ALL"
      ? `?businessDate=${encodeURIComponent(businessDate)}`
      : "";
  return fetchJson(
    `${API_BASE_URL}/api/network${query}`,
    "ไม่สามารถโหลดข้อมูลเครือข่ายบัญชีได้",
    { signal }
  );
}

export async function fetchExecutiveKpi(
  params?: { startDate?: string; endDate?: string },
  signal?: AbortSignal
): Promise<ExecutiveKpiResponse> {
  const query = new URLSearchParams();
  if (params?.startDate) query.set("startDate", params.startDate);
  if (params?.endDate) query.set("endDate", params.endDate);
  const qs = query.toString() ? `?${query.toString()}` : "";
  return fetchJson(
    `${API_BASE_URL}/api/executive${qs}`,
    "ไม่สามารถโหลดข้อมูล KPI ผู้บริหารได้",
    { signal }
  );
}

export async function fetchRulesWithStats(
  businessDate = "ALL",
  signal?: AbortSignal
): Promise<{ rules: RuleWithStats[]; history?: RuleHistoryEntry[]; modelMeta?: ModelMeta }> {
  const query =
    businessDate && businessDate !== "ALL"
      ? `?businessDate=${encodeURIComponent(businessDate)}`
      : "";
  return fetchJson(`${API_BASE_URL}/api/rules${query}`, "ไม่สามารถโหลดข้อมูลกฎตรวจจับได้", {
    signal,
  });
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
  return fetchJson(
    `${API_BASE_URL}/api/rules/${encodeURIComponent(code)}`,
    "ไม่สามารถบันทึกการตั้งค่ากฎได้",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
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
  return fetchJson(`${API_BASE_URL}/api/rules`, "ไม่สามารถเพิ่มกฎใหม่ได้", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function backtestRuleConfig(
  code: string,
  payload: { weight?: number; enabled?: boolean }
): Promise<RuleBacktestResult> {
  return fetchJson(
    `${API_BASE_URL}/api/rules/${encodeURIComponent(code)}/backtest`,
    "ไม่สามารถทดสอบ Backtest ได้",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
}

export async function restoreRuleVersion(historyId: string, modifiedBy: string) {
  return fetchJson(
    `${API_BASE_URL}/api/rules/history/${encodeURIComponent(historyId)}/restore`,
    "ไม่สามารถย้อนเวอร์ชันกฎได้",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modifiedBy }),
    }
  );
}

export async function fetchFeedback(
  businessDate = "ALL",
  signal?: AbortSignal
): Promise<FeedbackResponse> {
  const query =
    businessDate && businessDate !== "ALL"
      ? `?businessDate=${encodeURIComponent(businessDate)}`
      : "";
  return fetchJson(`${API_BASE_URL}/api/feedback${query}`, "ไม่สามารถโหลดข้อมูล Feedback ได้", {
    signal,
  });
}

export async function fetchAlertById(id: string, signal?: AbortSignal): Promise<FraudAlert> {
  return fetchJson(
    `${API_BASE_URL}/api/alerts/${encodeURIComponent(id)}`,
    "ไม่พบรายละเอียดเคสที่ระบุ",
    { signal }
  );
}
