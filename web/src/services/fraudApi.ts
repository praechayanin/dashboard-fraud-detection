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
import {
  createMockAlertsResponse,
  createMockNetwork,
  createMockSummary,
  MOCK_ALERTS,
  MOCK_META,
  MOCK_OPERATORS,
} from "@/mocks/alerts";
import {
  createMockExecutiveKpi,
  createMockReportCatalog,
  extractMockAuditLogs,
  type MockReportCatalogItem,
  type UnifiedAuditLogItem,
} from "@/mocks/reports";
import {
  buildMockFeedback,
  buildMockModelMeta,
  buildMockRulesWithStats,
  computeMockBacktestResult,
  createInitialMockRuleConfigs,
  INITIAL_MOCK_RULE_HISTORY,
  SIMULATED_MODEL_PERFORMANCE,
  type MockRuleConfig,
  type SimulatedModelPerformance,
} from "@/mocks/rules";
import { createMockTelemetry } from "@/mocks/transactions";
import { getLocalDateKey } from "@/lib/format";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

/**
 * Presentation Prototype defaults to pure Frontend Mock Mode ("mock") so the UI
 * runs standalone with zero Backend/DB dependency.
 * Set NEXT_PUBLIC_DATA_SOURCE=api when connecting to the team's real Backend API.
 */
export const DATA_SOURCE: "api" | "mock" =
  process.env.NEXT_PUBLIC_DATA_SOURCE === "api" ? "api" : "mock";

const STATUS_PRIORITY: Record<AlertStatus, number> = {
  OPEN: 0,
  INVESTIGATING: 1,
  FROZEN: 2,
  CONFIRMED_FRAUD: 2,
  RESOLVED_SAFE: 3,
};

// Single-source-of-truth in-memory Mock Store (shared across all 6 views)
let mockAlertsState: FraudAlert[] = MOCK_ALERTS.map((a) => ({
  ...a,
  auditLog: a.auditLog ? [...a.auditLog] : [],
}));
let mockRulesState: MockRuleConfig[] = createInitialMockRuleConfigs();
let mockRuleHistoryState: RuleHistoryEntry[] = [...INITIAL_MOCK_RULE_HISTORY];
let mockSeq = 2001;
let mockSimulatorEnabled = false;

export interface AlertFilterParams {
  businessDate?: string;
  detectionModule?: string;
  riskLevel?: string;
  ruleCode?: string;
  minRules?: string | number;
  status?: string;
  channel?: string;
  search?: string;
  sortBy?: "priority" | "timestamp" | "riskScore" | "amount" | "matchedRuleCount";
  sortOrder?: "asc" | "desc";
  limit?: number;
  offset?: number;
}

export async function fetchMeta(): Promise<MetaResponse> {
  if (DATA_SOURCE === "mock") {
    return {
      ...MOCK_META,
      rules: mockRulesState.map(({ id, code, shortName, name, category, weight }) => ({
        id,
        code,
        shortName,
        name,
        category,
        weight,
      })),
    };
  }
  const res = await fetch(`${API_BASE_URL}/api/meta`, { cache: "no-store" });
  if (!res.ok) throw new Error("ไม่สามารถโหลดรายการเงื่อนไขได้");
  return res.json();
}

export async function fetchSummary(businessDate = "ALL"): Promise<SummaryResponse> {
  if (DATA_SOURCE === "mock") {
    return createMockSummary(businessDate, mockAlertsState, mockSimulatorEnabled);
  }
  const query =
    businessDate && businessDate !== "ALL"
      ? `?businessDate=${encodeURIComponent(businessDate)}`
      : "";
  const res = await fetch(`${API_BASE_URL}/api/summary${query}`, { cache: "no-store" });
  if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลสรุปได้");
  return res.json();
}

export async function fetchTelemetry(businessDate = "ALL"): Promise<TelemetryResponse> {
  if (DATA_SOURCE === "mock") return createMockTelemetry(businessDate);
  const query =
    businessDate && businessDate !== "ALL"
      ? `?businessDate=${encodeURIComponent(businessDate)}`
      : "";
  const res = await fetch(`${API_BASE_URL}/api/telemetry${query}`, { cache: "no-store" });
  if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลปริมาณธุรกรรมได้");
  return res.json();
}

export async function fetchAlerts(params: AlertFilterParams): Promise<AlertsResponse> {
  if (DATA_SOURCE === "mock") {
    let list = [...mockAlertsState];

    if (params.businessDate && params.businessDate !== "ALL") {
      list = list.filter((a) => a.businessDate === params.businessDate);
    }
    if (params.detectionModule && params.detectionModule !== "ALL") {
      list = list.filter((a) => a.detectionModule === params.detectionModule);
    }
    if (params.riskLevel && params.riskLevel !== "ALL") {
      const levels = params.riskLevel.split(",").map((s) => s.trim().toUpperCase());
      list = list.filter((a) => levels.includes(a.riskLevel));
    }
    if (params.ruleCode && params.ruleCode !== "ALL") {
      const code = params.ruleCode.trim().toUpperCase();
      list = list.filter((a) => a.matchedRuleCodes.includes(code));
    }
    if (params.minRules !== undefined && params.minRules !== "" && !Number.isNaN(Number(params.minRules))) {
      list = list.filter((a) => a.matchedRuleCount >= Number(params.minRules));
    }
    if (params.status && params.status !== "ALL") {
      list = list.filter((a) => a.status === params.status);
    }
    if (params.channel && params.channel !== "ALL") {
      list = list.filter((a) => a.channel === params.channel);
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      list = list.filter(
        (a) =>
          a.id.toLowerCase().includes(q) ||
          a.txId.toLowerCase().includes(q) ||
          a.accountNo.toLowerCase().includes(q) ||
          a.accountName.toLowerCase().includes(q) ||
          a.branch.toLowerCase().includes(q) ||
          a.province.toLowerCase().includes(q) ||
          a.counterpartyName.toLowerCase().includes(q) ||
          a.counterpartyAccount.toLowerCase().includes(q) ||
          a.matchedRuleCodes.some((c) => c.toLowerCase().includes(q))
      );
    }

    const sortBy = params.sortBy || "priority";
    const sortOrder = params.sortOrder || "desc";
    list.sort((a, b) => {
      if (sortBy === "priority") {
        const sDiff = (STATUS_PRIORITY[a.status] ?? 9) - (STATUS_PRIORITY[b.status] ?? 9);
        if (sDiff !== 0) return sortOrder === "asc" ? -sDiff : sDiff;
        const rDiff = b.riskScore - a.riskScore;
        if (rDiff !== 0) return sortOrder === "asc" ? -rDiff : rDiff;
        const wDiff = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
        return sortOrder === "asc" ? -wDiff : wDiff;
      }
      let cmp = 0;
      if (sortBy === "amount") cmp = a.amount - b.amount;
      else if (sortBy === "riskScore") cmp = a.riskScore - b.riskScore;
      else if (sortBy === "matchedRuleCount") cmp = a.matchedRuleCount - b.matchedRuleCount;
      else cmp = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
      return sortOrder === "asc" ? cmp : -cmp;
    });

    const total = list.length;
    const limit = Math.min(Math.max(Number(params.limit) || 20, 1), 200);
    const offset = Math.max(Number(params.offset) || 0, 0);
    return createMockAlertsResponse(list.slice(offset, offset + limit), total, limit, offset);
  }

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

/**
 * Fetch ALL alerts matching the given filters in batches of 200 (separate from table pagination).
 * Used by CSV Export so large filtered sets are never silently truncated at 200 rows.
 */
export async function fetchAllFilteredAlerts(
  params: Omit<AlertFilterParams, "limit" | "offset">
): Promise<{ items: FraudAlert[]; total: number; complete: boolean }> {
  const BATCH_SIZE = 200;
  const MAX_BATCHES = 100; // safety guard up to 20,000 rows
  const collected: FraudAlert[] = [];
  let offset = 0;
  let total = 0;

  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    const res = await fetchAlerts({
      ...params,
      limit: BATCH_SIZE,
      offset,
    });
    total = res.total;
    if (res.items.length === 0) break;
    collected.push(...res.items);
    offset += res.items.length;
    if (collected.length >= total) break;
  }

  return {
    items: collected,
    total,
    complete: collected.length >= total,
  };
}

export async function claimAlert(id: string, operator: string): Promise<FraudAlert> {
  if (DATA_SOURCE === "mock") {
    const found = mockAlertsState.find((a) => a.id === id);
    if (!found) throw new Error("ไม่พบเคสที่ระบุ");
    const nowIso = new Date().toISOString();
    const nextStatus: AlertStatus = found.status === "OPEN" ? "INVESTIGATING" : found.status;
    const updated: FraudAlert = {
      ...found,
      assignedTo: operator,
      status: nextStatus,
      updatedAt: nowIso,
      auditLog: [
        {
          timestamp: nowIso,
          operator,
          action: "รับเคส / มอบหมายผู้รับผิดชอบ (จำลอง)",
          fromStatus: found.status,
          toStatus: nextStatus,
          note: `มอบหมายเคสให้ ${operator} ตรวจสอบ (Demo Simulation)`,
        },
        ...(found.auditLog || []),
      ],
    };
    mockAlertsState = mockAlertsState.map((a) => (a.id === id ? updated : a));
    return updated;
  }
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
  if (DATA_SOURCE === "mock") {
    const found = mockAlertsState.find((a) => a.id === id);
    if (!found) throw new Error("ไม่พบเคสที่ระบุ");
    const nowIso = new Date().toISOString();
    const op = payload.operator || found.assignedTo || MOCK_OPERATORS[0];
    const humanLabel =
      payload.status === "FROZEN" || payload.status === "CONFIRMED_FRAUD"
        ? "TRUE_POSITIVE"
        : payload.status === "RESOLVED_SAFE"
          ? "FALSE_POSITIVE"
          : "PENDING";

    const actionLabels: Record<AlertStatus, string> = {
      OPEN: "เปิดเคสใหม่ (จำลอง)",
      INVESTIGATING: "ส่งต่อตรวจสอบ (จำลอง)",
      FROZEN: "จำลองอายัดบัญชีชั่วคราว (Demo Simulation)",
      CONFIRMED_FRAUD: "ยืนยันทุจริต / เข้าเงื่อนไข (จำลอง)",
      RESOLVED_SAFE: "ยืนยันรายการปกติ (จำลอง)",
    };

    const updated: FraudAlert = {
      ...found,
      status: payload.status,
      humanLabel,
      analystNote: payload.analystNote !== undefined ? payload.analystNote.trim() : found.analystNote,
      assignedTo: op,
      updatedAt: nowIso,
      auditLog: [
        {
          timestamp: nowIso,
          operator: op,
          action: actionLabels[payload.status],
          fromStatus: found.status,
          toStatus: payload.status,
          note: payload.analystNote?.trim() || "-",
        },
        ...(found.auditLog || []),
      ],
    };
    mockAlertsState = mockAlertsState.map((a) => (a.id === id ? updated : a));
    return updated;
  }
  const res = await fetch(`${API_BASE_URL}/api/alerts/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("ไม่สามารถอัปเดตสถานะเคสได้");
  return res.json();
}

export async function toggleSimulator(enabled?: boolean) {
  if (DATA_SOURCE === "mock") {
    mockSimulatorEnabled =
      typeof enabled === "boolean" ? enabled : !mockSimulatorEnabled;
    return { enabled: mockSimulatorEnabled, intervalMs: 5000, connectedClients: 0 };
  }
  const res = await fetch(`${API_BASE_URL}/api/simulator/toggle`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(typeof enabled === "boolean" ? { enabled } : {}),
  });
  if (!res.ok) throw new Error("ไม่สามารถเปลี่ยนสถานะตัวจำลองได้");
  return res.json();
}

export async function triggerSimulatedAlert(riskLevel?: RiskLevel): Promise<FraudAlert> {
  if (DATA_SOURCE === "mock") {
    const now = new Date();
    const today = getLocalDateKey(now);
    const template = mockAlertsState[0] || MOCK_ALERTS[0];
    const id = `ALR-${today.replace(/-/g, "")}-${String(mockSeq++).padStart(4, "0")}`;
    const created: FraudAlert = {
      ...template,
      id,
      txId: `DTX-${Date.now().toString().slice(-7)}`,
      businessDate: today,
      timestamp: now.toISOString(),
      updatedAt: now.toISOString(),
      status: "OPEN",
      humanLabel: "PENDING",
      assignedTo: null,
      riskLevel: riskLevel || "CRITICAL",
      riskScore: riskLevel === "HIGH" ? 72 : 91,
      analystNote: "",
      auditLog: [
        {
          timestamp: now.toISOString(),
          operator: "SYSTEM (Demo Simulator)",
          action: "จำลองเคสแจ้งเตือนใหม่เพื่อการนำเสนอ",
          fromStatus: null,
          toStatus: "OPEN",
          note: "สร้างเคสจำลองจากปุ่ม Demo",
        },
      ],
    };
    mockAlertsState = [created, ...mockAlertsState];
    return created;
  }
  const res = await fetch(`${API_BASE_URL}/api/simulator/trigger`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(riskLevel ? { riskLevel } : {}),
  });
  if (!res.ok) throw new Error("ไม่สามารถจำลองการแจ้งเตือนได้");
  return res.json();
}

export async function fetchNetwork(businessDate = "ALL"): Promise<NetworkResponse> {
  if (DATA_SOURCE === "mock") return createMockNetwork(businessDate, mockAlertsState);
  const query =
    businessDate && businessDate !== "ALL"
      ? `?businessDate=${encodeURIComponent(businessDate)}`
      : "";
  const res = await fetch(`${API_BASE_URL}/api/network${query}`, { cache: "no-store" });
  if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลเครือข่ายบัญชีได้");
  return res.json();
}

export async function fetchExecutiveKpi(params?: {
  startDate?: string;
  endDate?: string;
}): Promise<ExecutiveKpiResponse> {
  if (DATA_SOURCE === "mock") return createMockExecutiveKpi(mockAlertsState, params);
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
): Promise<{
  rules: RuleWithStats[];
  history?: RuleHistoryEntry[];
  modelMeta?: ModelMeta;
  simulatedModelPerformance?: SimulatedModelPerformance;
}> {
  if (DATA_SOURCE === "mock") {
    return {
      rules: buildMockRulesWithStats(mockRulesState, mockAlertsState, businessDate),
      history: mockRuleHistoryState,
      modelMeta: buildMockModelMeta(mockRulesState),
      simulatedModelPerformance: SIMULATED_MODEL_PERFORMANCE,
    };
  }
  const query =
    businessDate && businessDate !== "ALL"
      ? `?businessDate=${encodeURIComponent(businessDate)}`
      : "";
  const res = await fetch(`${API_BASE_URL}/api/rules${query}`, { cache: "no-store" });
  if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลกฎตรวจจับได้");
  const data = await res.json();
  return { ...data, simulatedModelPerformance: SIMULATED_MODEL_PERFORMANCE };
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
  if (DATA_SOURCE === "mock") {
    const existing = mockRulesState.find((r) => r.code === code);
    if (!existing) throw new Error("ไม่พบกฎที่ระบุ");
    const nowIso = new Date().toISOString();
    const before = {
      enabled: existing.enabled,
      thresholdValue: existing.thresholdValue,
      thresholdUnit: existing.thresholdUnit,
      weight: existing.weight,
    };
    const updated: MockRuleConfig = {
      ...existing,
      ...(payload.shortName !== undefined ? { shortName: payload.shortName } : {}),
      ...(payload.name !== undefined ? { name: payload.name } : {}),
      ...(payload.weight !== undefined ? { weight: Number(payload.weight) } : {}),
      ...(typeof payload.enabled === "boolean" ? { enabled: payload.enabled } : {}),
      ...(payload.thresholdValue !== undefined
        ? { thresholdValue: Number(payload.thresholdValue) }
        : {}),
      ...(payload.thresholdUnit !== undefined ? { thresholdUnit: payload.thresholdUnit } : {}),
      modifiedBy: payload.modifiedBy || MOCK_OPERATORS[0],
      lastModified: nowIso,
    };
    mockRulesState = mockRulesState.map((r) => (r.code === code ? updated : r));
    mockRuleHistoryState = [
      {
        id: `RH-${Date.now()}`,
        code: updated.code,
        shortName: updated.shortName,
        action: "UPDATE" as const,
        modifiedBy: updated.modifiedBy,
        modifiedAt: nowIso,
        before,
        after: {
          enabled: updated.enabled,
          thresholdValue: updated.thresholdValue,
          thresholdUnit: updated.thresholdUnit,
          weight: updated.weight,
        },
      },
      ...mockRuleHistoryState,
    ].slice(0, 50);
    return updated;
  }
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
  if (DATA_SOURCE === "mock") {
    const nowIso = new Date().toISOString();
    const created: MockRuleConfig = {
      id: mockRulesState.length + 1,
      code: payload.code.trim().toUpperCase(),
      shortName: payload.shortName,
      name: payload.name,
      category: payload.category || "Custom Rule",
      weight: Number(payload.weight) || 15,
      enabled: true,
      thresholdValue: Number(payload.thresholdValue) || 1,
      thresholdUnit: payload.thresholdUnit || "ครั้ง",
      modifiedBy: payload.modifiedBy || MOCK_OPERATORS[0],
      lastModified: nowIso,
    };
    mockRulesState = [...mockRulesState, created];
    mockRuleHistoryState = [
      {
        id: `RH-${Date.now()}`,
        code: created.code,
        shortName: created.shortName,
        action: "CREATE" as const,
        modifiedBy: created.modifiedBy,
        modifiedAt: nowIso,
        before: null,
        after: {
          enabled: created.enabled,
          thresholdValue: created.thresholdValue,
          thresholdUnit: created.thresholdUnit,
          weight: created.weight,
        },
      },
      ...mockRuleHistoryState,
    ];
    return created;
  }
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
  payload: { weight?: number; enabled?: boolean; thresholdValue?: number }
): Promise<RuleBacktestResult> {
  if (DATA_SOURCE === "mock") {
    return computeMockBacktestResult(mockRulesState, mockAlertsState, code, payload);
  }
  const res = await fetch(`${API_BASE_URL}/api/rules/${encodeURIComponent(code)}/backtest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("ไม่สามารถทดสอบ Backtest ได้");
  return res.json();
}

export async function restoreRuleVersion(historyId: string, modifiedBy: string) {
  if (DATA_SOURCE === "mock") {
    const entry = mockRuleHistoryState.find((h) => h.id === historyId);
    if (!entry || !entry.before) throw new Error("ไม่พบประวัติเวอร์ชันที่ต้องการย้อนกลับ");
    return updateRuleConfig(entry.code, {
      enabled: entry.before.enabled,
      thresholdValue: entry.before.thresholdValue,
      thresholdUnit: entry.before.thresholdUnit,
      weight: entry.before.weight,
      modifiedBy,
    });
  }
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
  if (DATA_SOURCE === "mock") return buildMockFeedback(mockAlertsState, businessDate);
  const query =
    businessDate && businessDate !== "ALL"
      ? `?businessDate=${encodeURIComponent(businessDate)}`
      : "";
  const res = await fetch(`${API_BASE_URL}/api/feedback${query}`, { cache: "no-store" });
  if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูล Feedback ได้");
  return res.json();
}

export async function fetchAlertById(id: string): Promise<FraudAlert> {
  if (DATA_SOURCE === "mock") {
    const found = mockAlertsState.find((a) => a.id === id);
    if (!found) throw new Error("ไม่พบรายละเอียดเคสที่ระบุ");
    return found;
  }
  const res = await fetch(`${API_BASE_URL}/api/alerts/${encodeURIComponent(id)}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("ไม่พบรายละเอียดเคสที่ระบุ");
  return res.json();
}

export async function fetchReportsAndAudit(): Promise<{
  catalog: MockReportCatalogItem[];
  auditLogs: UnifiedAuditLogItem[];
}> {
  if (DATA_SOURCE === "api") {
    const [alertsRes, rulesRes] = await Promise.all([
      fetchAlerts({ limit: 200, offset: 0, sortBy: "timestamp", sortOrder: "desc" }),
      fetchRulesWithStats("ALL"),
    ]);
    return {
      catalog: createMockReportCatalog(),
      auditLogs: extractMockAuditLogs(alertsRes.items, rulesRes.history || []),
    };
  }
  return {
    catalog: createMockReportCatalog(),
    auditLogs: extractMockAuditLogs(mockAlertsState, mockRuleHistoryState),
  };
}

export interface AlertStreamHandlers {
  onConnected?: (simulatorEnabled: boolean) => void;
  onSimulatorStatus?: (enabled: boolean) => void;
  onAlertNew?: (alert: FraudAlert) => void;
  onAlertUpdated?: (alert: FraudAlert) => void;
  onError?: () => void;
}

export function subscribeAlertStream(handlers: AlertStreamHandlers): () => void {
  if (DATA_SOURCE === "mock" || typeof EventSource === "undefined") {
    handlers.onConnected?.(mockSimulatorEnabled);
    return () => {};
  }

  const es = new EventSource(`${API_BASE_URL}/api/alerts/stream`);
  es.addEventListener("connected", (evt) => {
    try {
      const parsed = JSON.parse((evt as MessageEvent).data);
      handlers.onConnected?.(Boolean(parsed?.simulator?.enabled));
    } catch {
      handlers.onConnected?.(true);
    }
  });
  es.addEventListener("simulator:status", (evt) => {
    try {
      const parsed = JSON.parse((evt as MessageEvent).data);
      handlers.onSimulatorStatus?.(Boolean(parsed.enabled));
    } catch {
      // ignore
    }
  });
  es.addEventListener("alert:new", (evt) => {
    try {
      handlers.onAlertNew?.(JSON.parse((evt as MessageEvent).data) as FraudAlert);
    } catch {
      // ignore
    }
  });
  es.addEventListener("alert:updated", (evt) => {
    try {
      handlers.onAlertUpdated?.(JSON.parse((evt as MessageEvent).data) as FraudAlert);
    } catch {
      // ignore
    }
  });
  es.onerror = () => handlers.onError?.();
  return () => es.close();
}
