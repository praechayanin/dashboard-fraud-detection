"use client";

import { useCallback, useEffect, useState } from "react";
import { Calendar, Download, FileSpreadsheet, Printer, RefreshCw } from "lucide-react";
import type { ExecutiveKpiResponse, RuleWithStats } from "@/types/fraud";
import { fetchExecutiveKpi, fetchRulesWithStats } from "@/lib/api";
import { formatThaiDateLabel, formatTHB } from "@/lib/format";

type ReportType = "FRAUD_SUMMARY" | "ALERT_SUMMARY" | "RISK_ANALYSIS" | "TRANSACTION_ANALYSIS";

const REPORT_TABS: Array<{ id: ReportType; title: string; desc: string }> = [
  {
    id: "FRAUD_SUMMARY",
    title: "Fraud Summary Report",
    desc: "สรุปภาพรวมความเสี่ยง มูลค่าที่ระงับได้ และประสิทธิภาพการคัดกรอง",
  },
  {
    id: "ALERT_SUMMARY",
    title: "Alert Summary",
    desc: "สรุปจำนวนแจ้งเตือนรายวัน แยกตามสถานะและแนวโน้ม",
  },
  {
    id: "RISK_ANALYSIS",
    title: "Risk Analysis Report",
    desc: "วิเคราะห์กฎที่ยิงเตือนบ่อยและประสิทธิภาพรายกฎ (#1–#12)",
  },
  {
    id: "TRANSACTION_ANALYSIS",
    title: "Transaction Analysis",
    desc: "สรุปปริมาณและมูลค่าธุรกรรมผิดปกติแยกตามช่องทางธนาคาร",
  },
];

export function FraudReportsView() {
  const [reportType, setReportType] = useState<ReportType>("FRAUD_SUMMARY");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [kpi, setKpi] = useState<ExecutiveKpiResponse | null>(null);
  const [rules, setRules] = useState<RuleWithStats[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [kpiRes, rulesRes] = await Promise.all([
        fetchExecutiveKpi({ startDate, endDate }),
        fetchRulesWithStats("ALL"),
      ]);
      setKpi(kpiRes);
      setRules(rulesRes.rules);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    load();
  }, [load]);

  function handleExportCsv() {
    if (!kpi) return;
    let rows: Array<Array<string | number>> = [];

    if (reportType === "FRAUD_SUMMARY") {
      rows = [
        ["หัวข้อรายงาน (Fraud Summary Report)", "ค่าที่ตรวจพบ", "หมายเหตุ"],
        [
          "ช่วงวันที่",
          startDate || endDate ? `${startDate || "เริ่มต้น"} - ${endDate || "ปัจจุบัน"}` : "ทุกช่วงเวลา",
          "Mock Prototype Data",
        ],
        ["จำนวนแจ้งเตือนทั้งหมด", kpi.totalAlerts, "รายการ"],
        ["เคสรอตรวจสอบ (Open)", kpi.openCount, "รายการ"],
        ["เคสปิดแล้ว (Closed)", kpi.closedCount, "รายการ"],
        ["มูลค่าความเสี่ยงรวม (At-Risk)", kpi.totalAtRisk, "บาท (ไม่รวมรายการปกติ)"],
        ["มูลค่าที่ระงับ/อายัดได้ทัน", kpi.amountSaved, "บาท"],
        [
          "Precision (Simulated HITL)",
          `${kpi.precisionRate}%`,
          `TP ${kpi.truePositiveCount} / FP ${kpi.falsePositiveCount}`,
        ],
        ["False Positive Rate", `${kpi.falsePositiveRate}%`, "Simulated HITL"],
        ["เวลาปิดเคสเฉลี่ย", `${kpi.avgResolutionMins} นาที`, "SLA <= 5 นาที"],
      ];
    } else if (reportType === "ALERT_SUMMARY") {
      rows = [
        ["วันที่", "เคสทั้งหมด", "ทุจริต/อายัด", "ปกติ (Safe)", "รอตรวจ", "มูลค่าที่ระงับได้ (บาท)"],
        ...kpi.dailyTrend.map((d) => [
          d.date,
          d.total,
          d.fraudOrFrozen,
          d.safe,
          d.openCount ?? Math.max(0, d.total - d.fraudOrFrozen - d.safe),
          d.amountSaved,
        ]),
      ];
    } else if (reportType === "RISK_ANALYSIS") {
      rows = [
        ["รหัสกฎ", "ชื่อกฎ", "หมวดหมู่", "จำนวนครั้งที่ยิงเตือน", "TP (จำลอง)", "FP (จำลอง)", "Precision %"],
        ...rules.map((r) => [
          r.code,
          r.shortName,
          r.category,
          r.hitCount,
          r.tpCount,
          r.fpCount,
          r.precisionPct ?? "-",
        ]),
      ];
    } else {
      rows = [
        ["ช่องทางธุรกรรม", "จำนวนเคสผิดปกติ", "มูลค่ารวม (บาท)"],
        ...(kpi.channelBreakdown || []).map((c) => [c.channel, c.count, c.amount]),
      ];
    }

    const csv =
      "\uFEFF" +
      rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `baac-report-${reportType.toLowerCase()}-${startDate || "all"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-5 w-5 text-[#075B3B]" />
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              รายงานสรุปผลและส่งออกข้อมูล (Fraud Reports)
            </h2>
            <p className="text-xs text-slate-500">
              เลือกประเภทรายงานและช่วงเวลาเพื่อดูตัวอย่างจากข้อมูลในระบบและส่งออกเป็น CSV
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <Calendar className="h-3.5 w-3.5 text-[#075B3B]" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="วันที่เริ่มต้นรายงาน"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold outline-none focus:border-[#075B3B]"
            />
            <span>ถึง</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="วันที่สิ้นสุดรายงาน"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold outline-none focus:border-[#075B3B]"
            />
          </div>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            อัปเดต
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            พิมพ์
          </button>
          <button
            type="button"
            disabled={!kpi}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 rounded-lg bg-[#075B3B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0D8056] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {REPORT_TABS.map((tab) => {
          const active = reportType === tab.id;
          return (
            <button
              type="button"
              key={tab.id}
              onClick={() => setReportType(tab.id)}
              className={`rounded-xl border p-3.5 text-left transition ${
                active
                  ? "border-[#075B3B] bg-emerald-50/70 ring-2 ring-[#075B3B]/20"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="text-xs font-bold text-slate-900">{tab.title}</div>
              <div className="mt-1 text-[11px] text-slate-500">{tab.desc}</div>
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        {loading || !kpi ? (
          <div className="space-y-2 py-6">
            <div className="h-8 animate-pulse rounded bg-slate-100" />
            <div className="h-32 animate-pulse rounded bg-slate-100" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {REPORT_TABS.find((t) => t.id === reportType)?.title}
                </h3>
                <p className="text-xs text-slate-500">
                  ช่วงข้อมูล:{" "}
                  {startDate || endDate
                    ? `${startDate || "เริ่มต้น"} ถึง ${endDate || "ปัจจุบัน"}`
                    : "รวมทุกช่วงเวลาในระบบ (สอดคล้องกับ Executive KPI)"}
                </p>
              </div>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                MOCK PROTOTYPE
              </span>
            </div>

            {reportType === "FRAUD_SUMMARY" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">จำนวนแจ้งเตือนทั้งหมด</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
                    {kpi.totalAlerts.toLocaleString("th-TH")} เคส
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    ปิดแล้ว {kpi.closedCount} · รอตรวจ {kpi.openCount}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">มูลค่าความเสี่ยงรวม (At-Risk)</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-red-700">
                    {formatTHB(kpi.totalAtRisk)}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">ไม่รวมรายการยืนยันปกติ</div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <div className="text-xs text-emerald-800">มูลค่าที่ระงับ/อายัดได้ทัน</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#075B3B]">
                    {formatTHB(kpi.amountSaved)}
                  </div>
                  <div className="mt-0.5 text-xs text-emerald-700">ยืนยันทุจริต + อายัดชั่วคราว</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">ความแม่นยำ (Simulated HITL)</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
                    {kpi.precisionRate}%
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    TP {kpi.truePositiveCount} · FP {kpi.falsePositiveCount} ({kpi.falsePositiveRate}
                    %)
                  </div>
                </div>
              </div>
            )}

            {reportType === "ALERT_SUMMARY" && (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                      <th className="px-4 py-2.5">วันที่</th>
                      <th className="px-4 py-2.5 text-right">เคสทั้งหมด</th>
                      <th className="px-4 py-2.5 text-right">ทุจริต / อายัด</th>
                      <th className="px-4 py-2.5 text-right">ปกติ (Safe)</th>
                      <th className="px-4 py-2.5 text-right">รอตรวจสอบ</th>
                      <th className="px-4 py-2.5 text-right">มูลค่าที่ระงับได้</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {kpi.dailyTrend.map((d) => (
                      <tr key={d.date} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-bold text-slate-900">
                          {formatThaiDateLabel(d.date)} ({d.date})
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold">{d.total}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-red-700">
                          {d.fraudOrFrozen}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-700">
                          {d.safe}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-slate-600">
                          {d.openCount ?? Math.max(0, d.total - d.fraudOrFrozen - d.safe)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-[#075B3B]">
                          {formatTHB(d.amountSaved)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {reportType === "RISK_ANALYSIS" && (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                      <th className="px-4 py-2.5">รหัสกฎ</th>
                      <th className="px-4 py-2.5">เงื่อนไขตรวจจับ</th>
                      <th className="px-4 py-2.5">หมวดหมู่</th>
                      <th className="px-4 py-2.5 text-right">ยิงเตือน (ครั้ง)</th>
                      <th className="px-4 py-2.5 text-right">TP / FP (จำลอง)</th>
                      <th className="px-4 py-2.5 text-right">Precision</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rules.map((r) => (
                      <tr key={r.code} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono font-bold text-[#075B3B]">{r.code}</td>
                        <td className="px-4 py-2.5 font-bold text-slate-900">{r.shortName}</td>
                        <td className="px-4 py-2.5 text-slate-600">{r.category}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold">{r.hitCount}</td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          <span className="text-red-700">{r.tpCount}</span> /{" "}
                          <span className="text-emerald-700">{r.fpCount}</span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold">
                          {r.precisionPct !== null ? `${r.precisionPct}%` : "รอตรวจ"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {reportType === "TRANSACTION_ANALYSIS" && (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                      <th className="px-4 py-2.5">ช่องทางธุรกรรม (Channel)</th>
                      <th className="px-4 py-2.5 text-right">จำนวนเคสผิดปกติ</th>
                      <th className="px-4 py-2.5 text-right">สัดส่วน</th>
                      <th className="px-4 py-2.5 text-right">มูลค่าธุรกรรมรวม</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(kpi.channelBreakdown || []).map((c) => {
                      const pct =
                        kpi.totalAlerts > 0 ? Math.round((c.count / kpi.totalAlerts) * 100) : 0;
                      return (
                        <tr key={c.channel} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-bold text-slate-900">{c.channel}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold">{c.count}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-slate-600">{pct}%</td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-[#075B3B]">
                            {formatTHB(c.amount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
