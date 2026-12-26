/**
 * Raw-Transaction Fraud Rule Engine
 * Evaluates raw banking transactions against live configurable rules:
 *  - #1 Volume: single transaction exceeds N x account average ticket
 *  - #2 Velocity: >= thresholdValue transactions within 30 minutes
 *  - #3 Pass-through: >= thresholdValue% of recent deposits withdrawn within 15 minutes
 *  - #6 Smurfing: >= 3 transactions just below thresholdValue (80%–99.9%) within 60 minutes
 */

const VELOCITY_WINDOW_MS = 30 * 60 * 1000;
const PASSTHROUGH_WINDOW_MS = 15 * 60 * 1000;
const SMURFING_WINDOW_MS = 60 * 60 * 1000;

export function evaluateRawTransaction(tx, accountHistory, rules) {
  const rulesByCode = Object.fromEntries(rules.map((r) => [r.code, r]));
  const txTime = new Date(tx.timestamp).getTime();
  const triggered = [];

  // Build window including current transaction
  const allForAccount = accountHistory.some((h) => h.txId === tx.txId)
    ? accountHistory
    : [...accountHistory, tx];

  // Rule #1: Volume (if avgTicketAmount is known on the raw transaction)
  const r1 = rulesByCode["#1"];
  if (r1 && r1.enabled !== false && Number(tx.avgTicketAmount) > 0) {
    const multiplier = Number(r1.thresholdValue) || 5;
    const ratio = tx.amount / Number(tx.avgTicketAmount);
    if (ratio >= multiplier) {
      triggered.push({
        id: r1.id,
        code: r1.code,
        shortName: r1.shortName,
        name: r1.name,
        category: r1.category,
        weight: r1.weight,
        detail: `ยอด ${tx.amount.toLocaleString("th-TH")} บ. สูงกว่าค่าเฉลี่ยปกติ (${Number(tx.avgTicketAmount).toLocaleString("th-TH")} บ.) ถึง ${ratio.toFixed(1)} เท่า (เกณฑ์ >= ${multiplier} เท่า)`,
      });
    }
  }

  // Rule #2: Velocity (>= thresholdValue transactions in 30 mins)
  const r2 = rulesByCode["#2"];
  const velocityWindow = allForAccount.filter((h) => {
    const t = new Date(h.timestamp).getTime();
    return t <= txTime && txTime - t <= VELOCITY_WINDOW_MS;
  });
  if (r2 && r2.enabled !== false) {
    const minCount = Number(r2.thresholdValue) || 10;
    if (velocityWindow.length >= minCount) {
      triggered.push({
        id: r2.id,
        code: r2.code,
        shortName: r2.shortName,
        name: r2.name,
        category: r2.category,
        weight: r2.weight,
        detail: `ทำรายการต่อเนื่อง ${velocityWindow.length} ครั้งภายใน 30 นาที (เกณฑ์ >= ${minCount} ครั้ง)`,
      });
    }
  }

  // Rule #3: Pass-through (withdrawSum / depositSum >= thresholdValue% within 15 mins)
  const r3 = rulesByCode["#3"];
  const ptWindow = allForAccount.filter((h) => {
    const t = new Date(h.timestamp).getTime();
    return t <= txTime && txTime - t <= PASSTHROUGH_WINDOW_MS;
  });
  if (r3 && r3.enabled !== false) {
    const minPct = Number(r3.thresholdValue) || 90;
    const depositSum = ptWindow
      .filter((h) => h.direction === "DEPOSIT")
      .reduce((s, h) => s + Number(h.amount || 0), 0);
    const withdrawSum = ptWindow
      .filter((h) => h.direction === "WITHDRAW")
      .reduce((s, h) => s + Number(h.amount || 0), 0);
    if (depositSum > 0 && withdrawSum >= 1000) {
      const ratioPct = (withdrawSum / depositSum) * 100;
      if (ratioPct >= minPct) {
        triggered.push({
          id: r3.id,
          code: r3.code,
          shortName: r3.shortName,
          name: r3.name,
          category: r3.category,
          weight: r3.weight,
          detail: `รับเงินเข้า ${depositSum.toLocaleString("th-TH")} บ. แล้วโอนออก ${withdrawSum.toLocaleString("th-TH")} บ. (${ratioPct.toFixed(1)}%) ภายใน 15 นาที (เกณฑ์ >= ${minPct}%)`,
        });
      }
    }
  }

  // Rule #6: Smurfing (>= 3 transactions in [80%, 100%) of thresholdValue within 60 mins)
  const r6 = rulesByCode["#6"];
  const smurfWindow = allForAccount.filter((h) => {
    const t = new Date(h.timestamp).getTime();
    return t <= txTime && txTime - t <= SMURFING_WINDOW_MS;
  });
  if (r6 && r6.enabled !== false) {
    const limitAmt = Number(r6.thresholdValue) || 50000;
    const lowerBound = limitAmt * 0.8;
    const nearThreshold = smurfWindow.filter(
      (h) => Number(h.amount) >= lowerBound && Number(h.amount) < limitAmt
    );
    if (nearThreshold.length >= 3) {
      const totalSmurf = nearThreshold.reduce((s, h) => s + Number(h.amount), 0);
      triggered.push({
        id: r6.id,
        code: r6.code,
        shortName: r6.shortName,
        name: r6.name,
        category: r6.category,
        weight: r6.weight,
        detail: `พบการแตกยอดช่วง ${lowerBound.toLocaleString("th-TH")}–${(limitAmt - 1).toLocaleString("th-TH")} บ. จำนวน ${nearThreshold.length} ครั้งใน 1 ชม. รวม ${totalSmurf.toLocaleString("th-TH")} บ. (เกณฑ์ < ${limitAmt.toLocaleString("th-TH")} บ.)`,
      });
    }
  }

  return {
    triggeredRules: triggered,
    txCountInWindow: velocityWindow.length,
  };
}

export function backtestRawTransactions(rawTransactions, rules, targetCode, overrides = {}) {
  const patchedRules = rules.map((r) =>
    r.code === targetCode
      ? {
          ...r,
          weight: overrides.weight !== undefined ? Number(overrides.weight) : r.weight,
          enabled: typeof overrides.enabled === "boolean" ? overrides.enabled : r.enabled,
          thresholdValue:
            overrides.thresholdValue !== undefined
              ? Number(overrides.thresholdValue)
              : r.thresholdValue,
        }
      : r
  );

  // Group raw transactions by account sorted chronologically
  const byAccount = new Map();
  for (const tx of rawTransactions) {
    if (!byAccount.has(tx.accountNo)) byAccount.set(tx.accountNo, []);
    byAccount.get(tx.accountNo).push(tx);
  }

  let beforeHits = 0;
  let afterHits = 0;

  for (const txs of byAccount.values()) {
    const sorted = [...txs].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
    const history = [];
    for (const tx of sorted) {
      history.push(tx);
      const before = evaluateRawTransaction(tx, history, rules);
      const after = evaluateRawTransaction(tx, history, patchedRules);
      if (before.triggeredRules.some((r) => r.code === targetCode)) beforeHits += 1;
      if (after.triggeredRules.some((r) => r.code === targetCode)) afterHits += 1;
    }
  }

  return {
    rawTxEvaluated: rawTransactions.length,
    beforeRawHits: beforeHits,
    afterRawHits: afterHits,
  };
}
