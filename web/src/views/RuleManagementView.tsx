"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  BrainCircuit,
  Cpu,
  Download,
  FlaskConical,
  History,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  Target,
} from "lucide-react";
import type {
  RuleBacktestResult,
  RuleWithStats,
} from "@/types/fraud";
import type { OperatorProfile } from "@/types/ui";
import { useRuleManagement } from "@/hooks/useRuleManagement";
import {
  backtestRuleConfig,
  createRuleConfig,
  restoreRuleVersion,
  updateRuleConfig,
} from "@/services/fraudApi";
import { formatDateTime } from "@/lib/format";

interface RuleManagementViewProps {
  businessDate: string;
  globalSearch?: string;
  currentOperator: OperatorProfile;
  onRulesChanged: () => void;
}

export function RuleManagementView({
  businessDate,
  globalSearch = "",
  currentOperator,
  onRulesChanged,
}: RuleManagementViewProps) {
  const { rules, history, modelMeta, feedback, loading, reload: load } =
    useRuleManagement(businessDate);
  const [subTab, setSubTab] = useState<"RULES" | "MODEL" | "HISTORY">("RULES");
  const [backtestResult, setBacktestResult] = useState<RuleBacktestResult | null>(null);
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ENABLED" | "DISABLED">("ALL");
  const [localSearch, setLocalSearch] = useState("");
  const [activeRuleSeries, setActiveRuleSeries] = useState<"ALL" | "TP" | "FP" | "PENDING">("ALL");
  const [hoveredRuleSeg, setHoveredRuleSeg] = useState<{
    code: string;
    seg: "TP" | "FP" | "PENDING";
  } | null>(null);
  const [edits, setEdits] = useState<Record<string, { thresholdValue: number; weight: number }>>({});
  const [showAddForm, setShowAddForm] = useState(false);
  const [newRule, setNewRule] = useState({
    code: "#13",
    shortName: "",
    name: "",
    category: "Custom Rule",
    weight: 18,
    thresholdValue: 5,
    thresholdUnit: "ครั้ง / ชม.",
  });

  // In Presentation Prototype Mode, all interactive demo controls are enabled
  const canEditRules = true;

  useEffect(() => {
    const map: Record<string, { thresholdValue: number; weight: number }> = {};
    rules.forEach((r) => {
      map[r.code] = { thresholdValue: r.thresholdValue, weight: r.weight };
    });
    setEdits(map);
  }, [rules]);

  async function handleToggle(rule: RuleWithStats) {
    if (!canEditRules) return;
    setSavingCode(rule.code);
    try {
      await updateRuleConfig(rule.code, {
        enabled: !rule.enabled,
        modifiedBy: currentOperator.name,
      });
      await load();
      onRulesChanged();
    } finally {
      setSavingCode(null);
    }
  }

  async function handleSaveRule(code: string) {
    if (!canEditRules) return;
    const patch = edits[code];
    if (!patch) return;
    setSavingCode(code);
    try {
      await updateRuleConfig(code, { ...patch, modifiedBy: currentOperator.name });
      await load();
      onRulesChanged();
    } finally {
      setSavingCode(null);
    }
  }

  async function handleBacktest(rule: RuleWithStats) {
    const edit = edits[rule.code] || { thresholdValue: rule.thresholdValue, weight: rule.weight };
    setSavingCode(`BT-${rule.code}`);
    try {
      const res = await backtestRuleConfig(rule.code, {
        weight: edit.weight,
        enabled: rule.enabled,
        thresholdValue: edit.thresholdValue,
      });
      setBacktestResult(res);
    } finally {
      setSavingCode(null);
    }
  }

  async function handleRestore(historyId: string) {
    if (!canEditRules) return;
    setSavingCode(historyId);
    try {
      await restoreRuleVersion(historyId, currentOperator.name);
      await load();
      onRulesChanged();
    } finally {
      setSavingCode(null);
    }
  }

  async function handleAddRule(e: React.FormEvent) {
    e.preventDefault();
    if (!canEditRules || !newRule.code.trim() || !newRule.shortName.trim()) return;
    setSavingCode("NEW");
    try {
      await createRuleConfig({
        ...newRule,
        name: newRule.name || `Rule ${newRule.code}: ${newRule.shortName}`,
        modifiedBy: currentOperator.name,
      });
      setShowAddForm(false);
      setNewRule({
        code: `#${rules.length + 2}`,
        shortName: "",
        name: "",
        category: "Custom Rule",
        weight: 18,
        thresholdValue: 5,
        thresholdUnit: "ครั้ง / ชม.",
      });
      await load();
      onRulesChanged();
    } finally {
      setSavingCode(null);
    }
  }

  function handleDownloadFeedbackJson() {
    if (!feedback) return;
    const blob = new Blob([JSON.stringify(feedback, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `baac-hitl-feedback-${businessDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading && rules.length === 0) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    );
  }

  const totalLabeled = feedback?.totalLabeled ?? 0;
  const overallPrecision =
    totalLabeled > 0
      ? Number((((feedback?.truePositiveCount ?? 0) / totalLabeled) * 100).toFixed(1))
      : null;

  const localQ = localSearch.trim().toLowerCase();
  const globalQ = globalSearch.trim().toLowerCase();
  const matchesRuleQuery = (r: RuleWithStats, term: string) =>
    r.code.toLowerCase().includes(term) ||
    r.shortName.toLowerCase().includes(term) ||
    r.name.toLowerCase().includes(term) ||
    r.category.toLowerCase().includes(term);

  // Only inherit globalSearch from the header if it actually targets a rule (e.g. "#1", "Volume");
  // ignore account/branch searches from other tabs (e.g. "สาขาเชียงใหม่") so rules don't appear empty.
  const effectiveQ =
    localQ || (globalQ && rules.some((r) => matchesRuleQuery(r, globalQ)) ? globalQ : "");

  const categories = Array.from(new Set(rules.map((r) => r.category)));
  const visibleRules = rules.filter((r) => {
    if (categoryFilter !== "ALL" && r.category !== categoryFilter) return false;
    if (statusFilter === "ENABLED" && !r.enabled) return false;
    if (statusFilter === "DISABLED" && r.enabled) return false;
    if (!effectiveQ) return true;
    return matchesRuleQuery(r, effectiveQ);
  });

  return (
    <div className="space-y-4">
      {/* 3 Sub-Tabs: จัดการกฎ | ผลโมเดล | ประวัติแก้ไข */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setSubTab("RULES")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 transition ${
              subTab === "RULES"
                ? "border border-[#075B3B] bg-emerald-50 text-[#075B3B]"
                : "text-slate-600 hover:bg-white hover:text-slate-900"
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>จัดการกฎ ({rules.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab("MODEL")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 transition ${
              subTab === "MODEL"
                ? "border border-[#075B3B] bg-emerald-50 text-[#075B3B]"
                : "text-slate-600 hover:bg-white hover:text-slate-900"
            }`}
          >
            <BrainCircuit className="h-3.5 w-3.5" />
            <span>ผลโมเดล</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab("HISTORY")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 transition ${
              subTab === "HISTORY"
                ? "border border-[#075B3B] bg-emerald-50 text-[#075B3B]"
                : "text-slate-600 hover:bg-white hover:text-slate-900"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>ประวัติแก้ไข ({history.length})</span>
          </button>
        </div>

        <span className="text-xs text-slate-500">
          เปิดใช้งาน <strong className="font-mono text-[#075B3B]">{rules.filter((r) => r.enabled).length}/{rules.length}</strong> กฎ · {modelMeta?.version || "Mock Rule Engine"}
        </span>
      </div>

      {/* Sub-tab 2: Model Performance, Governance, Roadmap & HITL */}
      {subTab === "MODEL" && (
        <div className="space-y-4">
      {/* Model Governance Strip: Version, Health, Performance, Drift */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Model Version</span>
            <Cpu className="h-4 w-4 text-[#075B3B]" />
          </div>
          <div className="mt-1.5 text-sm font-bold text-slate-900">
            {modelMeta?.version || "Mock Rule Engine v1.0"}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            รักษากฎหลักครบ 12 ข้อ (#1 – #12)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Model Health</span>
            <Activity className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              {modelMeta?.status || "ONLINE"}
            </span>
            <span className="font-mono text-xs font-bold text-slate-800">
              เปิดใช้งาน {modelMeta?.activeRulesCount ?? rules.filter((r) => r.enabled).length}/
              {modelMeta?.totalRulesCount ?? rules.length} กฎ
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Rule Engine จำลองทำงานปกติ (Mock Mode)</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>ความแม่นยำ (จำลอง / HITL)</span>
            <Target className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-slate-900">
            {overallPrecision !== null ? `${overallPrecision}% Precision` : "รอผลคัดกรอง"}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-500">
            TP: {feedback?.truePositiveCount ?? 0} · FP: {feedback?.falsePositiveCount ?? 0} ({totalLabeled} เคส)
          </div>
          <div className="mt-0.5 text-[10px] font-semibold text-amber-700">
            ช่วงข้อมูล: {businessDate === "ALL" ? "ทุกวัน" : businessDate} (ข้อมูลจำลอง)
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
            <span>Recall &amp; Model Drift</span>
            <FlaskConical className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1.5 text-xs font-bold text-amber-950">
            ยังไม่แสดงในโหมด Mock
          </div>
          <div className="mt-0.5 text-[11px] text-amber-800">
            ต้องใช้ชุดข้อมูลทดสอบจริง (Labeled Ground Truth) เพื่อวัด Recall / PSI Drift อย่างน่าเชื่อถือ
          </div>
        </div>
      </div>

      {/* Simulated Model Performance & Confusion Matrix (Mock Metrics for Presentation) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <BrainCircuit className="h-4 w-4 text-[#075B3B]" />
              Model Performance &amp; Confusion Matrix (ค่าจำลองเพื่อการนำเสนอ)
            </h3>
            <p className="text-[11px] text-amber-800">
              ตัวชี้วัดด้านล่างเป็นค่าจำลอง (Simulated Mock Metrics) เพื่อแสดงแนวทางการประเมินผลเมื่อเชื่อมต่อ ML Model จริงในอนาคต
            </p>
          </div>
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
            SIMULATED METRICS · MOCK
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Accuracy (จำลอง)", value: "94.2%", desc: "ความถูกต้องโดยรวม" },
            { label: "Precision (จำลอง)", value: "82.6%", desc: "ความแม่นยำเมื่อแจ้งเตือน" },
            { label: "Recall (จำลอง)", value: "88.4%", desc: "ความครอบคลุมเคสทุจริต" },
            { label: "F1-Score (จำลอง)", value: "85.4%", desc: "ค่าเฉลี่ยสมดุล P & R" },
          ].map((m) => (
            <div key={m.label} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">{m.label}</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#075B3B]">{m.value}</div>
              <div className="mt-0.5 text-[10px] text-slate-500">{m.desc}</div>
            </div>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 lg:col-span-5">
            <div className="mb-2 text-xs font-bold text-slate-800">
              Confusion Matrix (ชุดทดสอบจำลอง 900 เคส)
            </div>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                <div className="text-[10px] font-bold text-emerald-800">True Positive (TP)</div>
                <div className="mt-1 font-mono text-xl font-bold text-[#075B3B]">152</div>
                <div className="text-[10px] text-slate-500">จับทุจริตได้ถูกต้อง</div>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                <div className="text-[10px] font-bold text-amber-800">False Positive (FP)</div>
                <div className="mt-1 font-mono text-xl font-bold text-amber-800">32</div>
                <div className="text-[10px] text-slate-500">เตือนหลอก (ลูกค้าปกติ)</div>
              </div>
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
                <div className="text-[10px] font-bold text-rose-800">False Negative (FN)</div>
                <div className="mt-1 font-mono text-xl font-bold text-rose-700">20</div>
                <div className="text-[10px] text-slate-500">หลุดรอดการตรวจจับ</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="text-[10px] font-bold text-slate-600">True Negative (TN)</div>
                <div className="mt-1 font-mono text-xl font-bold text-slate-800">696</div>
                <div className="text-[10px] text-slate-500">ธุรกรรมปกติผ่านฉลุย</div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 lg:col-span-7">
            <div className="mb-3 text-xs font-bold text-slate-800">
              เปรียบเทียบประสิทธิภาพโมเดล (F1-Score / Recall — จำลอง)
            </div>
            <div className="space-y-3">
              {[
                { name: "Rule Engine v1.0 (Prototype)", f1: 80.2, recall: 84.0, badge: "Active Mock" },
                { name: "Hybrid Rules + XGBoost (Mock)", f1: 85.4, recall: 88.4, badge: "Benchmark" },
                { name: "Graph Anomaly GNN (Roadmap)", f1: 88.1, recall: 90.2, badge: "Future" },
              ].map((m) => (
                <div key={m.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">
                      {m.name}{" "}
                      <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.2 text-[10px] font-semibold text-[#075B3B]">
                        {m.badge}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] font-bold text-slate-700">
                      F1: {m.f1}% · Recall: {m.recall}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      style={{ width: `${m.f1}%` }}
                      className="h-full rounded-full bg-[#075B3B]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Clear Separation: Rule-based Detection vs Machine Learning Detection */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#075B3B] text-white">
                <Sliders className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-900 sm:text-sm">
                  1. Rule-based Detection (ทำงานหลักใน Prototype)
                </h3>
                <p className="text-[11px] text-slate-500">
                  กฎเงื่อนไขที่กำหนดชัดเจน · อธิบายเหตุผลได้ทุกเคส · ปรับ Threshold ได้ทันที
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
              ACTIVE ({rules.filter((r) => r.enabled).length}/{rules.length} กฎ)
            </span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
            <div className="rounded-lg bg-slate-50 p-2">
              <div className="text-slate-500">จุดเด่น</div>
              <div className="mt-0.5 font-bold text-slate-800">อธิบายเหตุผลได้ 100%</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2">
              <div className="text-slate-500">การปรับแต่ง</div>
              <div className="mt-0.5 font-bold text-slate-800">Threshold &amp; Backtest</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2">
              <div className="text-slate-500">เหมาะกับ</div>
              <div className="mt-0.5 font-bold text-slate-800">เงื่อนไขเฉพาะธนาคาร</div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-teal-200 bg-teal-50/30 p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
                <BrainCircuit className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-900 sm:text-sm">
                  2. Machine Learning Detection (Roadmap / Offline)
                </h3>
                <p className="text-[11px] text-slate-600">
                  {modelMeta?.mlModelName || "BAAC Mule Anomaly ML (Prototype / Offline)"}
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
              NOT CONNECTED (MOCK)
            </span>
          </div>
          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-700">
            {modelMeta?.mlNote ||
              "ยังไม่ได้เชื่อมต่อ Production ML Model — ระบบออกแบบให้รองรับการส่งออกผล Human-in-the-Loop (TP/FP) ไปเทรนและประเมิน Precision / Recall / Drift บนชุดข้อมูลทดสอบจริงในระยะถัดไป"}
          </p>
          <div className="mt-2.5 grid grid-cols-3 gap-2 text-[11px]">
            <div className="rounded-lg border border-teal-100 bg-white p-2">
              <div className="text-slate-500">Precision (Test Set)</div>
              <div className="mt-0.5 font-mono font-bold text-slate-400">รอผลทดสอบจริง</div>
            </div>
            <div className="rounded-lg border border-teal-100 bg-white p-2">
              <div className="text-slate-500">Recall (Test Set)</div>
              <div className="mt-0.5 font-mono font-bold text-slate-400">รอผลทดสอบจริง</div>
            </div>
            <div className="rounded-lg border border-teal-100 bg-white p-2">
              <div className="text-slate-500">Feature Drift (PSI)</div>
              <div className="mt-0.5 font-mono font-bold text-slate-400">รอ Feature Store</div>
            </div>
          </div>
        </div>
      </div>

      {/* Permission Banner & HITL Export */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#075B3B] text-white">
            <BrainCircuit className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#075B3B]">
              <span>Human-in-the-Loop Feedback &amp; Rule Audit (Mock Mode)</span>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                โหมดทดลองปรับเกณฑ์จำลอง
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-600">
              ทุกการแก้ไข Threshold / Weight จะบันทึกผู้แก้ไขและประวัติเวอร์ชันใน Rule History อัตโนมัติ
            </p>
          </div>
        </div>

        <button
          onClick={handleDownloadFeedbackJson}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#075B3B] px-3 py-2 text-xs font-bold text-white hover:bg-[#0D8056]"
        >
          <Download className="h-3.5 w-3.5" />
          Export HITL JSON ({totalLabeled} เคส)
        </button>
      </div>
        </div>
      )}

      {/* Sub-tab 1: Rule Management, Chart & Backtesting */}
      {subTab === "RULES" && (
        <div className="space-y-4">
      {/* Backtesting Before / After Comparison Result Banner */}
      {backtestResult && (
        <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-teal-950">
                <FlaskConical className="h-4 w-4 text-teal-700" />
                <span>
                  ผลการทดสอบ Backtesting (Before / After): กฎ {backtestResult.code} —{" "}
                  {backtestResult.shortName}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-teal-800">
                {backtestResult.note} (ประเมินจากทั้งหมด {backtestResult.evaluatedAlertsCount} เคส ·
                กระทบ {backtestResult.affectedAlertsCount} เคสที่เข้ากฎนี้)
              </p>
            </div>
            <button
              onClick={() => setBacktestResult(null)}
              className="rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
            >
              ปิดผลทดสอบ
            </button>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs">
              <div className="text-[11px] font-bold text-slate-500">ก่อนปรับ (Before)</div>
              <div className="mt-1.5 grid grid-cols-4 gap-2 font-mono">
                <div>
                  <div className="text-[10px] text-slate-400">เกณฑ์</div>
                  <div className="text-sm font-bold text-slate-900">
                    {backtestResult.before.thresholdValue ?? "-"}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Weight</div>
                  <div className="text-sm font-bold text-slate-900">
                    {backtestResult.before.weight}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">เคสวิกฤต / สูง</div>
                  <div className="text-sm font-bold text-slate-900">
                    {backtestResult.before.criticalCount} / {backtestResult.before.highCount}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">คะแนนเฉลี่ย</div>
                  <div className="text-sm font-bold text-slate-900">
                    {backtestResult.before.avgRiskScore}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-teal-300 bg-white p-3 text-xs">
              <div className="text-[11px] font-bold text-teal-700">หลังปรับ (After — จำลอง)</div>
              <div className="mt-1.5 grid grid-cols-4 gap-2 font-mono">
                <div>
                  <div className="text-[10px] text-slate-400">เกณฑ์ใหม่</div>
                  <div className="text-sm font-bold text-teal-900">
                    {backtestResult.after.thresholdValue ?? "-"}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Weight ใหม่</div>
                  <div className="text-sm font-bold text-teal-900">
                    {backtestResult.after.weight}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">เคสวิกฤต / สูง</div>
                  <div className="text-sm font-bold text-teal-900">
                    {backtestResult.after.criticalCount} / {backtestResult.after.highCount}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">คะแนนเฉลี่ย</div>
                  <div className="text-sm font-bold text-teal-900">
                    {backtestResult.after.avgRiskScore}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rule Hit & Precision Comparison Chart (#1 - #12) */}
      {rules.length > 0 && (() => {
        const totalTpAll = visibleRules.reduce((s, r) => s + r.tpCount, 0);
        const totalFpAll = visibleRules.reduce((s, r) => s + r.fpCount, 0);
        const totalPendAll = visibleRules.reduce(
          (s, r) => s + Math.max(0, r.hitCount - r.tpCount - r.fpCount),
          0
        );
        const maxHits = Math.max(
          1,
          ...rules.map((r) => {
            const pend = Math.max(0, r.hitCount - r.tpCount - r.fpCount);
            if (activeRuleSeries === "TP") return r.tpCount;
            if (activeRuleSeries === "FP") return r.fpCount;
            if (activeRuleSeries === "PENDING") return pend;
            return r.hitCount;
          })
        );
        return (
          <div
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            onMouseLeave={() => setHoveredRuleSeg(null)}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <BarChart3 className="h-4 w-4 text-[#075B3B]" />
                  เปรียบเทียบจำนวนการแจ้งเตือนและความแม่นยำรายกฎ ({rules.length} กฎ)
                </h3>
                <p className="text-[11px] text-slate-500">
                  ชี้เมาส์บนแถบสีเพื่อดูจำนวนแยก (TP / FP / รอตรวจ) หรือคลิกปุ่มสีด้านขวาเพื่อกรองดูเฉพาะกลุ่ม
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setActiveRuleSeries("ALL")}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 transition ${
                    activeRuleSeries === "ALL"
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span>ทั้งหมด</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveRuleSeries((prev) => (prev === "TP" ? "ALL" : "TP"))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 transition ${
                    activeRuleSeries === "TP"
                      ? "border-[#0D8056] bg-[#0D8056] text-white"
                      : "border-emerald-200 bg-emerald-50/70 text-[#075B3B] hover:bg-emerald-100"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-xs ${
                      activeRuleSeries === "TP" ? "bg-white" : "bg-[#0D8056]"
                    }`}
                  />
                  <span>จับถูก (TP)</span>
                  <span className="font-mono text-[10px]">({totalTpAll})</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveRuleSeries((prev) => (prev === "FP" ? "ALL" : "FP"))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 transition ${
                    activeRuleSeries === "FP"
                      ? "border-[#D97706] bg-[#D97706] text-white"
                      : "border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-xs ${
                      activeRuleSeries === "FP" ? "bg-white" : "bg-[#D97706]"
                    }`}
                  />
                  <span>เตือนหลอก (FP)</span>
                  <span className="font-mono text-[10px]">({totalFpAll})</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveRuleSeries((prev) => (prev === "PENDING" ? "ALL" : "PENDING"))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 transition ${
                    activeRuleSeries === "PENDING"
                      ? "border-[#6B8CAE] bg-[#6B8CAE] text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-xs ${
                      activeRuleSeries === "PENDING" ? "bg-white" : "bg-[#6B8CAE]"
                    }`}
                  />
                  <span>รอผลตรวจ</span>
                  <span className="font-mono text-[10px]">({totalPendAll})</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-x-6 gap-y-2.5 md:grid-cols-2">
              {visibleRules.map((r) => {
                const pending = Math.max(0, r.hitCount - r.tpCount - r.fpCount);
                const activeCount =
                  activeRuleSeries === "TP"
                    ? r.tpCount
                    : activeRuleSeries === "FP"
                      ? r.fpCount
                      : activeRuleSeries === "PENDING"
                        ? pending
                        : r.hitCount;
                const totalPct = Math.round((activeCount / maxHits) * 100);
                const tpPct = r.hitCount > 0 ? Math.round((r.tpCount / r.hitCount) * 100) : 0;
                const fpPct = r.hitCount > 0 ? Math.round((r.fpCount / r.hitCount) * 100) : 0;
                const pendPct = Math.max(0, 100 - tpPct - fpPct);

                const hoveredSeg = hoveredRuleSeg?.code === r.code ? hoveredRuleSeg.seg : null;

                const catColor =
                  r.category === "Volume"
                    ? "bg-blue-50 text-blue-700 border-blue-200"
                    : r.category === "Velocity"
                      ? "bg-teal-50 text-teal-800 border-teal-200"
                      : r.category.includes("เครือข่าย")
                        ? "bg-orange-50 text-orange-700 border-orange-200"
                        : r.category.includes("อุปกรณ์")
                          ? "bg-teal-50 text-teal-700 border-teal-200"
                          : r.category.includes("บัญชีม้า")
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-amber-50 text-amber-800 border-amber-200";

                return (
                  <div
                    key={`bar-${r.code}`}
                    onMouseLeave={() =>
                      setHoveredRuleSeg((prev) => (prev?.code === r.code ? null : prev))
                    }
                    className={`space-y-1.5 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2 transition hover:border-emerald-200 hover:bg-emerald-50/20 ${
                      r.enabled ? "" : "opacity-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="shrink-0 rounded bg-[#075B3B] px-1.5 py-0.2 font-mono text-[10px] font-bold text-white">
                          {r.code}
                        </span>
                        <span className="truncate font-bold text-slate-800">{r.shortName}</span>
                        <span
                          className={`hidden shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold sm:inline ${catColor}`}
                        >
                          {r.category}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 font-mono">
                        {hoveredSeg === "TP" ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-[#075B3B]">
                            จับถูก {r.tpCount} ครั้ง ({tpPct}%)
                          </span>
                        ) : hoveredSeg === "FP" ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            เตือนหลอก {r.fpCount} ครั้ง ({fpPct}%)
                          </span>
                        ) : hoveredSeg === "PENDING" ? (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-800">
                            รอตรวจ {pending} ครั้ง ({pendPct}%)
                          </span>
                        ) : (
                          <>
                            <span
                              className={`font-bold ${
                                activeRuleSeries === "TP"
                                  ? "text-[#075B3B]"
                                  : activeRuleSeries === "FP"
                                    ? "text-amber-800"
                                    : activeRuleSeries === "PENDING"
                                      ? "text-slate-600"
                                      : "text-slate-800"
                              }`}
                            >
                              {activeCount} ครั้ง
                            </span>
                            {r.precisionPct !== null ? (
                              <span
                                className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                                  r.precisionPct >= 65
                                    ? "bg-emerald-100 text-emerald-800"
                                    : r.precisionPct >= 40
                                      ? "bg-amber-100 text-amber-900"
                                      : "bg-red-100 text-red-800"
                                }`}
                              >
                                {r.precisionPct}%
                              </span>
                            ) : (
                              <span className="rounded-full bg-blue-50 px-1.5 py-0.2 text-[10px] font-semibold text-blue-700">
                                รอตรวจ
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/75">
                      <div
                        className="flex h-full overflow-hidden rounded-full transition-all"
                        style={{ width: `${Math.max(activeCount > 0 ? 4 : 0, totalPct)}%` }}
                      >
                        {(activeRuleSeries === "ALL" || activeRuleSeries === "TP") &&
                          r.tpCount > 0 && (
                            <div
                              onMouseEnter={() => setHoveredRuleSeg({ code: r.code, seg: "TP" })}
                              onClick={() =>
                                setActiveRuleSeries((prev) => (prev === "TP" ? "ALL" : "TP"))
                              }
                              title={`${r.code} จับถูก (TP): ${r.tpCount} ครั้ง (${tpPct}%)`}
                              className={`h-full cursor-pointer bg-[#0D8056] transition-opacity ${
                                hoveredSeg && hoveredSeg !== "TP" ? "opacity-40" : ""
                              }`}
                              style={{
                                width: activeRuleSeries === "TP" ? "100%" : `${tpPct}%`,
                              }}
                            />
                          )}
                        {(activeRuleSeries === "ALL" || activeRuleSeries === "FP") &&
                          r.fpCount > 0 && (
                            <div
                              onMouseEnter={() => setHoveredRuleSeg({ code: r.code, seg: "FP" })}
                              onClick={() =>
                                setActiveRuleSeries((prev) => (prev === "FP" ? "ALL" : "FP"))
                              }
                              title={`${r.code} เตือนหลอก (FP): ${r.fpCount} ครั้ง (${fpPct}%)`}
                              className={`h-full cursor-pointer bg-[#D97706] transition-opacity ${
                                hoveredSeg && hoveredSeg !== "FP" ? "opacity-40" : ""
                              }`}
                              style={{
                                width: activeRuleSeries === "FP" ? "100%" : `${fpPct}%`,
                              }}
                            />
                          )}
                        {(activeRuleSeries === "ALL" || activeRuleSeries === "PENDING") &&
                          pending > 0 && (
                            <div
                              onMouseEnter={() =>
                                setHoveredRuleSeg({ code: r.code, seg: "PENDING" })
                              }
                              onClick={() =>
                                setActiveRuleSeries((prev) =>
                                  prev === "PENDING" ? "ALL" : "PENDING"
                                )
                              }
                              title={`${r.code} รอผลตรวจ: ${pending} ครั้ง (${pendPct}%)`}
                              className={`h-full cursor-pointer bg-[#6B8CAE] transition-opacity ${
                                hoveredSeg && hoveredSeg !== "PENDING" ? "opacity-40" : ""
                              }`}
                              style={{
                                width: activeRuleSeries === "PENDING" ? "100%" : `${pendPct}%`,
                              }}
                            />
                          )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Rules Management Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 sm:text-base">
              <Sliders className="h-4 w-4 text-[#075B3B]" />
              จัดการกฎตรวจจับ &amp; ประสิทธิภาพรายกฎ ({rules.length} กฎ)
            </h2>
            <p className="text-xs text-slate-500">
              ปรับค่าแล้วกด &quot;Backtest&quot; เพื่อดูผล Before/After ก่อนบันทึกจริง
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="ค้นหารหัสหรือชื่อกฎ..."
              className="w-44 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#075B3B]"
            />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="กรองตามหมวดหมู่กฎ"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#075B3B]"
            >
              <option value="ALL">หมวดหมู่: ทั้งหมด</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "ALL" | "ENABLED" | "DISABLED")}
              aria-label="กรองตามสถานะกฎ"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#075B3B]"
            >
              <option value="ALL">สถานะ: ทั้งหมด</option>
              <option value="ENABLED">เปิดใช้งาน</option>
              <option value="DISABLED">ปิดชั่วคราว</option>
            </select>
            <button
              onClick={load}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              รีเฟรช
            </button>
            <button
              disabled={!canEditRules}
              onClick={() => setShowAddForm((v) => !v)}
              title={canEditRules ? "เพิ่มกฎใหม่" : "เฉพาะ Senior Manager เท่านั้น"}
              className="inline-flex items-center gap-1 rounded-lg bg-[#075B3B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0D8056] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              <Plus className="h-3.5 w-3.5" />
              เพิ่มกฎใหม่
            </button>
          </div>
        </div>

        {/* Add New Rule Inline Form */}
        {showAddForm && canEditRules && (
          <form
            onSubmit={handleAddRule}
            className="mb-4 grid grid-cols-1 gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 sm:grid-cols-6"
          >
            <input
              required
              value={newRule.code}
              onChange={(e) => setNewRule({ ...newRule, code: e.target.value })}
              placeholder="รหัส เช่น #13"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
            />
            <input
              required
              value={newRule.shortName}
              onChange={(e) => setNewRule({ ...newRule, shortName: e.target.value })}
              placeholder="ชื่อย่อกฎ เช่น Teller นอกเวลา"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
            />
            <input
              type="number"
              value={newRule.thresholdValue}
              onChange={(e) => setNewRule({ ...newRule, thresholdValue: Number(e.target.value) })}
              placeholder="เกณฑ์"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
            />
            <input
              value={newRule.thresholdUnit}
              onChange={(e) => setNewRule({ ...newRule, thresholdUnit: e.target.value })}
              placeholder="หน่วย เช่น ครั้ง/ชม."
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={savingCode === "NEW"}
              className="rounded-lg bg-[#075B3B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0D8056]"
            >
              บันทึกกฎใหม่
            </button>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500">
                <th className="px-3 py-2.5">สถานะ</th>
                <th className="px-3 py-2.5">รหัส / ชื่อกฎ (12 กฎหลัก)</th>
                <th className="px-3 py-2.5">เกณฑ์ (Threshold)</th>
                <th className="px-3 py-2.5">น้ำหนัก</th>
                <th className="px-3 py-2.5 text-right">ยิงเตือน</th>
                <th className="px-3 py-2.5 text-right">TP / FP</th>
                <th className="px-3 py-2.5 text-right">แม่นยำ</th>
                <th className="px-3 py-2.5">แก้ไขล่าสุด (Modified By)</th>
                <th className="px-3 py-2.5 text-right">Backtest / บันทึก</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRules.map((r) => {
                const edit = edits[r.code] || { thresholdValue: r.thresholdValue, weight: r.weight };
                const changed =
                  edit.thresholdValue !== r.thresholdValue || edit.weight !== r.weight;
                return (
                  <tr key={r.code} className={r.enabled ? "bg-white" : "bg-slate-50 opacity-65"}>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <button
                        disabled={!canEditRules || savingCode === r.code}
                        onClick={() => handleToggle(r)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition disabled:cursor-not-allowed ${
                          r.enabled
                            ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                            : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                        }`}
                      >
                        {r.enabled ? "เปิดใช้งาน" : "ปิดชั่วคราว"}
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-emerald-50 px-1.5 py-0.2 font-mono font-bold text-[#075B3B]">
                          {r.code}
                        </span>
                        <span className="font-bold text-slate-900">{r.shortName}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{r.name}</div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          disabled={!canEditRules}
                          value={edit.thresholdValue}
                          onChange={(e) =>
                            setEdits((prev) => ({
                              ...prev,
                              [r.code]: { ...edit, thresholdValue: Number(e.target.value) },
                            }))
                          }
                          className="w-20 rounded-md border border-slate-300 px-2 py-1 font-mono text-xs font-bold text-slate-800 disabled:bg-slate-100"
                        />
                        <span className="text-[11px] text-slate-500">{r.thresholdUnit}</span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        disabled={!canEditRules}
                        value={edit.weight}
                        onChange={(e) =>
                          setEdits((prev) => ({
                            ...prev,
                            [r.code]: { ...edit, weight: Number(e.target.value) },
                          }))
                        }
                        className="w-16 rounded-md border border-slate-300 px-2 py-1 font-mono text-xs font-bold text-slate-800 disabled:bg-slate-100"
                      />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold text-slate-800">
                      {r.hitCount}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono">
                      <span className="font-bold text-red-700">{r.tpCount}</span>
                      <span className="mx-1 text-slate-300">/</span>
                      <span className="font-bold text-[#075B3B]">{r.fpCount}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono">
                      {r.precisionPct !== null ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            r.precisionPct >= 65
                              ? "bg-emerald-50 text-emerald-700"
                              : r.precisionPct >= 40
                                ? "bg-amber-50 text-amber-800"
                                : "bg-red-50 text-red-700"
                          }`}
                        >
                          {r.precisionPct}%
                        </span>
                      ) : (
                        <span className="text-slate-400">รอผลตรวจ</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <div className="text-[11px] font-semibold text-slate-700">
                        {r.modifiedBy || "SYSTEM (Default)"}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400">
                        {r.lastModified ? formatDateTime(r.lastModified) : "-"}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          disabled={savingCode === `BT-${r.code}`}
                          onClick={() => handleBacktest(r)}
                          title="ทดสอบผลกระทบ Before/After กับเคสที่มีในระบบ"
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-bold text-teal-800 hover:bg-teal-100"
                        >
                          <FlaskConical className="h-3 w-3" />
                          Backtest
                        </button>
                        <button
                          disabled={!canEditRules || !changed || savingCode === r.code}
                          onClick={() => handleSaveRule(r.code)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#075B3B]/40 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-[#075B3B] transition hover:bg-[#075B3B] hover:text-white disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                        >
                          <Save className="h-3 w-3" />
                          บันทึก
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {visibleRules.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-xs text-slate-500">
                    <div>ไม่พบกฎตรวจจับที่ตรงกับตัวกรองที่เลือก</div>
                    <button
                      type="button"
                      onClick={() => {
                        setLocalSearch("");
                        setCategoryFilter("ALL");
                        setStatusFilter("ALL");
                      }}
                      className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-[#075B3B] hover:bg-emerald-100"
                    >
                      ล้างตัวกรองทั้งหมด
                    </button>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
        </div>
      )}

      {/* Sub-tab 3: Rule History & Undo / Version Restore */}
      {subTab === "HISTORY" && (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <History className="h-4 w-4 text-[#075B3B]" />
              ประวัติการแก้ไขกฎและกู้คืนเวอร์ชัน
            </h3>
          <span className="font-mono text-xs text-slate-500">{history.length} รายการ</span>
        </div>

        {history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
            ยังไม่มีประวัติการปรับแต่งกฎในเซสชันนี้ — เมื่อมีการแก้ไขหรือปิด/เปิดกฎ ประวัติจะถูกบันทึกที่นี่พร้อมปุ่ม Undo / Restore
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500">
                  <th className="px-3 py-2">วัน-เวลา</th>
                  <th className="px-3 py-2">กฎ</th>
                  <th className="px-3 py-2">การดำเนินการ</th>
                  <th className="px-3 py-2">ก่อน (Before) → หลัง (After)</th>
                  <th className="px-3 py-2">ผู้แก้ไข</th>
                  <th className="px-3 py-2 text-right">ย้อนเวอร์ชัน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.slice(0, 15).map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-slate-500">
                      {formatDateTime(h.modifiedAt)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-bold text-slate-900">
                      <span className="mr-1 font-mono text-[#075B3B]">{h.code}</span>
                      {h.shortName}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          h.action === "RESTORE"
                            ? "bg-amber-100 text-amber-900"
                            : h.action === "CREATE"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-blue-100 text-blue-800"
                        }`}
                      >
                        {h.action}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-700">
                      {h.before
                        ? `W:${h.before.weight} / T:${h.before.thresholdValue} (${h.before.enabled ? "ON" : "OFF"}) → `
                        : "ใหม่ → "}
                      <strong>
                        W:{h.after.weight} / T:{h.after.thresholdValue} (
                        {h.after.enabled ? "ON" : "OFF"})
                      </strong>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-semibold text-slate-700">
                      {h.modifiedBy}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {h.before ? (
                        <button
                          disabled={!canEditRules || savingCode === h.id}
                          onClick={() => handleRestore(h.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-[#075B3B] hover:text-[#075B3B] disabled:opacity-40"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Undo / Restore
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
