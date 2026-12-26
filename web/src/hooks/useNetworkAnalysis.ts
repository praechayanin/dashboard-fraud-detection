"use client";

import { useCallback, useEffect, useState } from "react";
import type { NetworkResponse } from "@/types/fraud";
import { fetchNetwork } from "@/services/fraudApi";

export function useNetworkAnalysis(businessDate: string) {
  const [data, setData] = useState<NetworkResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchNetwork(businessDate);
      setData(res);
      return res;
    } finally {
      setLoading(false);
    }
  }, [businessDate]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, loading, reload };
}
