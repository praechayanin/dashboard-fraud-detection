import {
  DETECTION_MODULES,
  formatLocalDateKey,
  generateAlert,
  generateSeedAlerts,
  MULE_RULES,
  scoreToRiskLevel,
} from "../data/baacGenerator.js";

const MAX_STORED_ALERTS = 500;
const VALID_STATUSES = ["OPEN", "INVESTIGATING", "FROZEN", "RESOLVED_SAFE", "CONFIRMED_FRAUD"];

class AlertStore {
  constructor() {
    this.rules = MULE_RULES.map((r) => ({
      ...r,
      modifiedBy: "SYSTEM (Default)",
      lastModified: new Date().toISOString(),
    }));
    this.ruleHistory = [];
    this.modules = [...DETECTION_MODULES];
    this.alerts = generateSeedAlerts();
    this.sseClients = new Set();
    this.simulatorEnabled = true;
    this.simulatorIntervalMs = 5000;
    this.timer = null;
    this.ingestSeq = 9001;
    this.startSimulator();
  }

  getRulesMap() {
    return Object.fromEntries(this.rules.map((r) => [r.code, r]));
  }

  registerRule({
    code,
    shortName,
    name,
    category = "Custom Rule",
    weight = 15,
    enabled = true,
    thresholdValue = 1,
    thresholdUnit = "ครั้ง",
    modifiedBy = "SYSTEM",
  }) {
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!cleanCode) return null;
    const nowIso = new Date().toISOString();
    const existing = this.rules.find((r) => r.code === cleanCode);
    if (existing) {
      const before = {
        enabled: existing.enabled !== false,
        thresholdValue: existing.thresholdValue ?? 1,
        thresholdUnit: existing.thresholdUnit ?? "ครั้ง",
        weight: existing.weight,
      };
      if (shortName !== undefined) existing.shortName = shortName;
      if (name !== undefined) existing.name = name;
      if (category !== undefined) existing.category = category;
      if (weight !== undefined) existing.weight = Number(weight);
      if (typeof enabled === "boolean") existing.enabled = enabled;
      if (thresholdValue !== undefined) existing.thresholdValue = Number(thresholdValue);
      if (thresholdUnit !== undefined) existing.thresholdUnit = thresholdUnit;
      existing.modifiedBy = modifiedBy;
      existing.lastModified = nowIso;

      const after = {
        enabled: existing.enabled !== false,
        thresholdValue: existing.thresholdValue ?? 1,
        thresholdUnit: existing.thresholdUnit ?? "ครั้ง",
        weight: existing.weight,
      };
      this.ruleHistory.unshift({
        id: `RH-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        code: existing.code,
        shortName: existing.shortName,
        action: "UPDATE",
        modifiedBy,
        modifiedAt: nowIso,
        before,
        after,
      });
      if (this.ruleHistory.length > 100) this.ruleHistory.length = 100;
      return existing;
    }
    const created = {
      id: this.rules.length + 1,
      code: cleanCode,
      shortName: shortName || cleanCode,
      name: name || `Rule ${cleanCode}: ${shortName || cleanCode}`,
      category,
      weight: Number(weight) || 15,
      enabled: Boolean(enabled),
      thresholdValue: Number(thresholdValue) || 1,
      thresholdUnit: thresholdUnit || "ครั้ง",
      modifiedBy,
      lastModified: nowIso,
    };
    this.rules.push(created);
    this.ruleHistory.unshift({
      id: `RH-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      code: created.code,
      shortName: created.shortName,
      action: "CREATE",
      modifiedBy,
      modifiedAt: nowIso,
      before: null,
      after: {
        enabled: created.enabled,
        thresholdValue: created.thresholdValue,
        thresholdUnit: created.thresholdUnit,
        weight: created.weight,
      },
    });
    return created;
  }

  restoreRuleFromHistory(historyId, modifiedBy = "SYSTEM") {
    const entry = this.ruleHistory.find((h) => h.id === historyId);
    if (!entry || !entry.before) return { error: "NOT_FOUND" };
    const existing = this.rules.find((r) => r.code === entry.code);
    if (!existing) return { error: "NOT_FOUND" };

    const nowIso = new Date().toISOString();
    const currentSnapshot = {
      enabled: existing.enabled !== false,
      thresholdValue: existing.thresholdValue ?? 1,
      thresholdUnit: existing.thresholdUnit ?? "ครั้ง",
      weight: existing.weight,
    };

    existing.enabled = entry.before.enabled;
    existing.thresholdValue = entry.before.thresholdValue;
    existing.thresholdUnit = entry.before.thresholdUnit;
    existing.weight = entry.before.weight;
    existing.modifiedBy = modifiedBy;
    existing.lastModified = nowIso;

    this.ruleHistory.unshift({
      id: `RH-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      code: existing.code,
      shortName: existing.shortName,
      action: "RESTORE",
      modifiedBy,
      modifiedAt: nowIso,
      before: currentSnapshot,
      after: { ...entry.before },
    });
    return { rule: existing };
  }

  backtestRule(code, { weight, enabled } = {}) {
    const cleanCode = String(code || "").trim().toUpperCase();
    const rule = this.rules.find((r) => r.code === cleanCode);
    if (!rule) return { error: "NOT_FOUND" };

    const proposedWeight = weight !== undefined ? Number(weight) : rule.weight;
    const proposedEnabled = typeof enabled === "boolean" ? enabled : rule.enabled !== false;

    const affected = this.alerts.filter((a) => a.matchedRuleCodes.includes(cleanCode));
    let beforeCritical = 0;
    let afterCritical = 0;
    let beforeHigh = 0;
    let afterHigh = 0;
    let beforeScoreSum = 0;
    let afterScoreSum = 0;

    for (const a of affected) {
      if (a.riskLevel === "CRITICAL") beforeCritical += 1;
      if (a.riskLevel === "HIGH") beforeHigh += 1;
      beforeScoreSum += a.riskScore;

      const delta = proposedEnabled ? proposedWeight - rule.weight : -rule.weight;
      const simulatedScore = Math.min(99, Math.max(10, a.riskScore + delta));
      const simulatedLevel = scoreToRiskLevel(simulatedScore);
      if (simulatedLevel === "CRITICAL") afterCritical += 1;
      if (simulatedLevel === "HIGH") afterHigh += 1;
      afterScoreSum += simulatedScore;
    }

    return {
      code: rule.code,
      shortName: rule.shortName,
      evaluatedAlertsCount: this.alerts.length,
      affectedAlertsCount: affected.length,
      before: {
        weight: rule.weight,
        enabled: rule.enabled !== false,
        criticalCount: beforeCritical,
        highCount: beforeHigh,
        avgRiskScore:
          affected.length > 0 ? Number((beforeScoreSum / affected.length).toFixed(1)) : 0,
      },
      after: {
        weight: proposedWeight,
        enabled: proposedEnabled,
        criticalCount: afterCritical,
        highCount: afterHigh,
        avgRiskScore:
          affected.length > 0 ? Number((afterScoreSum / affected.length).toFixed(1)) : 0,
      },
      note: "คำนวณจำลองผลกระทบ (Before/After) จากชุดเคสจริงที่เก็บอยู่ในระบบปัจจุบัน",
    };
  }

  getRulesWithStats(businessDate = "ALL") {
    const scope =
      businessDate && businessDate !== "ALL"
        ? this.alerts.filter((a) => a.businessDate === businessDate)
        : this.alerts;

    return this.rules.map((r) => {
      const hits = scope.filter((a) => a.matchedRuleCodes.includes(r.code));
      const tp = hits.filter((a) => a.humanLabel === "TRUE_POSITIVE").length;
      const fp = hits.filter((a) => a.humanLabel === "FALSE_POSITIVE").length;
      const labeled = tp + fp;
      return {
        id: r.id,
        code: r.code,
        shortName: r.shortName,
        name: r.name,
        category: r.category,
        weight: r.weight,
        enabled: r.enabled !== false,
        thresholdValue: r.thresholdValue ?? 1,
        thresholdUnit: r.thresholdUnit ?? "ครั้ง",
        modifiedBy: r.modifiedBy || "SYSTEM (Default)",
        lastModified: r.lastModified || null,
        hitCount: hits.length,
        tpCount: tp,
        fpCount: fp,
        precisionPct: labeled > 0 ? Math.round((tp / labeled) * 100) : null,
      };
    });
  }

  // Link / Network Analysis: Group BAAC accounts sharing the same counterparty destination (Mule Rings)
  getNetworkClusters(businessDate = "ALL") {
    const scope =
      businessDate && businessDate !== "ALL"
        ? this.alerts.filter((a) => a.businessDate === businessDate)
        : this.alerts;

    const byHub = new Map();
    for (const a of scope) {
      const key = a.counterpartyAccount;
      if (!key || key === "-") continue;
      if (!byHub.has(key)) {
        byHub.set(key, {
          hubAccount: a.counterpartyAccount,
          hubName: a.counterpartyName,
          hubBank: a.counterpartyBank,
          alerts: [],
        });
      }
      byHub.get(key).alerts.push(a);
    }

    const clusters = Array.from(byHub.values())
      .filter((c) => c.alerts.length >= 2)
      .map((c, idx) => {
        const totalAmount = c.alerts.reduce((s, a) => s + a.amount, 0);
        const atRiskAmount = c.alerts
          .filter((a) => a.status !== "RESOLVED_SAFE")
          .reduce((s, a) => s + a.amount, 0);
        const maxRisk = Math.max(...c.alerts.map((a) => a.riskScore));
        const frozenCount = c.alerts.filter((a) => a.status === "FROZEN").length;
        const openCount = c.alerts.filter((a) => a.status === "OPEN").length;
        const cashoutDestinations = [
          {
            id: `CASHOUT-${idx + 1}-A`,
            label: "บัญชีพักเงินชั้นที่ 2 (Tier-2 Mule)",
            accountNo: `88${idx + 1}-4-${String(41029 + idx * 137).slice(0, 5)}-9`,
            bank: "ธนาคารไทยพาณิชย์ (SCB)",
            amount: Math.round(totalAmount * 0.62),
          },
          {
            id: `CASHOUT-${idx + 1}-B`,
            label: "กระเป๋าแลกเปลี่ยนสินทรัพย์ดิจิทัล / ATM ถอนสด",
            accountNo: `OTC-WALLET-${String(idx + 1).padStart(2, "0")}`,
            bank: "Cross-Border / Cash-out",
            amount: Math.round(totalAmount * 0.38),
          },
        ];
        return {
          clusterId: `RING-${String(idx + 1).padStart(2, "0")}`,
          hubAccount: c.hubAccount,
          hubName: c.hubName,
          hubBank: c.hubBank,
          linkedAccountCount: c.alerts.length,
          totalAmount,
          atRiskAmount,
          maxRiskScore: maxRisk,
          frozenCount,
          openCount,
          cashoutDestinations,
          accounts: c.alerts.map((a, aIdx) => ({
            alertId: a.id,
            accountNo: a.accountNo,
            accountName: a.accountName,
            branch: a.branch,
            channel: a.channel,
            timestamp: a.timestamp,
            amount: a.amount,
            direction: a.direction,
            riskScore: a.riskScore,
            riskLevel: a.riskLevel,
            status: a.status,
            matchedRuleCodes: a.matchedRuleCodes,
            upstreamSource: {
              label: `ผู้โอนต้นทาง #${aIdx + 1} (ผู้เสียหายจำลอง)`,
              accountNo: `10${(aIdx % 9) + 1}-${(idx % 9) + 1}-${String(30210 + aIdx * 89).slice(0, 5)}-${(aIdx + idx) % 10}`,
              bank: aIdx % 2 === 0 ? "ธนาคารกสิกรไทย (KBANK)" : "ธนาคารกรุงไทย (KTB)",
              amount: Math.round(a.amount * 1.02),
            },
          })),
        };
      })
      .sort((a, b) => b.linkedAccountCount - a.linkedAccountCount || b.totalAmount - a.totalAmount);

    return {
      businessDate,
      totalClusters: clusters.length,
      totalLinkedAccounts: clusters.reduce((s, c) => s + c.linkedAccountCount, 0),
      totalClusterAmount: clusters.reduce((s, c) => s + c.totalAmount, 0),
      totalClusterAtRiskAmount: clusters.reduce((s, c) => s + c.atRiskAmount, 0),
      clusters,
    };
  }

  // Executive / KPI Summary for Management (supports optional date range & real period comparison)
  getExecutiveKpi({ startDate = "", endDate = "" } = {}) {
    const all = this.alerts.filter((a) => {
      if (startDate && a.businessDate < startDate) return false;
      if (endDate && a.businessDate > endDate) return false;
      return true;
    });
    const savedAlerts = all.filter((a) => a.status === "FROZEN" || a.status === "CONFIRMED_FRAUD");
    const amountSaved = savedAlerts.reduce((s, a) => s + a.amount, 0);
    const totalAtRisk = all
      .filter((a) => a.status !== "RESOLVED_SAFE")
      .reduce((s, a) => s + a.amount, 0);

    const tp = all.filter((a) => a.humanLabel === "TRUE_POSITIVE").length;
    const fp = all.filter((a) => a.humanLabel === "FALSE_POSITIVE").length;
    const labeled = tp + fp;
    const falsePositiveRate = labeled > 0 ? Number(((fp / labeled) * 100).toFixed(1)) : 0;
    const precisionRate = labeled > 0 ? Number(((tp / labeled) * 100).toFixed(1)) : 0;

    // Average resolution time (minutes) for closed cases
    const closed = all.filter((a) => a.status !== "OPEN");
    const avgResolutionMins =
      closed.length > 0
        ? Number(
            (
              closed.reduce((sum, a) => {
                const diff = Math.max(
                  0.5,
                  (new Date(a.updatedAt).getTime() - new Date(a.timestamp).getTime()) / 60000
                );
                return sum + Math.min(diff, 45);
              }, 0) / closed.length
            ).toFixed(1)
          )
        : 0;

    // Daily trend across available dates
    const byDate = new Map();
    for (const a of all) {
      if (!byDate.has(a.businessDate)) {
        byDate.set(a.businessDate, {
          date: a.businessDate,
          total: 0,
          fraudOrFrozen: 0,
          safe: 0,
          closedCount: 0,
          openCount: 0,
          amountSaved: 0,
        });
      }
      const row = byDate.get(a.businessDate);
      row.total += 1;
      if (a.status === "OPEN") row.openCount += 1;
      else row.closedCount += 1;
      if (a.status === "FROZEN" || a.status === "CONFIRMED_FRAUD") {
        row.fraudOrFrozen += 1;
        row.amountSaved += a.amount;
      } else if (a.status === "RESOLVED_SAFE") {
        row.safe += 1;
      }
    }
    const dailyTrend = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));

    // Real Period Comparison (latest day vs previous day in scope)
    let periodComparison = null;
    if (dailyTrend.length >= 2) {
      const latest = dailyTrend[dailyTrend.length - 1];
      const prev = dailyTrend[dailyTrend.length - 2];
      const pct = (cur, old) =>
        old > 0 ? Number((((cur - old) / old) * 100).toFixed(1)) : null;
      periodComparison = {
        currentDate: latest.date,
        previousDate: prev.date,
        alertsDeltaPct: pct(latest.total, prev.total),
        fraudDeltaPct: pct(latest.fraudOrFrozen, prev.fraudOrFrozen),
        savedDeltaPct: pct(latest.amountSaved, prev.amountSaved),
      };
    }

    // Operator leaderboard
    const byOp = new Map();
    for (const a of all) {
      if (!a.assignedTo) continue;
      if (!byOp.has(a.assignedTo)) {
        byOp.set(a.assignedTo, {
          operator: a.assignedTo,
          handled: 0,
          confirmedFraud: 0,
          frozen: 0,
          safe: 0,
          amountSaved: 0,
        });
      }
      const op = byOp.get(a.assignedTo);
      op.handled += 1;
      if (a.status === "CONFIRMED_FRAUD") {
        op.confirmedFraud += 1;
        op.amountSaved += a.amount;
      } else if (a.status === "FROZEN") {
        op.frozen += 1;
        op.amountSaved += a.amount;
      } else if (a.status === "RESOLVED_SAFE") {
        op.safe += 1;
      }
    }
    const operatorStats = Array.from(byOp.values()).sort((a, b) => b.amountSaved - a.amountSaved);

    // Top branches by risk count
    const byBranch = new Map();
    for (const a of all) {
      const key = `${a.branch} (${a.province})`;
      if (!byBranch.has(key)) {
        byBranch.set(key, { branch: a.branch, province: a.province, count: 0, amount: 0 });
      }
      const b = byBranch.get(key);
      b.count += 1;
      b.amount += a.amount;
    }
    const topBranches = Array.from(byBranch.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    // Channel breakdown (real counts & amount from alerts in date range)
    const byChannel = new Map();
    for (const a of all) {
      const ch = a.channel || "อื่นๆ";
      if (!byChannel.has(ch)) {
        byChannel.set(ch, { channel: ch, count: 0, amount: 0 });
      }
      const row = byChannel.get(ch);
      row.count += 1;
      row.amount += a.amount;
    }
    const channelBreakdown = Array.from(byChannel.values()).sort((a, b) => b.count - a.count);

    // Risk level breakdown
    const riskBreakdown = {
      CRITICAL: all.filter((a) => a.riskLevel === "CRITICAL").length,
      HIGH: all.filter((a) => a.riskLevel === "HIGH").length,
      MEDIUM: all.filter((a) => a.riskLevel === "MEDIUM").length,
      LOW: all.filter((a) => a.riskLevel === "LOW").length,
    };

    const investigatingCount = all.filter((a) => a.status === "INVESTIGATING").length;
    const frozenCount = all.filter((a) => a.status === "FROZEN").length;
    const confirmedFraudCount = all.filter((a) => a.status === "CONFIRMED_FRAUD").length;
    const resolvedSafeCount = all.filter((a) => a.status === "RESOLVED_SAFE").length;
    const pendingLabelCount = all.filter((a) => !a.humanLabel || a.humanLabel === "PENDING").length;

    const recentCriticalAlerts = all
      .filter((a) => a.riskLevel === "CRITICAL" || a.riskLevel === "HIGH")
      .slice(0, 6)
      .map((a) => ({
        id: a.id,
        businessDate: a.businessDate,
        timestamp: a.timestamp,
        accountNo: a.accountNo,
        accountName: a.accountName,
        branch: a.branch,
        amount: a.amount,
        riskScore: a.riskScore,
        riskLevel: a.riskLevel,
        status: a.status,
        primaryRuleLabel: a.primaryRuleLabel,
        todayBehavior: a.todayBehavior,
        matchedRuleCount: a.matchedRuleCount,
      }));

    return {
      startDate: startDate || null,
      endDate: endDate || null,
      totalAlerts: all.length,
      closedCount: closed.length,
      openCount: all.length - closed.length,
      investigatingCount,
      frozenCount,
      confirmedFraudCount,
      resolvedSafeCount,
      amountSaved,
      totalAtRisk,
      truePositiveCount: tp,
      falsePositiveCount: fp,
      pendingLabelCount,
      labelSource: "SIMULATED_HITL",
      precisionRate,
      falsePositiveRate,
      avgResolutionMins,
      periodComparison,
      dailyTrend,
      channelBreakdown,
      riskBreakdown,
      recentCriticalAlerts,
      operatorStats,
      topBranches,
      generatedAt: new Date().toISOString(),
    };
  }

  registerModule(code, label) {
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!cleanCode) return this.modules[0];
    const existing = this.modules.find((m) => m.code === cleanCode);
    if (existing) return existing;
    const created = { code: cleanCode, label: label || cleanCode };
    this.modules.push(created);
    return created;
  }

  startSimulator() {
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      if (!this.simulatorEnabled) return;
      const alert = this.injectSimulatedAlert();
      this.broadcast("alert:new", alert);
    }, this.simulatorIntervalMs);
  }

  injectSimulatedAlert(forcedRisk = null) {
    const newAlert = generateAlert({
      timestamp: new Date(),
      forcedRisk,
      initialStatus: "OPEN",
      rules: this.rules,
    });
    this.alerts.unshift(newAlert);
    if (this.alerts.length > MAX_STORED_ALERTS) {
      this.alerts.length = MAX_STORED_ALERTS;
    }
    return newAlert;
  }

  /**
   * External Data Ingestion:
   * Allows another system/developer to push 1 or many daily/real-time mule alerts into the dashboard.
   */
  ingestExternal(payload) {
    const records = Array.isArray(payload) ? payload : [payload];
    const created = [];

    for (const raw of records) {
      if (!raw || typeof raw !== "object") continue;
      const ts = raw.timestamp ? new Date(raw.timestamp) : new Date();
      const validTs = Number.isNaN(ts.getTime()) ? new Date() : ts;
      const businessDate = raw.businessDate || formatLocalDateKey(validTs);
      const datePart = businessDate.replace(/-/g, "");

      // Normalize triggeredRules from either array of rule codes (["#1","#5"]) or full objects
      // Auto-register any new custom rule code so new models work with zero frontend changes
      const rulesMap = this.getRulesMap();
      let triggeredRules = [];
      if (Array.isArray(raw.triggeredRules) && raw.triggeredRules.length > 0) {
        triggeredRules = raw.triggeredRules
          .map((item) => {
            if (typeof item === "string") {
              const code = item.trim().toUpperCase();
              const meta = rulesMap[code] || this.registerRule({ code, shortName: code });
              return {
                id: meta.id,
                code: meta.code,
                shortName: meta.shortName,
                name: meta.name,
                category: meta.category,
                weight: meta.weight,
                detail: meta.name,
              };
            }
            if (item && typeof item === "object") {
              const code = String(item.code || "#1").trim().toUpperCase();
              const meta =
                rulesMap[code] ||
                this.registerRule({
                  code,
                  shortName: item.shortName || code,
                  name: item.name || code,
                  category: item.category || "Custom Rule",
                  weight: item.weight ?? 15,
                });
              return {
                id: item.id || meta.id,
                code,
                shortName: item.shortName || meta.shortName,
                name: item.name || meta.name,
                category: item.category || meta.category,
                weight: Number(item.weight ?? meta.weight),
                detail: item.detail || meta.name,
              };
            }
            return null;
          })
          .filter(Boolean);
      } else if (Array.isArray(raw.matchedRuleCodes) && raw.matchedRuleCodes.length > 0) {
        triggeredRules = raw.matchedRuleCodes
          .map((rawCode) => {
            const code = String(rawCode).trim().toUpperCase();
            const meta = rulesMap[code] || this.registerRule({ code, shortName: code });
            return {
              id: meta.id,
              code: meta.code,
              shortName: meta.shortName,
              name: meta.name,
              category: meta.category,
              weight: meta.weight,
              detail: meta.name,
            };
          })
          .filter(Boolean);
      }

      if (triggeredRules.length === 0) {
        const fallback = this.rules[0];
        triggeredRules = [
          {
            id: fallback.id,
            code: fallback.code,
            shortName: fallback.shortName,
            name: fallback.name,
            category: fallback.category,
            weight: fallback.weight,
            detail: "ข้อมูลจากระบบภายนอกที่เข้าเงื่อนไขเฝ้าระวัง",
          },
        ];
      }

      const mod = this.registerModule(
        raw.detectionModule || "CUSTOM_MODEL",
        raw.detectionModuleLabel || raw.detectionModule || "External Model"
      );

      const computedScore = Math.min(
        99,
        Math.max(10, Number(raw.riskScore) || triggeredRules.reduce((s, r) => s + r.weight, 0))
      );
      const riskLevel = raw.riskLevel || scoreToRiskLevel(computedScore);
      const primary = triggeredRules[0];

      const alert = {
        id: raw.id || `EXT-${datePart}-${String(this.ingestSeq++).padStart(4, "0")}`,
        txId: raw.txId || `DTX-${Date.now().toString().slice(-7)}`,
        businessDate,
        timestamp: validTs.toISOString(),
        direction: raw.direction === "DEPOSIT" ? "DEPOSIT" : "WITHDRAW",
        detectionModule: mod.code,
        detectionModuleLabel: mod.label,
        accountNo: String(raw.accountNo || "020-0-00000-0"),
        accountName: String(raw.accountName || "ไม่ระบุชื่อบัญชี"),
        accountType: String(raw.accountType || "ออมทรัพย์ ธ.ก.ส."),
        accountAgeDays: Number(raw.accountAgeDays ?? 0),
        branch: String(raw.branch || "ไม่ระบุสาขา"),
        province: String(raw.province || "-"),
        counterpartyAccount: String(raw.counterpartyAccount || "-"),
        counterpartyBank: String(raw.counterpartyBank || "-"),
        counterpartyName: String(raw.counterpartyName || "-"),
        amount: Number(raw.amount || 0),
        avgMonthlyAmount: Number(raw.avgMonthlyAmount || 0),
        txCountInWindow: Number(raw.txCountInWindow ?? 1),
        remainingBalance: raw.remainingBalance !== undefined ? Number(raw.remainingBalance) : null,
        normalBehavior: String(raw.normalBehavior || "รอเปรียบเทียบพฤติกรรมย้อนหลัง"),
        todayBehavior: String(raw.todayBehavior || primary.shortName),
        channel: String(raw.channel || "A-Mobile Plus"),
        deviceInfo: String(raw.deviceInfo || "-"),
        ipLocation: String(raw.ipLocation || "-"),
        matchedRuleCount: triggeredRules.length,
        totalRuleCount: this.rules.length,
        matchedRuleCodes: triggeredRules.map((r) => r.code),
        primaryRuleCode: primary.code,
        primaryRuleLabel: primary.shortName,
        riskScore: computedScore,
        riskLevel,
        status: VALID_STATUSES.includes(raw.status) ? raw.status : "OPEN",
        humanLabel:
          raw.status === "CONFIRMED_FRAUD" || raw.status === "FROZEN"
            ? "TRUE_POSITIVE"
            : raw.status === "RESOLVED_SAFE"
              ? "FALSE_POSITIVE"
              : "PENDING",
        triggeredRules,
        analystNote: String(raw.analystNote || ""),
        source: String(raw.source || "EXTERNAL_API"),
        assignedTo: raw.assignedTo || null,
        auditLog: [
          {
            timestamp: validTs.toISOString(),
            operator: "SYSTEM (External)",
            action: "รับข้อมูลแจ้งเตือนเข้าระบบ",
            fromStatus: null,
            toStatus: VALID_STATUSES.includes(raw.status) ? raw.status : "OPEN",
            note: `ตรวจพบเข้าข่าย ${triggeredRules.length} เงื่อนไข`,
          },
        ],
        metadata: raw.metadata && typeof raw.metadata === "object" ? raw.metadata : {},
        updatedAt: new Date().toISOString(),
      };

      // Deduplicate/merge by accountNo + businessDate when upsertByAccount is requested (prevents row flooding at 12M tx/day)
      const existingIdx =
        raw.upsertByAccount !== false
          ? this.alerts.findIndex(
              (a) => a.accountNo === alert.accountNo && a.businessDate === alert.businessDate && a.status === "OPEN"
            )
          : -1;

      if (existingIdx >= 0) {
        const prev = this.alerts[existingIdx];
        const mergedRulesMap = new Map(prev.triggeredRules.map((r) => [r.code, r]));
        alert.triggeredRules.forEach((r) => mergedRulesMap.set(r.code, r));
        const mergedRules = Array.from(mergedRulesMap.values()).sort((a, b) => a.id - b.id);
        const mergedScore = Math.min(99, Math.max(prev.riskScore, alert.riskScore));

        const updated = {
          ...prev,
          timestamp: alert.timestamp,
          amount: prev.amount + alert.amount,
          txCountInWindow: prev.txCountInWindow + alert.txCountInWindow,
          remainingBalance: alert.remainingBalance ?? prev.remainingBalance,
          todayBehavior: alert.todayBehavior,
          triggeredRules: mergedRules,
          matchedRuleCount: mergedRules.length,
          matchedRuleCodes: mergedRules.map((r) => r.code),
          riskScore: mergedScore,
          riskLevel: scoreToRiskLevel(mergedScore),
          updatedAt: new Date().toISOString(),
        };
        this.alerts.splice(existingIdx, 1);
        this.alerts.unshift(updated);
        created.push(updated);
        this.broadcast("alert:updated", updated);
      } else {
        this.alerts.unshift(alert);
        created.push(alert);
        this.broadcast("alert:new", alert);
      }
    }

    if (this.alerts.length > MAX_STORED_ALERTS) {
      this.alerts.length = MAX_STORED_ALERTS;
    }

    return created;
  }

  toggleSimulator(enabled) {
    if (typeof enabled === "boolean") {
      this.simulatorEnabled = enabled;
    } else {
      this.simulatorEnabled = !this.simulatorEnabled;
    }
    this.broadcast("simulator:status", {
      enabled: this.simulatorEnabled,
      intervalMs: this.simulatorIntervalMs,
    });
    return this.getSimulatorStatus();
  }

  getSimulatorStatus() {
    return {
      enabled: this.simulatorEnabled,
      intervalMs: this.simulatorIntervalMs,
      connectedClients: this.sseClients.size,
    };
  }

  addClient(res) {
    this.sseClients.add(res);
  }

  removeClient(res) {
    this.sseClients.delete(res);
  }

  broadcast(event, payload) {
    const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of this.sseClients) {
      try {
        client.write(data);
      } catch {
        this.sseClients.delete(client);
      }
    }
  }

  getAvailableDates() {
    const dateCounts = new Map();
    for (const a of this.alerts) {
      dateCounts.set(a.businessDate, (dateCounts.get(a.businessDate) || 0) + 1);
    }
    return Array.from(dateCounts.entries())
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  queryAlerts({
    businessDate,
    detectionModule,
    riskLevel,
    ruleCode,
    minRules,
    status,
    channel,
    search,
    sortBy = "timestamp",
    sortOrder = "desc",
    limit = 60,
    offset = 0,
  } = {}) {
    let list = [...this.alerts];

    if (businessDate && businessDate !== "ALL") {
      list = list.filter((a) => a.businessDate === businessDate);
    }

    if (detectionModule && detectionModule !== "ALL") {
      list = list.filter((a) => a.detectionModule === detectionModule);
    }

    if (riskLevel && riskLevel !== "ALL") {
      const levels = riskLevel.split(",").map((s) => s.trim().toUpperCase());
      list = list.filter((a) => levels.includes(a.riskLevel));
    }

    if (ruleCode && ruleCode !== "ALL") {
      const code = ruleCode.trim().toUpperCase();
      list = list.filter((a) => a.matchedRuleCodes.includes(code));
    }

    if (minRules !== undefined && minRules !== "" && !Number.isNaN(Number(minRules))) {
      list = list.filter((a) => a.matchedRuleCount >= Number(minRules));
    }

    if (status && status !== "ALL") {
      list = list.filter((a) => a.status === status);
    }

    if (channel && channel !== "ALL") {
      list = list.filter((a) => a.channel === channel);
    }

    if (search && search.trim() !== "") {
      const q = search.trim().toLowerCase();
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

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "amount") cmp = a.amount - b.amount;
      else if (sortBy === "riskScore") cmp = a.riskScore - b.riskScore;
      else if (sortBy === "matchedRuleCount") cmp = a.matchedRuleCount - b.matchedRuleCount;
      else cmp = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
      return sortOrder === "asc" ? cmp : -cmp;
    });

    const total = list.length;
    const safeLimit = Math.min(Math.max(Number(limit) || 60, 1), MAX_STORED_ALERTS);
    const safeOffset = Math.max(Number(offset) || 0, 0);
    const items = list.slice(safeOffset, safeOffset + safeLimit);

    return {
      items,
      total,
      limit: safeLimit,
      offset: safeOffset,
    };
  }

  getAlertById(id) {
    return this.alerts.find((a) => a.id === id) || null;
  }

  claimAlert(id, operator) {
    const alert = this.getAlertById(id);
    if (!alert) return { error: "NOT_FOUND" };

    const opName = String(operator || "OP-101 เจ้าหน้าที่").trim();
    const prevStatus = alert.status;
    alert.assignedTo = opName;
    if (alert.status === "OPEN") {
      alert.status = "INVESTIGATING";
    }
    alert.updatedAt = new Date().toISOString();
    if (!Array.isArray(alert.auditLog)) alert.auditLog = [];
    alert.auditLog.unshift({
      timestamp: alert.updatedAt,
      operator: opName,
      action: "รับเคสเข้าตรวจสอบ (Claim)",
      fromStatus: prevStatus,
      toStatus: alert.status,
      note: `มอบหมายเคสให้ ${opName} ดำเนินการตรวจสอบ`,
    });

    this.broadcast("alert:updated", alert);
    return { alert };
  }

  updateAlertStatus(id, { status, analystNote, operator }) {
    const alert = this.getAlertById(id);
    if (!alert) return { error: "NOT_FOUND" };

    if (status && !VALID_STATUSES.includes(status)) {
      return { error: "INVALID_STATUS", validStatuses: VALID_STATUSES };
    }

    const opName = String(operator || alert.assignedTo || "OP-101 เจ้าหน้าที่").trim();
    const prevStatus = alert.status;

    if (status) {
      alert.status = status;
      alert.humanLabel =
        status === "CONFIRMED_FRAUD" || status === "FROZEN"
          ? "TRUE_POSITIVE"
          : status === "RESOLVED_SAFE"
            ? "FALSE_POSITIVE"
            : "PENDING";
    }
    alert.assignedTo = opName;
    if (typeof analystNote === "string") alert.analystNote = analystNote.trim();
    alert.updatedAt = new Date().toISOString();

    const actionLabels = {
      OPEN: "เปิดเคสใหม่",
      INVESTIGATING: "รับเรื่องตรวจสอบ",
      FROZEN: "อายัดบัญชีชั่วคราว",
      CONFIRMED_FRAUD: "ยืนยันทุจริต / เข้าเงื่อนไข",
      RESOLVED_SAFE: "ยืนยันรายการปกติ",
    };

    if (!Array.isArray(alert.auditLog)) alert.auditLog = [];
    alert.auditLog.unshift({
      timestamp: alert.updatedAt,
      operator: opName,
      action: actionLabels[alert.status] || "อัปเดตสถานะเคส",
      fromStatus: prevStatus,
      toStatus: alert.status,
      note: alert.analystNote || "-",
    });

    this.broadcast("alert:updated", alert);
    return { alert };
  }

  // Human-in-the-Loop (HITL) feedback export for retraining the Anomaly Detection Model
  getHumanFeedback(businessDate = "ALL") {
    const scope =
      businessDate && businessDate !== "ALL"
        ? this.alerts.filter((a) => a.businessDate === businessDate)
        : this.alerts;

    const labeled = scope.filter((a) => a.humanLabel && a.humanLabel !== "PENDING");
    return {
      businessDate,
      totalLabeled: labeled.length,
      truePositiveCount: labeled.filter((a) => a.humanLabel === "TRUE_POSITIVE").length,
      falsePositiveCount: labeled.filter((a) => a.humanLabel === "FALSE_POSITIVE").length,
      items: labeled.map((a) => ({
        alertId: a.id,
        txId: a.txId,
        businessDate: a.businessDate,
        accountNo: a.accountNo,
        direction: a.direction,
        amount: a.amount,
        matchedRuleCodes: a.matchedRuleCodes,
        riskScore: a.riskScore,
        status: a.status,
        humanLabel: a.humanLabel,
        analystNote: a.analystNote,
        labeledAt: a.updatedAt,
      })),
    };
  }

  getSummary(businessDate = "ALL") {
    const scope =
      businessDate && businessDate !== "ALL"
        ? this.alerts.filter((a) => a.businessDate === businessDate)
        : this.alerts;

    const totalAlerts = scope.length;
    const openCount = scope.filter((a) => a.status === "OPEN").length;
    const investigatingCount = scope.filter((a) => a.status === "INVESTIGATING").length;
    const frozenCount = scope.filter((a) => a.status === "FROZEN").length;
    const confirmedFraudCount = scope.filter((a) => a.status === "CONFIRMED_FRAUD").length;
    const resolvedSafeCount = scope.filter((a) => a.status === "RESOLVED_SAFE").length;

    const riskBreakdown = {
      CRITICAL: scope.filter((a) => a.riskLevel === "CRITICAL").length,
      HIGH: scope.filter((a) => a.riskLevel === "HIGH").length,
      MEDIUM: scope.filter((a) => a.riskLevel === "MEDIUM").length,
      LOW: scope.filter((a) => a.riskLevel === "LOW").length,
    };

    const totalAtRiskAmount = scope
      .filter((a) => a.status !== "RESOLVED_SAFE")
      .reduce((sum, a) => sum + a.amount, 0);

    const byRule = this.rules.map((rule) => {
      const count = scope.filter((a) => a.matchedRuleCodes.includes(rule.code)).length;
      return {
        id: rule.id,
        code: rule.code,
        shortName: rule.shortName,
        name: rule.name,
        category: rule.category,
        count,
      };
    });

    const byModule = this.modules.map((m) => ({
      code: m.code,
      label: m.label,
      count: scope.filter((a) => a.detectionModule === m.code).length,
    }));

    return {
      businessDate: businessDate || "ALL",
      availableDates: this.getAvailableDates(),
      totalAlerts,
      openCount,
      investigatingCount,
      frozenCount,
      confirmedFraudCount,
      resolvedSafeCount,
      riskBreakdown,
      totalAtRiskAmount,
      byRule,
      byModule,
      simulator: this.getSimulatorStatus(),
      generatedAt: new Date().toISOString(),
    };
  }
}

export const alertStore = new AlertStore();
