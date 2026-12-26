"use client";

import { useCallback, useEffect, useState } from "react";
import type { FraudAlert } from "@/types/fraud";
import { fetchAlerts } from "@/services/fraudApi";

export function useTransactionMonitoring({
  businessDate,
  channelFilter,
  search,
  sortBy,
  syncVersion = 0,
}: {
  businessDate: string;
  channelFilter: string;
  search: string;
  sortBy: "timestamp" | "amount" | "riskScore";
  syncVersion?: number;
}) {
  const [items, setItems] = useState<FraudAlert[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetchAlerts({
          businessDate,
          channel: channelFilter,
          search: search.trim(),
          sortBy,
          sortOrder: "desc",
          limit: 120,
          offset: 0,
        });
        setItems(res.items);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [businessDate, channelFilter, search, sortBy]
  );

  useEffect(() => {
    reload(false);
  }, [reload]);

  useEffect(() => {
    if (syncVersion > 0) reload(true);
  }, [syncVersion, reload]);

  return { items, loading, reload };
}
