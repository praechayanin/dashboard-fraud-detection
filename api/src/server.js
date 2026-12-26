import express from "express";
import cors from "cors";
import { CHANNELS } from "./data/baacGenerator.js";
import { alertStore } from "./store/alertStore.js";
import { telemetryStore } from "./store/telemetryStore.js";

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(
  cors({
    origin: true,
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-API-Key"],
  })
);
app.use(express.json({ limit: "5mb" }));

// Health check
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "baac-mule-fraud-api",
    rulesCount: alertStore.rules.length,
    alertsCount: alertStore.alerts.length,
    demoMode: alertStore.allowDemoSimulator,
    simulatorEnabled: alertStore.simulatorEnabled,
    timestamp: new Date().toISOString(),
  });
});

// Reference metadata (dynamic rules, detection modules, channels, statuses)
app.get("/api/meta", (_req, res) => {
  res.json({
    rules: alertStore.rules.map(({ id, code, shortName, name, category, weight }) => ({
      id,
      code,
      shortName,
      name,
      category,
      weight,
    })),
    modules: alertStore.modules,
    channels: CHANNELS,
    riskLevels: ["CRITICAL", "HIGH", "MEDIUM", "LOW"],
    statuses: ["OPEN", "INVESTIGATING", "FROZEN", "CONFIRMED_FRAUD", "RESOLVED_SAFE"],
  });
});

// List all rules with live performance stats, model metadata & rule change history
app.get("/api/rules", (req, res) => {
  const rules = alertStore.getRulesWithStats(req.query.businessDate || "ALL");
  res.json({
    rules,
    history: alertStore.ruleHistory,
    modelMeta: {
      version: "Mock Rule Engine v1.0",
      status: "ONLINE",
      activeRulesCount: rules.filter((r) => r.enabled).length,
      totalRulesCount: rules.length,
      driftStatus: "UNAVAILABLE_IN_MOCK",
      mlStatus: "SIMULATED_ROADMAP",
      mlModelName: "BAAC Mule Anomaly ML (Prototype / Offline)",
      mlNote: "ยังไม่ได้เชื่อมต่อ Production ML Model — คะแนนและค่า Precision/FP ใน Prototype อ้างอิงจาก Rule Engine และผลคัดกรองจำลอง (Simulated HITL)",
    },
  });
});

// Dynamically register or update a detection rule at runtime
app.post("/api/rules", (req, res) => {
  const {
    code,
    shortName,
    name,
    category,
    weight,
    enabled,
    thresholdValue,
    thresholdUnit,
    modifiedBy,
  } = req.body || {};
  if (!code) {
    return res.status(400).json({ error: "กรุณาระบุ code ของเงื่อนไข (เช่น #13 หรือ R-TELLER-01)" });
  }
  const rule = alertStore.registerRule({
    code,
    shortName,
    name,
    category,
    weight,
    enabled,
    thresholdValue,
    thresholdUnit,
    modifiedBy: modifiedBy || "OP-101 พิมพ์ชนก",
  });
  return res.status(201).json(rule);
});

// Update rule toggle (enabled/disabled), threshold, or weight
app.patch("/api/rules/:code", (req, res) => {
  const code = decodeURIComponent(req.params.code);
  const { enabled, thresholdValue, thresholdUnit, weight, shortName, name, category, modifiedBy } =
    req.body || {};
  const rule = alertStore.registerRule({
    code,
    enabled,
    thresholdValue,
    thresholdUnit,
    weight,
    shortName,
    name,
    category,
    modifiedBy: modifiedBy || "OP-101 พิมพ์ชนก",
  });
  return res.json(rule);
});

// Backtest a proposed rule weight/enabled/threshold change against stored alerts & raw transactions
app.post("/api/rules/:code/backtest", (req, res) => {
  const code = decodeURIComponent(req.params.code);
  const { weight, enabled, thresholdValue } = req.body || {};
  const result = alertStore.backtestRule(code, { weight, enabled, thresholdValue });
  if (result.error === "NOT_FOUND") {
    return res.status(404).json({ error: "ไม่พบกฎที่ระบุ" });
  }
  return res.json(result);
});

// Undo / Restore a previous rule version from history
app.post("/api/rules/history/:historyId/restore", (req, res) => {
  const { modifiedBy } = req.body || {};
  const result = alertStore.restoreRuleFromHistory(
    req.params.historyId,
    modifiedBy || "OP-101 พิมพ์ชนก"
  );
  if (result.error === "NOT_FOUND") {
    return res.status(404).json({ error: "ไม่พบประวัติเวอร์ชันที่ต้องการย้อนกลับ" });
  }
  return res.json(result.rule);
});

// Link / Network Analysis: Mule Account Rings sharing destination hubs
app.get("/api/network", (req, res) => {
  res.json(alertStore.getNetworkClusters(req.query.businessDate || "ALL"));
});

// Executive / Management KPI Dashboard summary (supports optional startDate & endDate)
app.get("/api/executive", (req, res) => {
  res.json(
    alertStore.getExecutiveKpi({
      startDate: req.query.startDate || "",
      endDate: req.query.endDate || "",
    })
  );
});

// Dashboard KPI summary (supports ?businessDate=YYYY-MM-DD or ALL)
app.get("/api/summary", (req, res) => {
  res.json(alertStore.getSummary(req.query.businessDate || "ALL"));
});

// 12M/day Volume Funnel & Hourly Traffic Telemetry
app.get("/api/telemetry", (req, res) => {
  const businessDate = req.query.businessDate || "ALL";
  res.json(telemetryStore.getTelemetry(businessDate, alertStore.alerts));
});

// Allow external pipeline to push real hourly transaction volume stats
app.post("/api/telemetry/hourly", (req, res) => {
  const { businessDate, hours } = req.body || {};
  if (!businessDate || !Array.isArray(hours)) {
    return res.status(400).json({
      error: "กรุณาส่ง businessDate (YYYY-MM-DD) และ array hours (24 ชม.)",
    });
  }
  telemetryStore.setExternalHourly(businessDate, hours);
  return res.json({ status: "ok", businessDate, hoursReceived: hours.length });
});

// Server-Sent Events (SSE) for real-time alerts
app.get("/api/alerts/stream", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  res.write(
    `event: connected\ndata: ${JSON.stringify({
      message: "Connected to BAAC Mule Monitoring Stream",
      simulator: alertStore.getSimulatorStatus(),
    })}\n\n`
  );

  alertStore.addClient(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      alertStore.removeClient(res);
    }
  }, 20000);

  req.on("close", () => {
    clearInterval(heartbeat);
    alertStore.removeClient(res);
  });
});

// List alerts & suspicious transactions with filtering
app.get("/api/alerts", (req, res) => {
  const result = alertStore.queryAlerts({
    businessDate: req.query.businessDate,
    detectionModule: req.query.detectionModule,
    riskLevel: req.query.riskLevel,
    ruleCode: req.query.ruleCode,
    minRules: req.query.minRules,
    status: req.query.status,
    channel: req.query.channel,
    search: req.query.search,
    sortBy: req.query.sortBy,
    sortOrder: req.query.sortOrder,
    limit: req.query.limit,
    offset: req.query.offset,
  });
  res.json(result);
});

// Single alert detail
app.get("/api/alerts/:id", (req, res) => {
  const alert = alertStore.getAlertById(req.params.id);
  if (!alert) {
    return res.status(404).json({ error: "ไม่พบรายการแจ้งเตือนที่ระบุ" });
  }
  return res.json(alert);
});

// Claim / Assign an alert to an operator (prevents duplicate handling)
app.post("/api/alerts/:id/claim", (req, res) => {
  const { operator } = req.body || {};
  const result = alertStore.claimAlert(req.params.id, operator);
  if (result.error === "NOT_FOUND") {
    return res.status(404).json({ error: "ไม่พบรายการแจ้งเตือนที่ระบุ" });
  }
  return res.json(result.alert);
});

// Update alert triage status / analyst note with Audit Trail
app.patch("/api/alerts/:id/status", (req, res) => {
  const { status, analystNote, operator } = req.body || {};
  const result = alertStore.updateAlertStatus(req.params.id, {
    status,
    analystNote,
    operator,
  });
  if (result.error === "NOT_FOUND") {
    return res.status(404).json({ error: "ไม่พบรายการแจ้งเตือนที่ระบุ" });
  }
  if (result.error === "INVALID_STATUS") {
    return res.status(400).json({
      error: "สถานะไม่ถูกต้อง",
      validStatuses: result.validStatuses,
    });
  }
  return res.json(result.alert);
});

// Human-in-the-Loop (HITL) labeled feedback endpoint for Model Retraining
app.get("/api/feedback", (req, res) => {
  res.json(alertStore.getHumanFeedback(req.query.businessDate || "ALL"));
});

// Raw Transaction Evaluation Endpoint (real Rule Engine: #1 Volume, #2 Velocity, #3 Pass-through, #6 Smurfing)
app.post("/api/transactions/evaluate", (req, res) => {
  const payload = req.body?.transactions ?? req.body;
  if (!payload || (Array.isArray(payload) && payload.length === 0)) {
    return res.status(400).json({
      error: "กรุณาส่งข้อมูลธุรกรรมดิบ 1 รายการ หรือ array ในฟิลด์ transactions",
    });
  }
  const result = alertStore.evaluateRawTransactions(payload);
  if (result.error === "VALIDATION_ERROR") {
    return res.status(400).json({
      error: "ข้อมูลธุรกรรมดิบไม่ถูกต้อง",
      details: result.details,
    });
  }
  return res.status(201).json(result);
});

// External Data Ingestion Endpoint
app.post("/api/ingest", (req, res) => {
  const payload = req.body?.records ?? req.body;
  if (!payload || (Array.isArray(payload) && payload.length === 0)) {
    return res.status(400).json({
      error: "กรุณาส่งข้อมูล JSON 1 รายการ หรือ array ในฟิลด์ records",
    });
  }
  const result = alertStore.ingestExternal(payload);
  if (result.error === "VALIDATION_ERROR") {
    return res.status(400).json({
      error: "ข้อมูลขาเข้าไม่ถูกต้อง",
      details: result.details,
    });
  }
  return res.status(201).json({
    ingested: result.created.length,
    skippedDuplicates: result.skippedDuplicates,
    items: result.created,
  });
});

// Simulator controls
app.get("/api/simulator/status", (_req, res) => {
  res.json(alertStore.getSimulatorStatus());
});

app.post("/api/simulator/toggle", (req, res) => {
  const { enabled } = req.body || {};
  const result = alertStore.toggleSimulator(enabled);
  if (result.error === "SIMULATOR_DISABLED_IN_PRODUCTION") {
    return res.status(403).json({
      error:
        "ตัวจำลองถูกปิดไว้ในโหมดใช้งานจริง (ตั้งค่า DEMO_MODE=true หรือ ENABLE_DEMO_SIMULATOR=true เฉพาะเมื่อต้องการสาธิต)",
      simulator: alertStore.getSimulatorStatus(),
    });
  }
  return res.json(result);
});

app.post("/api/simulator/trigger", (req, res) => {
  const { riskLevel } = req.body || {};
  const alert = alertStore.injectSimulatedAlert(riskLevel || null);
  if (alert.error === "SIMULATOR_DISABLED_IN_PRODUCTION") {
    return res.status(403).json({
      error:
        "ไม่สามารถสร้างเคสจำลองในโหมดใช้งานจริงได้ (ตั้งค่า DEMO_MODE=true หรือ ENABLE_DEMO_SIMULATOR=true เฉพาะการสาธิต)",
    });
  }
  alertStore.broadcast("alert:new", alert);
  return res.status(201).json(alert);
});

// Global error handler — prevents leaking stack traces or server file paths
app.use((err, _req, res, _next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "รูปแบบ JSON ไม่ถูกต้อง" });
  }
  return res.status(500).json({ error: "เกิดข้อผิดพลาดภายในระบบ" });
});

app.listen(PORT, () => {
  console.log(`[BAAC Mule Fraud API] Running on http://localhost:${PORT}`);
});
