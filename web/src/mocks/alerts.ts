import type {
  AlertStatus,
  AlertsResponse,
  FraudAlert,
  MetaResponse,
  NetworkResponse,
  RiskLevel,
  SummaryResponse,
} from "@/types/fraud";
import { getLocalDateKey } from "@/lib/format";
import { MOCK_RULES } from "./rules";

export const MOCK_OPERATORS = [
  "OP-101 พิมพ์ชนก",
  "OP-102 ธนวัฒน์",
  "OP-103 กมลชนก",
  "OP-104 ศิริศักดิ์",
];

const MOCK_MODULES = [
  { code: "MULE_ACCOUNT", label: "ตรวจจับบัญชีม้า (Mule)" },
  { code: "BEHAVIOR_ANOMALY", label: "พฤติกรรมผิดปกติ (Volume/Velocity)" },
  { code: "ACCOUNT_TAKEOVER", label: "เสี่ยงยึดบัญชี/อุปกรณ์ (ATO)" },
  { code: "CHANNEL_ANOMALY", label: "ผิดปกติช่องทาง ATM/Teller" },
];

const CHANNELS = [
  "Mobile PromptPay",
  "A-Mobile Plus",
  "ATM Pool",
  "Teller (CBS)",
  "Internet Banking",
];

const BRANCHES = [
  { branch: "สาขาบางเขน", province: "กรุงเทพมหานคร" },
  { branch: "สาขาขอนแก่น", province: "ขอนแก่น" },
  { branch: "สาขาเชียงใหม่", province: "เชียงใหม่" },
  { branch: "สาขานครราชสีมา", province: "นครราชสีมา" },
  { branch: "สาขาหาดใหญ่", province: "สงขลา" },
  { branch: "สาขาพิษณุโลก", province: "พิษณุโลก" },
  { branch: "สาขาอุบลราชธานี", province: "อุบลราชธานี" },
  { branch: "สาขาสุพรรณบุรี", province: "สุพรรณบุรี" },
  { branch: "สาขาชลบุรี", province: "ชลบุรี" },
  { branch: "สาขานครสวรรค์", province: "นครสวรรค์" },
];

const PROFILES = [
  { occupation: "ร้านขายข้าวแกง/อาหารตามสั่ง", min: 60, max: 95 },
  { occupation: "ร้านขายของชำชุมชน", min: 45, max: 120 },
  { occupation: "เกษตรกรขายผลผลิตตลาดนัด", min: 80, max: 250 },
  { occupation: "ร้านกาแฟ/น้ำปั่นรายย่อย", min: 40, max: 85 },
  { occupation: "เกษตรกรรายย่อย (รับเงินเป็นรอบ)", min: 500, max: 2500 },
  { occupation: "รับจ้างทั่วไป", min: 300, max: 700 },
];

const FIRST_NAMES = [
  "สมชาย", "สมหญิง", "วิชัย", "ประเสริฐ", "สุภาพร", "ณัฐพงษ์",
  "กัญญา", "ธนากร", "วรรณา", "อภิชาติ", "จารุวรรณ", "สุรศักดิ์",
  "นภาพร", "เกรียงไกร", "พรทิพย์", "ชวลิต",
];

const LAST_NAMES = [
  "ใจดี", "รักษ์เกษตร", "ศรีสุวรรณ", "ทองคำ", "มั่งมี", "สุขสวัสดิ์",
  "วงศ์ไชย", "พัฒนา", "เจริญผล", "บุญมา", "แสงทอง", "พิทักษ์ไทย",
];

const FRAUD_HUBS = [
  { account: "408-9-88120-4", bank: "ธนาคารกสิกรไทย (KBANK)", name: "นายนิรันดร์ เงินไว (Watchlist #A1)" },
  { account: "712-4-55209-1", bank: "ธนาคารไทยพาณิชย์ (SCB)", name: "น.ส.สุภาวดี โอนเร็ว (Watchlist #B4)" },
  { account: "209-1-66432-8", bank: "TrueMoney Wallet (PromptPay)", name: "กระเป๋ารวมยอด #W09 (Watchlist #C2)" },
];

const OTHER_BANKS = [
  "ธนาคารกสิกรไทย (KBANK)",
  "ธนาคารไทยพาณิชย์ (SCB)",
  "ธนาคารกรุงไทย (KTB)",
  "ธนาคารกรุงเทพ (BBL)",
  "ธนาคารกรุงศรีอยุธยา (BAY)",
];

const ACCOUNT_TYPES = [
  "ออมทรัพย์ทวีโชค",
  "เงินฝากออมทรัพย์เกษตรกร",
  "บัญชีเงินกู้เพื่อการเกษตร",
  "เงินฝากออมทรัพย์พิเศษ",
];

// Deterministic PRNG (Mulberry32) so mock data is consistent & realistic every render
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function scoreToRiskLevel(score: number): RiskLevel {
  if (score >= 80) return "CRITICAL";
  if (score >= 60) return "HIGH";
  if (score >= 38) return "MEDIUM";
  return "LOW";
}

function getChannelDevice(
  channel: string,
  branch: { branch: string; province: string },
  hasGeoRisk: boolean,
  randInt: (min: number, max: number) => number
) {
  if (channel === "ATM Pool") {
    return {
      deviceInfo: `BAAC ATM Pool Terminal #${randInt(1000, 9999)} (${branch.branch})`,
      ipLocation: hasGeoRisk
        ? "ตู้ ATM พื้นที่ชายแดน (ต่างจังหวัดผิดปกติ)"
        : `${branch.province} (ATM Network)`,
    };
  }
  if (channel === "Teller (CBS)") {
    return {
      deviceInfo: `CBS Teller Terminal #${String(randInt(1, 99)).padStart(3, "0")} (${branch.branch})`,
      ipLocation: `${branch.branch}, ${branch.province} (CBS Intranet)`,
    };
  }
  if (channel === "Internet Banking") {
    return {
      deviceInfo: "Chrome 131 · Windows 11 (Unrecognized Browser)",
      ipLocation: hasGeoRisk
        ? "กรุงเทพมหานคร (VPN Exit Node)"
        : `${branch.province} (Home Broadband)`,
    };
  }
  return {
    deviceInfo:
      randInt(0, 1) === 0
        ? "Android 14 · Samsung Galaxy A55 (New Device)"
        : "iOS 18 · iPhone 15 (Unrecognized)",
    ipLocation: hasGeoRisk
      ? randInt(0, 1) === 0
        ? "ปอยเปต, กัมพูชา (IP: 103.216.xx.xx)"
        : "ท่าขี้เหล็ก, เมียนมา (IP: 45.130.xx.xx)"
      : `${branch.province} (Mobile 5G)`,
  };
}

export function generateInitialMockAlerts(): FraudAlert[] {
  const rng = createRng(20261226);
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];
  const randInt = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;

  const now = new Date();
  const alerts: FraudAlert[] = [];

  // 48 alerts across 7 days (16 today + 32 across past 6 days)
  const totalCount = 48;
  for (let i = 0; i < totalCount; i++) {
    const isToday = i < 16;
    const daysAgo = isToday ? 0 : 1 + ((i - 16) % 6);
    const ts = new Date(now);
    if (isToday) {
      ts.setMinutes(ts.getMinutes() - (i * 14 + randInt(2, 11)));
    } else {
      ts.setDate(ts.getDate() - daysAgo);
      ts.setHours(randInt(8, 21), randInt(0, 59), randInt(0, 59), 0);
    }

    const businessDate = getLocalDateKey(ts);
    const datePart = businessDate.replace(/-/g, "");
    const branchInfo = pick(BRANCHES);
    const profile = pick(PROFILES);

    // Pick 1–5 rules cleanly
    const tierRoll = rng();
    const ruleCount = tierRoll < 0.25 ? 5 : tierRoll < 0.55 ? 3 : tierRoll < 0.82 ? 2 : 1;
    const pool = [...MOCK_RULES];
    const selectedRules = [];
    for (let r = 0; r < ruleCount; r++) {
      const idx = Math.floor(rng() * pool.length);
      selectedRules.push(pool.splice(idx, 1)[0]);
    }
    selectedRules.sort((a, b) => a.id - b.id);

    const hasR1 = selectedRules.some((r) => r.code === "#1");
    const hasR2 = selectedRules.some((r) => r.code === "#2");
    const hasR6 = selectedRules.some((r) => r.code === "#6");
    const hasR7 = selectedRules.some((r) => r.code === "#7");
    const hasR11 = selectedRules.some((r) => r.code === "#11");

    const direction: "DEPOSIT" | "WITHDRAW" = hasR1 && !hasR2 ? "DEPOSIT" : rng() < 0.38 ? "DEPOSIT" : "WITHDRAW";
    const txCountInWindow = hasR2 ? randInt(11, 22) : hasR1 ? randInt(8, 16) : randInt(3, 10);
    const remainingBalance = hasR2 ? randInt(0, 85) : randInt(250, 24000);
    const accountAgeDays = hasR7 ? randInt(5, 25) : randInt(90, 1450);

    const amount = hasR6
      ? pick([49500, 49800, 49900]) * randInt(2, 4)
      : hasR2
        ? randInt(4500, 14000) * txCountInWindow
        : randInt(18, 220) * 1000;

    const triggeredRules = selectedRules.map((r) => ({
      ...r,
      detail:
        r.code === "#1"
          ? `ปกติครั้งละ ${profile.min}–${profile.max} บ. แต่วันนี้ยอดกระโดดสูงผิดปกติ`
          : r.code === "#2"
            ? `ทำรายการต่อเนื่อง ${txCountInWindow} ครั้งใน 20 นาที เหลือติดบัญชี ${remainingBalance} บ.`
            : r.code === "#3"
              ? `รับโอนเข้าและโอนออก ${randInt(92, 99)}% ภายใน ${randInt(3, 10)} นาที`
              : r.code === "#6"
                ? `โอนแตกยอด 49,500–49,900 บ. จำนวน ${randInt(3, 6)} ครั้งติดกัน`
                : r.name,
    }));

    const riskScore = Math.min(99, Math.max(22, triggeredRules.reduce((s, r) => s + r.weight, 0)));
    const riskLevel = scoreToRiskLevel(riskScore);
    const channel = selectedRules.some((r) => r.code === "#10") ? "Mobile PromptPay" : pick(CHANNELS);
    const { deviceInfo, ipLocation } = getChannelDevice(channel, branchInfo, hasR11, randInt);

    // 55% link to one of the 3 Watchlist Fraud Hubs for clear Network Analysis clusters
    const hub = rng() < 0.55 ? FRAUD_HUBS[i % FRAUD_HUBS.length] : null;
    const counterpartyAccount = hub
      ? hub.account
      : `${randInt(100, 999)}-${randInt(0, 9)}-${randInt(10000, 99999)}-${randInt(0, 9)}`;
    const counterpartyBank = hub ? hub.bank : pick(OTHER_BANKS);
    const counterpartyName = hub ? hub.name : `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;

    const status: AlertStatus = isToday
      ? i % 5 === 0
        ? "FROZEN"
        : i % 4 === 0
          ? "INVESTIGATING"
          : i % 6 === 0
            ? "RESOLVED_SAFE"
            : "OPEN"
      : pick(["FROZEN", "CONFIRMED_FRAUD", "RESOLVED_SAFE", "RESOLVED_SAFE", "INVESTIGATING", "OPEN"]);

    const humanLabel =
      status === "FROZEN" || status === "CONFIRMED_FRAUD"
        ? "TRUE_POSITIVE"
        : status === "RESOLVED_SAFE"
          ? "FALSE_POSITIVE"
          : "PENDING";

    const assignedTo = status === "OPEN" ? null : pick(MOCK_OPERATORS);
    const resolutionMins = status !== "OPEN" ? randInt(3, 11) : 0;
    const updatedAtIso =
      status !== "OPEN"
        ? new Date(Math.min(Date.now(), ts.getTime() + resolutionMins * 60 * 1000)).toISOString()
        : ts.toISOString();

    const detectionModule =
      hasR11 || selectedRules.some((r) => r.code === "#10")
        ? MOCK_MODULES[2]
        : channel === "ATM Pool" || channel === "Teller (CBS)"
          ? MOCK_MODULES[3]
          : selectedRules.some((r) => ["#3", "#4", "#5", "#9"].includes(r.code))
            ? MOCK_MODULES[0]
            : MOCK_MODULES[1];

    const dailyAvgBase = Math.max(400, Math.round(((profile.min + profile.max) / 2) * 6));
    const history30d = Array.from({ length: 30 }, (_, idx) => {
      const d = new Date(ts);
      d.setDate(d.getDate() - (29 - idx));
      const isTodayBar = idx === 29;
      return {
        date: getLocalDateKey(d),
        dayLabel: `${d.getDate()}/${d.getMonth() + 1}`,
        totalAmount: isTodayBar ? amount : Math.round(dailyAvgBase * (0.6 + rng() * 0.8)),
        txCount: isTodayBar ? txCountInWindow : randInt(2, 7),
        isAnomaly: isTodayBar,
      };
    });

    const recentTransactions = [
      {
        txId: `DTX-${8100000 + i * 10 + 1}`,
        timestamp: ts.toISOString(),
        direction,
        amount: Math.round(amount / Math.max(1, Math.min(txCountInWindow, 3))),
        counterparty: `${counterpartyName} (${counterpartyBank})`,
        channel,
        isSuspicious: true,
      },
      {
        txId: `DTX-${8100000 + i * 10 + 2}`,
        timestamp: new Date(ts.getTime() - 5 * 60 * 1000).toISOString(),
        direction,
        amount: Math.round(amount / Math.max(1, Math.min(txCountInWindow, 4))),
        counterparty: `${counterpartyName} (${counterpartyBank})`,
        channel,
        isSuspicious: true,
      },
      {
        txId: `DTX-${8100000 + i * 10 + 3}`,
        timestamp: new Date(ts.getTime() - 28 * 60 * 60 * 1000).toISOString(),
        direction: "DEPOSIT" as const,
        amount: randInt(profile.min, profile.max),
        counterparty: "ลูกค้าทั่วไป (PromptPay QR)",
        channel: "Mobile PromptPay",
        isSuspicious: false,
      },
    ];

    alerts.push({
      id: `ALR-${datePart}-${String(1001 + i).padStart(4, "0")}`,
      txId: `DTX-${8100000 + i * 10}`,
      businessDate,
      timestamp: ts.toISOString(),
      direction,
      detectionModule: detectionModule.code,
      detectionModuleLabel: detectionModule.label,
      accountNo: `020-${(i % 9) + 1}-${String(14200 + i * 317).slice(0, 5)}-${i % 10}`,
      accountName: `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[(i * 3) % LAST_NAMES.length]}`,
      accountType: ACCOUNT_TYPES[i % ACCOUNT_TYPES.length],
      accountAgeDays,
      branch: branchInfo.branch,
      province: branchInfo.province,
      counterpartyAccount,
      counterpartyBank,
      counterpartyName,
      kyc: {
        occupation: profile.occupation,
        phone: `08${(i % 8) + 1}-XXX-${String(1200 + i * 73).slice(0, 4)}`,
        nationalIdMasked: `1-${1100 + i}-XXXXX-${10 + (i % 80)}-${i % 10}`,
        kycRiskRating: accountAgeDays < 30 ? "HIGH (บัญชีใหม่)" : riskLevel === "CRITICAL" ? "MEDIUM" : "LOW",
        monthlyDeclaredIncome: `${(randInt(15, 35) * 1000).toLocaleString("th-TH")} บ./เดือน`,
        accountAgeDays,
        branch: branchInfo.branch,
        province: branchInfo.province,
      },
      history30d,
      recentTransactions,
      amount,
      avgMonthlyAmount: Math.round(((profile.min + profile.max) / 2) * 55),
      txCountInWindow,
      remainingBalance,
      normalBehavior: `ปกติรับโอนครั้งละ ${profile.min}–${profile.max} บ. (${profile.occupation})`,
      todayBehavior:
        direction === "WITHDRAW" && hasR2
          ? `ถอน/โอนออกรัว ${txCountInWindow} ครั้งติดกัน เหลือติดบัญชี ${remainingBalance} บ.`
          : direction === "DEPOSIT"
            ? `เงินเข้าผิดปกติ ${txCountInWindow} ครั้ง รวม ${amount.toLocaleString("th-TH")} บ.`
            : `โอนออกผิดปกติ ${txCountInWindow} ครั้ง รวม ${amount.toLocaleString("th-TH")} บ.`,
      channel,
      deviceInfo,
      ipLocation,
      matchedRuleCount: triggeredRules.length,
      totalRuleCount: MOCK_RULES.length,
      matchedRuleCodes: triggeredRules.map((r) => r.code),
      primaryRuleCode: triggeredRules[0].code,
      primaryRuleLabel: triggeredRules[0].shortName,
      riskScore,
      riskLevel,
      status,
      humanLabel,
      triggeredRules,
      analystNote:
        status === "FROZEN"
          ? "จำลองการอายัดบัญชีชั่วคราวเนื่องจากเข้าเงื่อนไขบัญชีม้าหลายข้อ"
          : status === "CONFIRMED_FRAUD"
            ? "ยืนยันพฤติกรรมเข้าข่ายบัญชีม้า (ข้อมูลจำลอง)"
            : status === "RESOLVED_SAFE"
              ? "โทรสอบถามเจ้าของบัญชีแล้ว เป็นการค้าขายปกติ"
              : status === "INVESTIGATING"
                ? "อยู่ระหว่างตรวจสอบหลักฐานเพิ่มเติม"
                : "",
      source: "MOCK_DATASET",
      assignedTo,
      auditLog: [
        ...(status !== "OPEN"
          ? [
              {
                timestamp: updatedAtIso,
                operator: assignedTo || MOCK_OPERATORS[0],
                action:
                  status === "FROZEN"
                    ? "จำลองอายัดบัญชีชั่วคราว"
                    : status === "CONFIRMED_FRAUD"
                      ? "ยืนยันทุจริต / เข้าเงื่อนไข"
                      : status === "RESOLVED_SAFE"
                        ? "ยืนยันรายการปกติ"
                        : "รับเรื่องตรวจสอบ",
                fromStatus: "OPEN" as AlertStatus,
                toStatus: status,
                note:
                  status === "FROZEN"
                    ? "จำลองการอายัดบัญชีชั่วคราว (Demo Simulation)"
                    : "อัปเดตสถานะในชุดข้อมูลจำลอง",
              },
            ]
          : []),
        {
          timestamp: ts.toISOString(),
          operator: "SYSTEM (Mock Rule Engine)",
          action: "สร้างรายการแจ้งเตือนอัตโนมัติ",
          fromStatus: null,
          toStatus: "OPEN" as AlertStatus,
          note: `ตรวจพบเข้าข่าย ${triggeredRules.length} เงื่อนไข (${triggeredRules.map((r) => r.code).join(", ")})`,
        },
      ],
      updatedAt: updatedAtIso,
    });
  }

  alerts.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return alerts;
}

export const MOCK_ALERTS: FraudAlert[] = generateInitialMockAlerts();

export const MOCK_META: MetaResponse = {
  rules: MOCK_RULES,
  channels: CHANNELS,
  riskLevels: ["CRITICAL", "HIGH", "MEDIUM", "LOW"],
  statuses: ["OPEN", "INVESTIGATING", "FROZEN", "CONFIRMED_FRAUD", "RESOLVED_SAFE"],
};

export function createMockAlertsResponse(
  alerts: FraudAlert[],
  total: number,
  limit: number,
  offset: number
): AlertsResponse {
  return { items: alerts, total, limit, offset };
}

export function createMockSummary(
  businessDate: string,
  alerts: FraudAlert[],
  simulatorEnabled = false
): SummaryResponse {
  const scope =
    businessDate && businessDate !== "ALL"
      ? alerts.filter((a) => a.businessDate === businessDate)
      : alerts;

  const dateCounts = new Map<string, number>();
  for (const a of alerts) {
    dateCounts.set(a.businessDate, (dateCounts.get(a.businessDate) || 0) + 1);
  }
  const availableDates = Array.from(dateCounts.entries())
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => b.date.localeCompare(a.date));

  return {
    businessDate,
    availableDates,
    totalAlerts: scope.length,
    openCount: scope.filter((a) => a.status === "OPEN").length,
    investigatingCount: scope.filter((a) => a.status === "INVESTIGATING").length,
    frozenCount: scope.filter((a) => a.status === "FROZEN").length,
    confirmedFraudCount: scope.filter((a) => a.status === "CONFIRMED_FRAUD").length,
    resolvedSafeCount: scope.filter((a) => a.status === "RESOLVED_SAFE").length,
    riskBreakdown: {
      CRITICAL: scope.filter((a) => a.riskLevel === "CRITICAL").length,
      HIGH: scope.filter((a) => a.riskLevel === "HIGH").length,
      MEDIUM: scope.filter((a) => a.riskLevel === "MEDIUM").length,
      LOW: scope.filter((a) => a.riskLevel === "LOW").length,
    },
    totalAtRiskAmount: scope
      .filter((a) => a.status !== "RESOLVED_SAFE")
      .reduce((s, a) => s + a.amount, 0),
    byRule: MOCK_RULES.map((r) => ({
      ...r,
      count: scope.filter((a) => a.matchedRuleCodes.includes(r.code)).length,
    })),
    byModule: MOCK_MODULES.map((m) => ({
      ...m,
      count: scope.filter((a) => a.detectionModule === m.code).length,
    })),
    simulator: { enabled: simulatorEnabled, intervalMs: 5000, connectedClients: 0 },
    generatedAt: new Date().toISOString(),
  };
}

export function createMockNetwork(businessDate: string, alerts: FraudAlert[]): NetworkResponse {
  const scope =
    businessDate && businessDate !== "ALL"
      ? alerts.filter((a) => a.businessDate === businessDate)
      : alerts;

  const byHub = new Map<
    string,
    { hubAccount: string; hubName: string; hubBank: string; alerts: FraudAlert[] }
  >();
  for (const a of scope) {
    if (!a.counterpartyAccount || a.counterpartyAccount === "-") continue;
    if (!byHub.has(a.counterpartyAccount)) {
      byHub.set(a.counterpartyAccount, {
        hubAccount: a.counterpartyAccount,
        hubName: a.counterpartyName,
        hubBank: a.counterpartyBank,
        alerts: [],
      });
    }
    byHub.get(a.counterpartyAccount)!.alerts.push(a);
  }

  const clusters = Array.from(byHub.values())
    .filter((c) => c.alerts.length >= 2)
    .map((c, idx) => {
      const totalAmount = c.alerts.reduce((s, a) => s + a.amount, 0);
      const atRiskAmount = c.alerts
        .filter((a) => a.status !== "RESOLVED_SAFE")
        .reduce((s, a) => s + a.amount, 0);
      return {
        clusterId: `RING-${String(idx + 1).padStart(2, "0")}`,
        hubAccount: c.hubAccount,
        hubName: c.hubName,
        hubBank: c.hubBank,
        linkedAccountCount: c.alerts.length,
        totalAmount,
        atRiskAmount,
        maxRiskScore: Math.max(...c.alerts.map((a) => a.riskScore)),
        frozenCount: c.alerts.filter((a) => a.status === "FROZEN").length,
        openCount: c.alerts.filter((a) => a.status === "OPEN").length,
        cashoutDestinations: [
          {
            id: `CASHOUT-${idx + 1}-A`,
            label: "บัญชีพักเงินชั้นที่ 2 (จำลอง)",
            accountNo: `88${idx + 1}-4-${41029 + idx * 137}-9`,
            bank: "ธนาคารไทยพาณิชย์ (SCB)",
            amount: Math.round(totalAmount * 0.62),
          },
          {
            id: `CASHOUT-${idx + 1}-B`,
            label: "กระเป๋าแลกเปลี่ยน / ATM ถอนสด (จำลอง)",
            accountNo: `OTC-WALLET-${String(idx + 1).padStart(2, "0")}`,
            bank: "Cross-Border / Cash-out",
            amount: Math.round(totalAmount * 0.38),
          },
        ],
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
            label: `ผู้โอนต้นทาง #${aIdx + 1} (จำลอง)`,
            accountNo: `10${(aIdx % 9) + 1}-${(idx % 9) + 1}-${30210 + aIdx * 89}-${(aIdx + idx) % 10}`,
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
