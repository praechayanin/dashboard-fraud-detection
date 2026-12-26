"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  FeedbackResponse,
  ModelMeta,
  RuleHistoryEntry,
  RuleWithStats,
} from "@/types/fraud";
import { fetchFeedback, fetchRulesWithStats } from "@/services/fraudApi";

export function useRuleManagement(businessDate: string) {
  const [rules, setRules] = useState<RuleWithStats[]>([]);
  const [history, setHistory] = useState<RuleHistoryEntry[]>([]);
  const [modelMeta, setModelMeta] = useState<ModelMeta | null>(null);
  const [feedback, setFeedback] = useState<FeedbackResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [rulesRes, fbRes] = await Promise.all([
        fetchRulesWithStats(businessDate),
        fetchFeedback(businessDate),
      ]);
      setRules(rulesRes.rules);
      setHistory(rulesRes.history || []);
      setModelMeta(rulesRes.modelMeta || null);
      setFeedback(fbRes);
      return rulesRes.rules;
    } finally {
      setLoading(false);
    }
  }, [businessDate]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { rules, history, modelMeta, feedback, loading, reload };
}
