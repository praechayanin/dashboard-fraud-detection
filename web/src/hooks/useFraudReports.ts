"use client";

import { useCallback, useEffect, useState } from "react";
import type { ExecutiveKpiResponse, RuleWithStats } from "@/types/fraud";
import type { MockReportCatalogItem, UnifiedAuditLogItem } from "@/mocks/reports";
import {
  fetchExecutiveKpi,
  fetchReportsAndAudit,
  fetchRulesWithStats,
} from "@/services/fraudApi";

export function useFraudReports(startDate: string, endDate: string) {
  const [kpi, setKpi] = useState<ExecutiveKpiResponse | null>(null);
  const [rules, setRules] = useState<RuleWithStats[]>([]);
  const [catalog, setCatalog] = useState<MockReportCatalogItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<UnifiedAuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [kpiRes, rulesRes, repRes] = await Promise.all([
        fetchExecutiveKpi({ startDate, endDate }),
        fetchRulesWithStats("ALL"),
        fetchReportsAndAudit(),
      ]);
      setKpi(kpiRes);
      setRules(rulesRes.rules);
      setCatalog(repRes.catalog);
      setAuditLogs(repRes.auditLogs);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { kpi, rules, catalog, auditLogs, loading, reload };
}
