// 12 เงื่อนไขตรวจจับบัญชีม้า (อ้างอิง Rule #1 Volume, #2 Velocity, #3 - #12)
export const MULE_RULES = [
  {
    id: 1,
    code: "#1",
    shortName: "Volume (ยอดเงินผิดปกติ)",
    name: "Rule #1 Volume: ยอดโอนเข้า/ออกสูงกว่าพฤติกรรมปกติมาก (เช่น ปกติ 70–90 บ. กระโดดเป็น 3,000+ บ.)",
    category: "Volume",
    weight: 20,
    enabled: true,
    thresholdValue: 5,
    thresholdUnit: "เท่าของค่าเฉลี่ย 30 วัน",
    sampleDetail: (ctx) =>
      `ปกติครั้งละ ${ctx.normalTicketMin}–${ctx.normalTicketMax} บ. (${ctx.occupation}) แต่วันนี้ยอดกระโดดเป็น ~${ctx.todayTicketAvg.toLocaleString("th-TH")} บ./ครั้ง`,
  },
  {
    id: 2,
    code: "#2",
    shortName: "Velocity (โอนรัวถี่ผิดปกติ)",
    name: "Rule #2 Velocity: ทำรายการถี่รัวๆ 10–20+ ครั้งติดกัน (เช่น โอนออกรัวจนหมดบัญชี)",
    category: "Velocity",
    weight: 22,
    enabled: true,
    thresholdValue: 10,
    thresholdUnit: "ครั้ง / 30 นาที",
    sampleDetail: (ctx) =>
      `ทำรายการต่อเนื่อง ${ctx.txCountInWindow} ครั้งใน ${randInt(8, 22)} นาที ยอดคงเหลือเหลือ ${ctx.remainingBalance.toLocaleString("th-TH")} บ.`,
  },
  {
    id: 3,
    code: "#3",
    shortName: "Pass-through (รับแล้วโอนออกทันที)",
    name: "Rule #3 Pass-through: รับเงินเข้าแล้วโอนออกเกือบทั้งหมด (> 90%) ภายในไม่กี่นาที",
    category: "พฤติกรรมบัญชีม้า",
    weight: 18,
    enabled: true,
    thresholdValue: 90,
    thresholdUnit: "% ภายใน 15 นาที",
    sampleDetail: () => `รับโอนเข้าและโอนออก ${randInt(92, 99)}% ภายใน ${randInt(2, 10)} นาที`,
  },
  {
    id: 4,
    code: "#4",
    shortName: "Fan-in (รับจากผู้เสียหายหลายราย)",
    name: "Rule #4 Fan-in: รับโอนจากหลายบัญชีต้นทางที่ไม่เคยมีประวัติร่วมกัน",
    category: "เครือข่ายบัญชีม้า",
    weight: 15,
    enabled: true,
    thresholdValue: 5,
    thresholdUnit: "บัญชีต้นทาง / ชม.",
    sampleDetail: () => `รับโอนจาก ${randInt(6, 18)} บัญชีต้นทางไม่ซ้ำหน้าภายใน 1 ชม.`,
  },
  {
    id: 5,
    code: "#5",
    shortName: "Fan-out (โอนกระจายหลายปลายทาง)",
    name: "Rule #5 Fan-out: โอนกระจายออกหลายบัญชีปลายทางต่างธนาคารต่อเนื่อง",
    category: "เครือข่ายบัญชีม้า",
    weight: 15,
    enabled: true,
    thresholdValue: 4,
    thresholdUnit: "บัญชีปลายทาง / ชม.",
    sampleDetail: () => `โอนออกกระจายไปยัง ${randInt(4, 12)} บัญชีปลายทางต่างธนาคาร`,
  },
  {
    id: 6,
    code: "#6",
    shortName: "Smurfing (แตกยอด < 50,000)",
    name: "Rule #6 Smurfing: แตกยอดโอนต่ำกว่า 50,000 บาทติดกันเพื่อหลบสแกนใบหน้า",
    category: "รูปแบบการโอน",
    weight: 16,
    enabled: true,
    thresholdValue: 50000,
    thresholdUnit: "บาท (แตกยอดติดกัน)",
    sampleDetail: () => `โอนยอด 49,000–49,900 บาท จำนวน ${randInt(3, 8)} ครั้งติดกัน`,
  },
  {
    id: 7,
    code: "#7",
    shortName: "New Account (บัญชีเปิดใหม่)",
    name: "Rule #7 New Account: บัญชีเปิดใหม่ (< 30 วัน) แต่มีเงินหมุนเวียนสูงผิดปกติ",
    category: "ลักษณะบัญชี",
    weight: 14,
    enabled: true,
    thresholdValue: 30,
    thresholdUnit: "วัน (อายุบัญชี)",
    sampleDetail: (ctx) =>
      `อายุบัญชีเพียง ${ctx.accountAgeDays} วัน แต่มีเงินหมุนเวียนสะสม ${randInt(220, 890)},000 บาท`,
  },
  {
    id: 8,
    code: "#8",
    shortName: "Dormant Wake-up (บัญชีนิ่งกลับมาโอน)",
    name: "Rule #8 Dormant Wake-up: บัญชีไม่มีความเคลื่อนไหวมานาน อยู่ๆ มีธุรกรรมรัวๆ",
    category: "ผิดพฤติกรรมเดิม",
    weight: 14,
    enabled: true,
    thresholdValue: 180,
    thresholdUnit: "วัน (ไม่มีความเคลื่อนไหว)",
    sampleDetail: (ctx) =>
      `บัญชีนิ่งมา ${randInt(5, 14)} เดือน แต่วันนี้มีรายการรวดเดียว ${ctx.txCountInWindow} ครั้ง`,
  },
  {
    id: 9,
    code: "#9",
    shortName: "Watchlist (เชื่อมโยงบัญชีเฝ้าระวัง)",
    name: "Rule #9 Watchlist: เชื่อมโยงบัญชีปลายทางใน Watchlist / กลุ่มบัญชีม้า",
    category: "เครือข่ายบัญชีม้า",
    weight: 22,
    enabled: true,
    thresholdValue: 1,
    thresholdUnit: "บัญชีตรง Watchlist",
    sampleDetail: () =>
      `บัญชีปลายทางตรงกับกลุ่มเฝ้าระวังระดับ ${pick(["สีแดง (Confirmed Mule)", "สีส้ม (Suspected Ring)"])}`,
  },
  {
    id: 10,
    code: "#10",
    shortName: "Device Takeover (เปลี่ยนเครื่องโอนทันที)",
    name: "Rule #10 Device Takeover: เปลี่ยนอุปกรณ์/ซิมใหม่บน Mobile แล้วโอนออกทันที",
    category: "ความปลอดภัยอุปกรณ์",
    weight: 16,
    enabled: true,
    thresholdValue: 10,
    thresholdUnit: "นาทีหลังเปลี่ยนเครื่อง",
    sampleDetail: () => `ลงทะเบียนเครื่องใหม่และโอนออกภายใน ${randInt(2, 8)} นาที`,
  },
  {
    id: 11,
    code: "#11",
    shortName: "Geo/IP Risk (พิกัด/IP เสี่ยงชายแดน)",
    name: "Rule #11 Geo/IP Risk: เข้าใช้งานจาก IP ต่างประเทศหรือพื้นที่เสี่ยงชายแดน",
    category: "ความปลอดภัยอุปกรณ์",
    weight: 18,
    enabled: true,
    thresholdValue: 1,
    thresholdUnit: "IP ต่างประเทศ/VPN",
    sampleDetail: () =>
      `ตรวจพบ IP จาก ${pick(["ปอยเปต (กัมพูชา)", "ท่าขี้เหล็ก (เมียนมา)", "VPN Exit Node ต่างประเทศ"])}`,
  },
  {
    id: 12,
    code: "#12",
    shortName: "Off-Hours (ทำรายการยามวิกาล)",
    name: "Rule #12 Off-Hours: ทำธุรกรรมยอดสูงช่วงเวลา 00:00–04:30 น. ผิดเวลาปกติ",
    category: "ผิดพฤติกรรมเดิม",
    weight: 10,
    enabled: true,
    thresholdValue: 4,
    thresholdUnit: "ชั่วโมงช่วงวิกาล (00-04 น.)",
    sampleDetail: () =>
      `ปกติทำรายการช่วงกลางวัน แต่วันนี้ทำรายการเวลา 0${randInt(0, 4)}:${String(randInt(10, 59)).padStart(2, "0")} น.`,
  },
];

export const DETECTION_MODULES = [
  { code: "MULE_ACCOUNT", label: "ตรวจจับบัญชีม้า (Mule)" },
  { code: "BEHAVIOR_ANOMALY", label: "พฤติกรรมผิดปกติ (Volume/Velocity)" },
  { code: "ACCOUNT_TAKEOVER", label: "เสี่ยงยึดบัญชี/อุปกรณ์ (ATO)" },
  { code: "CHANNEL_ANOMALY", label: "ผิดปกติช่องทาง ATM/Teller" },
];

export const MULE_RULES_MAP = Object.fromEntries(MULE_RULES.map((r) => [r.code, r]));

// Channels matching BAAC CBS architecture diagram
export const CHANNELS = [
  "Mobile PromptPay",
  "ATM Pool",
  "Teller (CBS)",
  "A-Mobile Plus",
  "Internet Banking",
];

const CUSTOMER_PROFILES = [
  { occupation: "ร้านขายข้าวแกง/อาหารตามสั่ง", min: 60, max: 95 },
  { occupation: "ร้านขายของชำชุมชน", min: 45, max: 120 },
  { occupation: "เกษตรกรขายผลผลิตตลาดนัด", min: 80, max: 250 },
  { occupation: "ร้านกาแฟ/น้ำปั่นรายย่อย", min: 40, max: 85 },
  { occupation: "เกษตรกรรายย่อย (รับเงินเป็นรอบ)", min: 500, max: 2500 },
  { occupation: "รับจ้างทั่วไป", min: 300, max: 700 },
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
  { branch: "สาขาร้อยเอ็ด", province: "ร้อยเอ็ด" },
  { branch: "สาขาชลบุรี", province: "ชลบุรี" },
  { branch: "สาขานครสวรรค์", province: "นครสวรรค์" },
  { branch: "สาขาสุราษฎร์ธานี", province: "สุราษฎร์ธานี" },
];

const ACCOUNT_TYPES = [
  "ออมทรัพย์ทวีโชค",
  "เงินฝากออมทรัพย์เกษตรกร",
  "บัญชีเงินกู้เพื่อการเกษตร",
  "เงินฝากออมทรัพย์พิเศษ",
];

const FIRST_NAMES = [
  "สมชาย",
  "สมหญิง",
  "วิชัย",
  "ประเสริฐ",
  "สุภาพร",
  "ณัฐพงษ์",
  "กัญญา",
  "ธนากร",
  "วรรณา",
  "อภิชาติ",
  "จารุวรรณ",
  "สุรศักดิ์",
  "นภาพร",
  "เกรียงไกร",
  "พรทิพย์",
  "ชวลิต",
];

const LAST_NAMES = [
  "ใจดี",
  "รักษ์เกษตร",
  "ศรีสุวรรณ",
  "ทองคำ",
  "มั่งมี",
  "สุขสวัสดิ์",
  "วงศ์ไชย",
  "พัฒนา",
  "เจริญผล",
  "บุญมา",
  "แสงทอง",
  "พิทักษ์ไทย",
];

// Shared Fraudster Hub accounts so Link/Network Analysis detects real mule rings!
const FRAUD_RING_HUBS = [
  { account: "408-9-88120-4", bank: "ธนาคารกสิกรไทย (KBANK)", name: "นายนิรันดร์ เงินไว (Watchlist #A1)" },
  { account: "712-4-55209-1", bank: "ธนาคารไทยพาณิชย์ (SCB)", name: "น.ส.สุภาวดี โอนเร็ว (Watchlist #B4)" },
  { account: "209-1-66432-8", bank: "TrueMoney Wallet (PromptPay)", name: "กระเป๋ารวมยอด #W09 (Watchlist #C2)" },
];

const COUNTERPARTY_BANKS = [
  "ธนาคารกสิกรไทย (KBANK)",
  "ธนาคารไทยพาณิชย์ (SCB)",
  "ธนาคารกรุงไทย (KTB)",
  "ธนาคารกรุงเทพ (BBL)",
  "ธนาคารกรุงศรีอยุธยา (BAY)",
  "ธ.ก.ส. (BAAC)",
  "TrueMoney Wallet (PromptPay)",
];

const MOBILE_DEVICES = [
  "Android 14 · Samsung Galaxy A55 (New Device)",
  "iOS 18 · iPhone 15 (Unrecognized)",
  "Android 13 · Redmi Note 12 (Emulator Flag)",
  "Android 14 · OPPO Reno 11",
  "iOS 17 · iPhone 13",
];

const WEB_DEVICES = [
  "Chrome 131 · Windows 11 (Unrecognized)",
  "Safari 18 · macOS Sonoma",
  "Edge 130 · Windows 10 (New Browser)",
];

const BORDER_RISK_LOCATIONS = [
  "ปอยเปต, กัมพูชา (IP: 103.216.xx.xx)",
  "ท่าขี้เหล็ก, เมียนมา (IP: 45.130.xx.xx)",
  "กรุงเทพมหานคร (VPN Exit Node)",
];

function getChannelDeviceAndLocation(channel, branchInfo, hasGeoRisk) {
  if (channel === "ATM Pool") {
    return {
      deviceInfo: `BAAC ATM Pool Terminal #${randInt(1000, 9999)} (${branchInfo.branch})`,
      ipLocation: hasGeoRisk
        ? `ตู้ ATM พื้นที่ชายแดน (ต่างจังหวัดผิดปกติ)`
        : `${branchInfo.province} (ATM Network)`,
    };
  }
  if (channel === "Teller (CBS)") {
    return {
      deviceInfo: `CBS Teller Terminal #${String(randInt(1, 99)).padStart(3, "0")} (${branchInfo.branch})`,
      ipLocation: `${branchInfo.branch}, ${branchInfo.province} (CBS Intranet)`,
    };
  }
  if (channel === "Internet Banking") {
    return {
      deviceInfo: pick(WEB_DEVICES),
      ipLocation: hasGeoRisk
        ? pick(BORDER_RISK_LOCATIONS)
        : `${branchInfo.province} (Home Broadband)`,
    };
  }
  return {
    deviceInfo: pick(MOBILE_DEVICES),
    ipLocation: hasGeoRisk
      ? pick(BORDER_RISK_LOCATIONS)
      : `${branchInfo.province} (${pick(["Mobile 5G", "Mobile 4G"])})`,
  };
}

let seqCounter = 1001;

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function formatLocalDateKey(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatBaacAccount() {
  return `020-${randInt(1, 9)}-${randInt(10000, 99999)}-${randInt(0, 9)}`;
}

function formatCounterpartyAccount() {
  return `${randInt(100, 999)}-${randInt(0, 9)}-${randInt(10000, 99999)}-${randInt(0, 9)}`;
}

export function scoreToRiskLevel(score) {
  if (score >= 80) return "CRITICAL";
  if (score >= 60) return "HIGH";
  if (score >= 38) return "MEDIUM";
  return "LOW";
}

export function generateAlert({ timestamp = new Date(), forcedRisk = null, initialStatus = null, rules = MULE_RULES } = {}) {
  const idNum = seqCounter++;
  const businessDate = formatLocalDateKey(timestamp);
  const datePart = businessDate.replace(/-/g, "");
  const branchInfo = pick(BRANCHES);
  const profile = pick(CUSTOMER_PROFILES);

  const allRules = Array.isArray(rules) && rules.length > 0 ? rules : MULE_RULES;
  const enabledRules = allRules.filter((r) => r.enabled !== false);
  const activePool = enabledRules.length > 0 ? enabledRules : allRules;

  let matchedCount;
  if (forcedRisk === "CRITICAL") matchedCount = randInt(5, 7);
  else if (forcedRisk === "HIGH") matchedCount = randInt(3, 5);
  else if (forcedRisk === "MEDIUM") matchedCount = randInt(2, 3);
  else if (forcedRisk === "LOW") matchedCount = 1;
  else {
    const roll = Math.random();
    if (roll < 0.28) matchedCount = randInt(5, 7);
    else if (roll < 0.6) matchedCount = randInt(3, 5);
    else if (roll < 0.86) matchedCount = randInt(2, 3);
    else matchedCount = 1;
  }
  matchedCount = Math.min(matchedCount, activePool.length);

  const rule1 = activePool.find((r) => r.code === "#1");
  const rule2 = activePool.find((r) => r.code === "#2");
  const remainingPool = shuffle(activePool.filter((r) => r.code !== "#1" && r.code !== "#2"));
  const scenarioRoll = Math.random();
  let direction = "WITHDRAW";
  let pickedRules;

  if (scenarioRoll < 0.42 && rule1) {
    // Scenario A: Deposit + jump (70-90 -> 3,000+ repeatedly)
    direction = "DEPOSIT";
    pickedRules = [rule1, ...remainingPool.slice(0, Math.max(0, matchedCount - 1))];
  } else if (scenarioRoll < 0.82 && rule2) {
    // Scenario B: Withdraw - rapid 10-20x drain to ~0
    direction = "WITHDRAW";
    pickedRules = [rule2, ...remainingPool.slice(0, Math.max(0, matchedCount - 1))];
  } else {
    direction = pick(["DEPOSIT", "WITHDRAW"]);
    pickedRules = shuffle(activePool).slice(0, matchedCount);
  }
  pickedRules.sort((a, b) => a.id - b.id);

  const hasR1 = pickedRules.some((r) => r.code === "#1");
  const hasR2 = pickedRules.some((r) => r.code === "#2");
  const hasR6 = pickedRules.some((r) => r.code === "#6");
  const hasR7 = pickedRules.some((r) => r.code === "#7");

  const txCountInWindow = hasR2 ? randInt(12, 24) : hasR1 ? randInt(10, 22) : randInt(4, 14);
  const todayTicketAvg = hasR1 ? randInt(2800, 5900) : randInt(4500, 28000);
  const remainingBalance = hasR2 ? randInt(0, 65) : randInt(120, 18500);
  const accountAgeDays = hasR7 ? randInt(4, 26) : randInt(90, 1600);

  const avgMonthlyAmount = Math.round((profile.min + profile.max) / 2) * randInt(40, 90);
  let amount;
  if (hasR6) {
    amount = pick([49500, 49800, 49900]) * randInt(2, 4);
  } else if (hasR1) {
    amount = todayTicketAvg * txCountInWindow;
  } else if (hasR2) {
    amount = randInt(3500, 14000) * txCountInWindow;
  } else {
    amount = randInt(25, 240) * 1000;
  }

  const ctx = {
    occupation: profile.occupation,
    normalTicketMin: profile.min,
    normalTicketMax: profile.max,
    todayTicketAvg,
    txCountInWindow,
    remainingBalance,
    accountAgeDays,
  };

  const triggeredRules = pickedRules.map((r) => ({
    id: r.id,
    code: r.code,
    shortName: r.shortName,
    name: r.name,
    category: r.category,
    weight: r.weight,
    detail:
      typeof r.sampleDetail === "function"
        ? r.sampleDetail(ctx)
        : `เข้าเกณฑ์ ${r.shortName} (Threshold: ${r.thresholdValue ?? 1} ${r.thresholdUnit ?? "ครั้ง"})`,
  }));

  const rawScore = triggeredRules.reduce((sum, r) => sum + r.weight, 0);
  const riskScore = Math.min(99, Math.max(20, rawScore));
  const riskLevel = scoreToRiskLevel(riskScore);
  const primaryRule = triggeredRules[0];

  const normalBehavior = `ปกติรับโอนครั้งละ ${profile.min}–${profile.max} บ. (${profile.occupation})`;
  const todayBehavior =
    direction === "WITHDRAW" && hasR2
      ? `ถอน/โอนออกรัว ${txCountInWindow} ครั้งติดกัน เหลือติดบัญชี ${remainingBalance} บ.`
      : direction === "DEPOSIT" && hasR1
        ? `เงินเข้ากระโดดเป็น ~${todayTicketAvg.toLocaleString("th-TH")} บ./ครั้ง ถี่ ${txCountInWindow} ครั้ง`
        : `${direction === "DEPOSIT" ? "เงินเข้า +" : "เงินออก -"} ${txCountInWindow} ครั้ง รวม ${amount.toLocaleString("th-TH")} บ.`;

  const channel = pickedRules.some((r) => r.code === "#10") ? "Mobile PromptPay" : pick(CHANNELS);

  const detectionModule = pickedRules.some((r) => r.code === "#10" || r.code === "#11")
    ? "ACCOUNT_TAKEOVER"
    : channel === "ATM Pool" || channel === "Teller (CBS)"
      ? "CHANNEL_ANOMALY"
      : pickedRules.some((r) => r.code === "#3" || r.code === "#4" || r.code === "#5" || r.code === "#9")
        ? "MULE_ACCOUNT"
        : "BEHAVIOR_ANOMALY";

  const moduleMeta =
    DETECTION_MODULES.find((m) => m.code === detectionModule) || DETECTION_MODULES[0];

  const defaultStatus =
    initialStatus ||
    (riskLevel === "CRITICAL"
      ? pick(["OPEN", "OPEN", "OPEN", "FROZEN"])
      : riskLevel === "HIGH"
        ? pick(["OPEN", "OPEN", "INVESTIGATING"])
        : pick(["OPEN", "OPEN", "RESOLVED_SAFE"]));

  // 45% of high-risk alerts link to a shared Fraud Ring Hub for Network Analysis
  const linkedHub = Math.random() < 0.45 ? pick(FRAUD_RING_HUBS) : null;
  const counterpartyAccount = linkedHub ? linkedHub.account : formatCounterpartyAccount();
  const counterpartyBank = linkedHub ? linkedHub.bank : pick(COUNTERPARTY_BANKS);
  const counterpartyName = linkedHub ? linkedHub.name : `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;

  // Generate 30-day historical baseline daily volume + recent transactions for Case Investigation
  const dailyAvgBase = Math.max(250, Math.round(((profile.min + profile.max) / 2) * randInt(4, 9)));
  const history30d = Array.from({ length: 30 }, (_, idx) => {
    const d = new Date(timestamp);
    d.setDate(d.getDate() - (29 - idx));
    const isTodayBar = idx === 29;
    return {
      date: formatLocalDateKey(d),
      dayLabel: `${d.getDate()}/${d.getMonth() + 1}`,
      totalAmount: isTodayBar
        ? amount
        : Math.round(dailyAvgBase * (0.55 + Math.random() * 0.9)),
      txCount: isTodayBar ? txCountInWindow : randInt(2, 8),
      isAnomaly: isTodayBar,
    };
  });

  const recentTransactions = [
    {
      txId: `DTX-${randInt(1000000, 9999999)}`,
      timestamp: timestamp.toISOString(),
      direction,
      amount: Math.round(amount / Math.max(1, Math.min(txCountInWindow, 4))),
      counterparty: `${counterpartyName} (${counterpartyBank})`,
      channel,
      isSuspicious: true,
    },
    {
      txId: `DTX-${randInt(1000000, 9999999)}`,
      timestamp: new Date(timestamp.getTime() - 4 * 60 * 1000).toISOString(),
      direction,
      amount: Math.round(amount / Math.max(1, Math.min(txCountInWindow, 5))),
      counterparty: `${counterpartyName} (${counterpartyBank})`,
      channel,
      isSuspicious: true,
    },
    {
      txId: `DTX-${randInt(1000000, 9999999)}`,
      timestamp: new Date(timestamp.getTime() - 26 * 60 * 60 * 1000).toISOString(),
      direction: "DEPOSIT",
      amount: randInt(profile.min, profile.max),
      counterparty: "ลูกค้าทั่วไป (PromptPay QR)",
      channel: "Mobile PromptPay",
      isSuspicious: false,
    },
    {
      txId: `DTX-${randInt(1000000, 9999999)}`,
      timestamp: new Date(timestamp.getTime() - 50 * 60 * 60 * 1000).toISOString(),
      direction: "DEPOSIT",
      amount: randInt(profile.min, profile.max),
      counterparty: "ลูกค้าทั่วไป (PromptPay QR)",
      channel: "Mobile PromptPay",
      isSuspicious: false,
    },
    {
      txId: `DTX-${randInt(1000000, 9999999)}`,
      timestamp: new Date(timestamp.getTime() - 75 * 60 * 60 * 1000).toISOString(),
      direction: "WITHDRAW",
      amount: randInt(300, 1200),
      counterparty: "ถอนเงินสดหน้าตู้ ATM",
      channel: "ATM Pool",
      isSuspicious: false,
    },
  ];

  const kyc = {
    occupation: profile.occupation,
    phone: `08${randInt(1, 9)}-XXX-${randInt(1000, 9999)}`,
    nationalIdMasked: `1-${randInt(1000, 9999)}-XXXXX-${randInt(10, 99)}-${randInt(0, 9)}`,
    kycRiskRating: accountAgeDays < 30 ? "HIGH (บัญชีใหม่)" : pick(["LOW", "LOW", "MEDIUM"]),
    monthlyDeclaredIncome: `${(randInt(12, 35) * 1000).toLocaleString("th-TH")} บ./เดือน`,
    accountAgeDays,
    branch: branchInfo.branch,
    province: branchInfo.province,
  };

  const hasGeoRisk = pickedRules.some((r) => r.code === "#11");
  const { deviceInfo, ipLocation } = getChannelDeviceAndLocation(channel, branchInfo, hasGeoRisk);

  // Realistic resolution timestamp for pre-closed/investigating seed alerts (2–12 mins after alert)
  const resolutionDelayMs =
    defaultStatus !== "OPEN" ? Math.round((2 + Math.random() * 10) * 60 * 1000) : 0;
  const resolvedAtIso =
    defaultStatus !== "OPEN"
      ? new Date(Math.min(Date.now(), timestamp.getTime() + resolutionDelayMs)).toISOString()
      : timestamp.toISOString();

  return {
    id: `ALR-${datePart}-${String(idNum).padStart(4, "0")}`,
    txId: `DTX-${randInt(1000000, 9999999)}`,
    businessDate,
    timestamp: timestamp.toISOString(),
    direction, // "DEPOSIT" (+) or "WITHDRAW" (-)
    detectionModule: moduleMeta.code,
    detectionModuleLabel: moduleMeta.label,
    accountNo: formatBaacAccount(),
    accountName: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`,
    accountType: pick(ACCOUNT_TYPES),
    accountAgeDays,
    branch: branchInfo.branch,
    province: branchInfo.province,
    counterpartyAccount,
    counterpartyBank,
    counterpartyName,
    kyc,
    history30d,
    recentTransactions,
    amount,
    avgMonthlyAmount,
    txCountInWindow,
    remainingBalance,
    normalBehavior,
    todayBehavior,
    channel,
    deviceInfo,
    ipLocation,
    matchedRuleCount: triggeredRules.length,
    totalRuleCount: activePool.length,
    matchedRuleCodes: triggeredRules.map((r) => r.code),
    primaryRuleCode: primaryRule.code,
    primaryRuleLabel: primaryRule.shortName,
    riskScore,
    riskLevel,
    status: defaultStatus,
    humanLabel:
      defaultStatus === "CONFIRMED_FRAUD" || defaultStatus === "FROZEN"
        ? "TRUE_POSITIVE"
        : defaultStatus === "RESOLVED_SAFE"
          ? "FALSE_POSITIVE"
          : "PENDING",
    triggeredRules,
    analystNote:
      defaultStatus === "FROZEN"
        ? "เข้าเงื่อนไขบัญชีม้าชัดเจน อายัดบัญชีชั่วคราวแล้ว"
        : defaultStatus === "RESOLVED_SAFE"
          ? "โทรสอบถามแล้ว ลูกค้าค้าขายจริง ไม่ใช่บัญชีม้า"
          : "",
    source: "KAFKA_ALERT",
    assignedTo:
      defaultStatus === "INVESTIGATING" || defaultStatus === "FROZEN" || defaultStatus === "CONFIRMED_FRAUD"
        ? pick(["OP-101 พิมพ์ชนก", "OP-102 ธนวัฒน์", "OP-103 กมลชนก"])
        : null,
    auditLog: [
      {
        timestamp: timestamp.toISOString(),
        operator: "SYSTEM (Model)",
        action: "สร้างรายการแจ้งเตือนอัตโนมัติ",
        fromStatus: null,
        toStatus: "OPEN",
        note: `ตรวจพบเข้าข่าย ${triggeredRules.length} เงื่อนไข (${triggeredRules.map((r) => r.code).join(", ")})`,
      },
      ...(defaultStatus !== "OPEN"
        ? [
          {
            timestamp: resolvedAtIso,
            operator: pick(["OP-101 พิมพ์ชนก", "OP-102 ธนวัฒน์"]),
            action:
              defaultStatus === "FROZEN"
                ? "อายัดบัญชีชั่วคราว"
                : defaultStatus === "CONFIRMED_FRAUD"
                  ? "ยืนยันทุจริต / เข้าเงื่อนไข"
                  : defaultStatus === "RESOLVED_SAFE"
                    ? "ยืนยันรายการปกติ"
                    : "รับเรื่องตรวจสอบ",
            fromStatus: "OPEN",
            toStatus: defaultStatus,
            note:
              defaultStatus === "FROZEN"
                ? "เข้าเงื่อนไขชัดเจน อายัดบัญชีชั่วคราวแล้ว"
                : defaultStatus === "CONFIRMED_FRAUD"
                  ? "ยืนยันพฤติกรรมเข้าข่ายบัญชีม้า"
                  : defaultStatus === "RESOLVED_SAFE"
                    ? "โทรสอบถามแล้ว ลูกค้าค้าขายจริง"
                    : "กำลังโทรยืนยันกับเจ้าของบัญชี",
          },
        ]
        : []),
    ],
    metadata: {
      "โมเดลที่ตรวจพบ": moduleMeta.label,
      "Journal Ref": `DTX-${randInt(100000, 999999)}`,
      "จำนวนรายการในช่วงเวลา": `${txCountInWindow} ครั้ง`,
    },
    updatedAt: resolvedAtIso,
  };
}

export function generateSeedAlerts() {
  const now = new Date();
  const alerts = [];

  for (let i = 0; i < 28; i++) {
    const offsetMs = i * randInt(2, 9) * 60 * 1000;
    alerts.push(generateAlert({ timestamp: new Date(now.getTime() - offsetMs) }));
  }

  for (let d = 1; d <= 3; d++) {
    const baseDay = new Date(now);
    baseDay.setDate(baseDay.getDate() - d);
    for (let i = 0; i < 14; i++) {
      const ts = new Date(baseDay);
      ts.setHours(randInt(8, 22), randInt(0, 59), randInt(0, 59), 0);
      alerts.push(
        generateAlert({
          timestamp: ts,
          initialStatus: pick(["CONFIRMED_FRAUD", "FROZEN", "RESOLVED_SAFE", "RESOLVED_SAFE", "OPEN"]),
        })
      );
    }
  }

  alerts.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  return alerts;
}
