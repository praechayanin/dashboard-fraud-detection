"use client";

import { useCallback, useEffect, useState } from "react";
import type { ExecutiveKpiResponse } from "@/types/fraud";
import { fetchExecutiveKpi } from "@/services/fraudApi";

export function useExecutiveKpi(startDate: string, endDate: string, syncVersion = 0) {
  const [kpi, setKpi] = useState<ExecutiveKpiResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetchExecutiveKpi({ startDate, endDate });
        setKpi(res);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [startDate, endDate]
  );

  useEffect(() => {
    reload(false);
  }, [reload]);

  useEffect(() => {
    if (syncVersion > 0) {
      reload(true);
    }
  }, [syncVersion, reload]);

  return { kpi, loading, reload };
}
