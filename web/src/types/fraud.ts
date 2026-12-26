export type RiskLevel = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

export type AlertStatus =
  | "OPEN"
  | "INVESTIGATING"
  | "FROZEN"
  | "CONFIRMED_FRAUD"
  | "RESOLVED_SAFE";

export interface MuleRuleMeta {
  id: number;
  code: string;
  shortName: string;
  name: string;
  category: string;
  weight: number;
}

export interface TriggeredRule extends MuleRuleMeta {
  detail: string;
}

export interface AuditLogEntry {
  timestamp: string;
  operator: string;
  action: string;
  fromStatus: AlertStatus | null;
  toStatus: AlertStatus;
  note: string;
}

export interface KycProfile {
  occupation: string;
  phone: string;
  nationalIdMasked: string;
  kycRiskRating: string;
  monthlyDeclaredIncome: string;
  accountAgeDays: number;
  branch: string;
  province: string;
}

export interface HistoryDayPoint {
  date: string;
  dayLabel: string;
  totalAmount: number;
  txCount: number;
  isAnomaly: boolean;
}

export interface RecentTxRow {
  txId: string;
  timestamp: string;
  direction: "DEPOSIT" | "WITHDRAW";
  amount: number;
  counterparty: string;
  channel: string;
  isSuspicious: boolean;
}

export interface FraudAlert {
  id: string;
  txId: string;
  businessDate: string;
  timestamp: string;
  direction?: "DEPOSIT" | "WITHDRAW";
  detectionModule?: string;
  detectionModuleLabel?: string;
  humanLabel?: "TRUE_POSITIVE" | "FALSE_POSITIVE" | "PENDING";
  metadata?: Record<string, string | number>;
  accountNo: string;
  accountName: string;
  accountType: string;
  accountAgeDays: number;
  branch: string;
  province: string;
  counterpartyAccount: string;
  counterpartyBank: string;
  counterpartyName: string;
  kyc?: KycProfile;
  history30d?: HistoryDayPoint[];
  recentTransactions?: RecentTxRow[];
  amount: number;
  avgMonthlyAmount: number;
  txCountInWindow: number;
  remainingBalance: number | null;
  normalBehavior: string;
  todayBehavior: string;
  channel: string;
  deviceInfo: string;
  ipLocation: string;
  matchedRuleCount: number;
  totalRuleCount: number;
  matchedRuleCodes: string[];
  primaryRuleCode: string;
  primaryRuleLabel: string;
  riskScore: number;
  riskLevel: RiskLevel;
  status: AlertStatus;
  triggeredRules: TriggeredRule[];
  analystNote: string;
  source?: string;
  assignedTo?: string | null;
  auditLog?: AuditLogEntry[];
  updatedAt: string;
}

export interface AlertsResponse {
  items: FraudAlert[];
  total: number;
  limit: number;
  offset: number;
}

export interface SummaryResponse {
  businessDate: string;
  availableDates: Array<{ date: string; count: number }>;
  totalAlerts: number;
  openCount: number;
  investigatingCount: number;
  frozenCount: number;
  confirmedFraudCount: number;
  resolvedSafeCount: number;
  riskBreakdown: Record<RiskLevel, number>;
  totalAtRiskAmount: number;
  byRule: Array<{
    id: number;
    code: string;
    shortName: string;
    name: string;
    category: string;
    count: number;
  }>;
  byModule?: Array<{
    code: string;
    label: string;
    count: number;
  }>;
  simulator: {
    enabled: boolean;
    intervalMs: number;
    connectedClients: number;
  };
  generatedAt: string;
}

export interface MetaResponse {
  rules: MuleRuleMeta[];
  channels: string[];
  riskLevels: RiskLevel[];
  statuses: AlertStatus[];
}

export interface HourlyTelemetryPoint {
  hour: number;
  label: string;
  txCount: number;
  ruleHits: number;
  alertCount: number;
  isFuture: boolean;
  isCurrent: boolean;
}

export interface DailyTelemetryPoint {
  date: string;
  label: string;
  shortLabel: string;
  txCount: number;
  ruleHits: number;
  alertCount: number;
  isToday: boolean;
  isWeekend: boolean;
}

export interface TelemetryResponse {
  businessDate: string;
  isToday: boolean;
  currentHour: number;
  totalScannedTx: number;
  projectedDailyTotal: number;
  liveTps: number;
  peakStatus: "PEAK" | "NORMAL" | "LOW";
  totalRuleHits: number;
  uniqueAccountsFlagged: number;
  filterReductionPct: number;
  hours: HourlyTelemetryPoint[];
  weekly?: DailyTelemetryPoint[];
  monthly?: DailyTelemetryPoint[];
  generatedAt: string;
}

export interface NetworkAccountNode {
  alertId: string;
  accountNo: string;
  accountName: string;
  branch: string;
  channel?: string;
  timestamp?: string;
  amount: number;
  direction?: "DEPOSIT" | "WITHDRAW";
  riskScore: number;
  riskLevel: RiskLevel;
  status: AlertStatus;
  matchedRuleCodes: string[];
  upstreamSource?: {
    label: string;
    accountNo: string;
    bank: string;
    amount: number;
  };
}

export interface NetworkCashoutNode {
  id: string;
  label: string;
  accountNo: string;
  bank: string;
  amount: number;
}

export interface NetworkCluster {
  clusterId: string;
  hubAccount: string;
  hubName: string;
  hubBank: string;
  linkedAccountCount: number;
  totalAmount: number;
  atRiskAmount?: number;
  maxRiskScore: number;
  frozenCount: number;
  openCount: number;
  cashoutDestinations?: NetworkCashoutNode[];
  accounts: NetworkAccountNode[];
}

export interface NetworkResponse {
  businessDate: string;
  totalClusters: number;
  totalLinkedAccounts: number;
  totalClusterAmount: number;
  totalClusterAtRiskAmount?: number;
  clusters: NetworkCluster[];
}

export interface ExecutiveRecentAlert {
  id: string;
  businessDate: string;
  timestamp: string;
  accountNo: string;
  accountName: string;
  branch: string;
  amount: number;
  riskScore: number;
  riskLevel: RiskLevel;
  status: AlertStatus;
  primaryRuleLabel: string;
  todayBehavior: string;
  matchedRuleCount: number;
}

export interface ExecutiveKpiResponse {
  startDate?: string | null;
  endDate?: string | null;
  totalAlerts: number;
  closedCount: number;
  openCount: number;
  investigatingCount?: number;
  frozenCount?: number;
  confirmedFraudCount?: number;
  resolvedSafeCount?: number;
  amountSaved: number;
  totalAtRisk: number;
  truePositiveCount: number;
  falsePositiveCount: number;
  pendingLabelCount?: number;
  labelSource?: string;
  precisionRate: number;
  falsePositiveRate: number;
  avgResolutionMins: number;
  periodComparison?: {
    currentDate: string;
    previousDate: string;
    alertsDeltaPct: number | null;
    fraudDeltaPct: number | null;
    savedDeltaPct: number | null;
  } | null;
  dailyTrend: Array<{
    date: string;
    total: number;
    fraudOrFrozen: number;
    safe: number;
    closedCount?: number;
    openCount?: number;
    amountSaved: number;
  }>;
  channelBreakdown?: Array<{
    channel: string;
    count: number;
    amount: number;
  }>;
  riskBreakdown?: Record<RiskLevel, number>;
  recentCriticalAlerts?: ExecutiveRecentAlert[];
  operatorStats: Array<{
    operator: string;
    handled: number;
    confirmedFraud: number;
    frozen: number;
    safe: number;
    amountSaved: number;
  }>;
  topBranches: Array<{
    branch: string;
    province: string;
    count: number;
    amount: number;
  }>;
  generatedAt: string;
}

export interface RuleWithStats extends MuleRuleMeta {
  enabled: boolean;
  thresholdValue: number;
  thresholdUnit: string;
  modifiedBy?: string;
  lastModified?: string | null;
  hitCount: number;
  tpCount: number;
  fpCount: number;
  precisionPct: number | null;
}

export interface RuleHistoryEntry {
  id: string;
  code: string;
  shortName: string;
  action: "CREATE" | "UPDATE" | "RESTORE";
  modifiedBy: string;
  modifiedAt: string;
  before: {
    enabled: boolean;
    thresholdValue: number;
    thresholdUnit: string;
    weight: number;
  } | null;
  after: {
    enabled: boolean;
    thresholdValue: number;
    thresholdUnit: string;
    weight: number;
  };
}

export interface ModelMeta {
  version: string;
  status: string;
  activeRulesCount: number;
  totalRulesCount: number;
  driftStatus: string;
  mlStatus?: string;
  mlModelName?: string;
  mlNote?: string;
}

export interface RuleBacktestResult {
  code: string;
  shortName: string;
  evaluatedAlertsCount: number;
  affectedAlertsCount: number;
  rawTxBacktest?: {
    rawTxEvaluated: number;
    beforeRawHits: number;
    afterRawHits: number;
  };
  before: {
    weight: number;
    enabled: boolean;
    thresholdValue?: number;
    criticalCount: number;
    highCount: number;
    avgRiskScore: number;
  };
  after: {
    weight: number;
    enabled: boolean;
    thresholdValue?: number;
    criticalCount: number;
    highCount: number;
    avgRiskScore: number;
  };
  note: string;
}

export interface FeedbackResponse {
  businessDate: string;
  totalLabeled: number;
  truePositiveCount: number;
  falsePositiveCount: number;
  items: Array<{
    alertId: string;
    txId: string;
    businessDate: string;
    accountNo: string;
    direction?: string;
    amount: number;
    matchedRuleCodes: string[];
    riskScore: number;
    status: AlertStatus;
    humanLabel: string;
    analystNote: string;
    labeledAt: string;
  }>;
}
