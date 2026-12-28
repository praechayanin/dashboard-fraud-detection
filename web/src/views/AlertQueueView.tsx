"use client";

import type {
  AlertStatus,
  FraudAlert,
  RiskLevel,
  SummaryResponse,
  TelemetryResponse,
} from "@/types/fraud";
import type { OperatorProfile, TableDensity } from "@/types/ui";
import { AlertQueueTable } from "@/components/AlertQueueTable";
import { KpiAndRuleFilterStrip } from "@/components/KpiAndRuleFilterStrip";
import { TrafficFunnelPanel } from "@/components/TrafficFunnelPanel";

interface AlertQueueViewProps {
  focusMode: boolean;
  showTrafficPanel: boolean;
  showRuleMatrixBar: boolean;
  telemetry: TelemetryResponse | null;
  summary: SummaryResponse | null;
  alerts: FraudAlert[];
  total: number;
  loading: boolean;
  pendingCount: number;
  onFlushPending: () => void;
  newIds: Record<string, boolean>;
  currentOperator: OperatorProfile;
  density: TableDensity;
  moduleFilter: string;
  onChangeModuleFilter: (val: string) => void;
  ruleCodeFilter: string;
  onChangeRuleCodeFilter: (val: string) => void;
  riskFilter: "ALL" | RiskLevel;
  onChangeRiskFilter: (risk: "ALL" | RiskLevel) => void;
  searchText: string;
  onChangeSearchText: (val: string) => void;
  minRulesFilter: string;
  onChangeMinRulesFilter: (val: string) => void;
  statusFilter: string;
  onChangeStatusFilter: (val: string) => void;
  channelFilter: string;
  onChangeChannelFilter: (val: string) => void;
  sortBy: "priority" | "timestamp" | "matchedRuleCount" | "riskScore" | "amount";
  onChangeSortBy: (
    val: "priority" | "timestamp" | "matchedRuleCount" | "riskScore" | "amount"
  ) => void;
  sortOrder: "desc" | "asc";
  onToggleSortOrder: () => void;
  activeFilterCount: number;
  onResetFilters: () => void;
  onSelectAlert: (alert: FraudAlert, list?: FraudAlert[]) => void;
  onClaimAlert: (id: string) => void;
  onQuickTriage: (
    e: React.MouseEvent,
    alert: FraudAlert,
    nextStatus: AlertStatus,
    defaultNote: string
  ) => void;
  onBulkAction: (ids: string[], action: "CLAIM" | AlertStatus, reason?: string) => Promise<void>;
  page: number;
  pageSize: 12 | 30 | "ALL";
  onChangePage: (nextPage: number) => void;
  onChangePageSize: (size: 12 | 30 | "ALL") => void;
}

export function AlertQueueView({
  focusMode,
  showTrafficPanel,
  showRuleMatrixBar,
  telemetry,
  summary,
  alerts,
  total,
  loading,
  pendingCount,
  onFlushPending,
  newIds,
  currentOperator,
  density,
  moduleFilter,
  onChangeModuleFilter,
  ruleCodeFilter,
  onChangeRuleCodeFilter,
  riskFilter,
  onChangeRiskFilter,
  searchText,
  onChangeSearchText,
  minRulesFilter,
  onChangeMinRulesFilter,
  statusFilter,
  onChangeStatusFilter,
  channelFilter,
  onChangeChannelFilter,
  sortBy,
  onChangeSortBy,
  sortOrder,
  onToggleSortOrder,
  activeFilterCount,
  onResetFilters,
  onSelectAlert,
  onClaimAlert,
  onQuickTriage,
  onBulkAction,
  page,
  pageSize,
  onChangePage,
  onChangePageSize,
}: AlertQueueViewProps) {
  return (
    <>
      {!focusMode && showTrafficPanel && <TrafficFunnelPanel telemetry={telemetry} />}

      {!focusMode && (
        <KpiAndRuleFilterStrip
          summary={summary}
          statusFilter={statusFilter}
          onChangeStatusFilter={onChangeStatusFilter}
          showRuleMatrixBar={showRuleMatrixBar}
          moduleFilter={moduleFilter}
          onChangeModuleFilter={onChangeModuleFilter}
          ruleCodeFilter={ruleCodeFilter}
          onChangeRuleCodeFilter={onChangeRuleCodeFilter}
        />
      )}

      <AlertQueueTable
        alerts={alerts}
        total={total}
        loading={loading}
        summary={summary}
        pendingCount={pendingCount}
        onFlushPending={onFlushPending}
        newIds={newIds}
        currentOperator={currentOperator}
        density={density}
        riskFilter={riskFilter}
        onChangeRiskFilter={onChangeRiskFilter}
        searchText={searchText}
        onChangeSearchText={onChangeSearchText}
        minRulesFilter={minRulesFilter}
        onChangeMinRulesFilter={onChangeMinRulesFilter}
        statusFilter={statusFilter}
        onChangeStatusFilter={onChangeStatusFilter}
        channelFilter={channelFilter}
        onChangeChannelFilter={onChangeChannelFilter}
        sortBy={sortBy}
        onChangeSortBy={onChangeSortBy}
        sortOrder={sortOrder}
        onToggleSortOrder={onToggleSortOrder}
        activeFilterCount={activeFilterCount}
        onResetFilters={onResetFilters}
        onSelectAlert={onSelectAlert}
        onClaimAlert={onClaimAlert}
        onQuickTriage={onQuickTriage}
        onBulkAction={onBulkAction}
        page={page}
        pageSize={pageSize}
        onChangePage={onChangePage}
        onChangePageSize={onChangePageSize}
      />
    </>
  );
}
