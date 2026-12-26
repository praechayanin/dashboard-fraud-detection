"use client";

import { useMemo, useState } from "react";
import {
  Calendar,
  Download,
  FileSpreadsheet,
  History,
  Printer,
  RefreshCw,
  Search,
} from "lucide-react";
import { useFraudReports } from "@/hooks/useFraudReports";
import { ThaiDatePicker } from "@/components/ThaiDatePicker";
import { formatDateTime, formatThaiDateLabel, formatTHB } from "@/lib/format";

type ReportType = "FRAUD_SUMMARY" | "ALERT_SUMMARY" | "RISK_ANALYSIS" | "TRANSACTION_ANALYSIS";

const REPORT_TABS: Array<{ id: ReportType; title: string; desc: string }> = [
  {
    id: "FRAUD_SUMMARY",
    title: "Fraud Summary Report",
    desc: "สรุปภาพรวมความเสี่ยง ยอดธุรกรรมในเคสที่อายัด และประสิทธิภาพการคัดกรอง",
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
  const [section, setSection] = useState<"REPORTS" | "AUDIT">("REPORTS");
  const [reportType, setReportType] = useState<ReportType>("FRAUD_SUMMARY");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reportSearch, setReportSearch] = useState("");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditOperator, setAuditOperator] = useState("ALL");
  const [auditCategory, setAuditCategory] = useState<
    "ALL" | "ALERT_TRIAGE" | "FREEZE_SIMULATION" | "RULE_CHANGE"
  >("ALL");

  const { kpi, rules, catalog, auditLogs, loading, reload: load } = useFraudReports(
    startDate,
    endDate
  );

  const filteredCatalog = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return catalog.filter((r) => {
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.typeLabel.toLowerCase().includes(q) ||
        r.author.toLowerCase().includes(q)
      );
    });
  }, [catalog, reportSearch]);

  const auditOperators = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.operator))),
    [auditLogs]
  );

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (auditOperator !== "ALL" && l.operator !== auditOperator) return false;
      if (auditCategory !== "ALL" && l.category !== auditCategory) return false;
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.targetId.toLowerCase().includes(q) ||
        l.operator.toLowerCase().includes(q) ||
        l.note.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditOperator, auditCategory, auditSearch]);

  function handleExportCsv() {
    if (section === "AUDIT") {
      const rows = [
        ["AuditID", "Timestamp", "Operator", "Category", "Action", "Target", "Note"],
        ...filteredAudit.map((a) => [
          a.id,
          a.timestamp,
          a.operator,
          a.category,
          a.action,
          a.targetId,
          a.note,
        ]),
      ];
      const csv =
        "\uFEFF" +
        rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `baac-mock-audit-trail.csv`;
      link.click();
      URL.revokeObjectURL(url);
      return;
    }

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
        ["ยอดธุรกรรมในเคสที่อายัด", kpi.amountSaved, "บาท (รวมเคสอายัดและยืนยันทุจริต)"],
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
        ["วันที่", "เคสทั้งหมด", "ทุจริต/อายัด", "ปกติ (Safe)", "รอตรวจ", "ยอดธุรกรรมในเคสที่อายัด (บาท)"],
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
      {/* Top 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">จำนวนรายงานในระบบ</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900">{catalog.length} ฉบับ</div>
          <div className="mt-0.5 text-[11px] text-slate-500">พร้อมส่งออก CSV / พิมพ์รายงาน</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">เคสที่ตรวจสอบแล้ว</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#075B3B]">
            {kpi ? kpi.closedCount : "—"} เคส
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">จากทั้งหมด {kpi?.totalAlerts ?? 0} เคส</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">ยืนยันทุจริต / จำลองอายัด</div>
          <div className="mt-1 font-mono text-2xl font-bold text-red-700">
            {kpi ? (kpi.frozenCount ?? 0) + (kpi.confirmedFraudCount ?? 0) : "—"} เคส
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            ยอดรวม {kpi ? formatTHB(kpi.amountSaved) : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">รายการ Audit Log (จำลอง)</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
            {auditLogs.length} รายการ
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">บันทึกอัตโนมัติทุกการเปลี่ยนสถานะ</div>
        </div>
      </div>

      {/* Header + Section Switcher + Export Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setSection("REPORTS")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                section === "REPORTS"
                  ? "bg-[#075B3B] text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              รายงานสรุป (Reports)
            </button>
            <button
              type="button"
              onClick={() => setSection("AUDIT")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                section === "AUDIT"
                  ? "bg-[#075B3B] text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              ประวัติการดำเนินการ (Mock Audit Trail · {auditLogs.length})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {section === "REPORTS" && (
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <ThaiDatePicker
                value={startDate}
                onChange={setStartDate}
                placeholder="วันเริ่มต้น"
                ariaLabel="วันที่เริ่มต้นรายงาน"
              />
              <span className="text-slate-400">ถึง</span>
              <ThaiDatePicker
                value={endDate}
                onChange={setEndDate}
                placeholder="วันสิ้นสุด"
                ariaLabel="วันที่สิ้นสุดรายงาน"
                align="right"
              />
            </div>
          )}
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
            พิมพ์ / PDF
          </button>
          <button
            type="button"
            disabled={section === "REPORTS" ? !kpi : filteredAudit.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 rounded-lg bg-[#075B3B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0D8056] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {section === "REPORTS" ? (
        <>
          {/* Report Catalog Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">รายการรายงาน (Report Catalog)</h3>
                <p className="text-xs text-slate-500">
                  คลิกที่รายงานเพื่อเปิดดูตัวอย่างด้านล่าง หรือค้นหาตามชื่อ/ประเภท
                </p>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  placeholder="ค้นหารายงาน..."
                  className="w-56 rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs outline-none focus:border-[#075B3B]"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500">
                    <th className="px-3 py-2">รหัส</th>
                    <th className="px-3 py-2">ชื่อรายงาน</th>
                    <th className="px-3 py-2">ประเภท</th>
                    <th className="px-3 py-2">ช่วงข้อมูล</th>
                    <th className="px-3 py-2">ผู้จัดทำ (จำลอง)</th>
                    <th className="px-3 py-2">สถานะ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCatalog.map((item) => {
                    const selected = reportType === item.type;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => setReportType(item.type)}
                        className={`cursor-pointer transition ${
                          selected ? "bg-emerald-50/70" : "hover:bg-slate-50"
                        }`}
                      >
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono font-bold text-[#075B3B]">
                          {item.id}
                        </td>
                        <td className="px-3 py-2.5 font-bold text-slate-900">{item.title}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                          {item.typeLabel}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-600">
                          {item.periodLabel}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                          {item.author}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            {item.status === "REVIEWED" ? "ตรวจสอบแล้ว" : "พร้อมส่งออก"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Report Preview Panel */}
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
                      ตัวอย่างรายงาน: {REPORT_TABS.find((t) => t.id === reportType)?.title}
                    </h3>
                    <p className="text-xs text-slate-500">
                      ช่วงข้อมูล:{" "}
                      {startDate || endDate
                        ? `${startDate || "เริ่มต้น"} ถึง ${endDate || "ปัจจุบัน"}`
                        : "รวมทุกช่วงเวลาในชุดข้อมูลจำลอง (สอดคล้องกับ Executive Overview)"}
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
                      <div className="text-xs text-emerald-800">ยอดธุรกรรมในเคสที่อายัด</div>
                      <div className="mt-1 font-mono text-2xl font-bold text-[#075B3B]">
                        {formatTHB(kpi.amountSaved)}
                      </div>
                      <div className="mt-0.5 text-xs text-emerald-700">ยืนยันทุจริต + อายัดชั่วคราว (จำลอง)</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <div className="text-xs text-slate-500">ความแม่นยำ (จำลอง / HITL)</div>
                      <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
                        {kpi.precisionRate}%
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        TP {kpi.truePositiveCount} · FP {kpi.falsePositiveCount} ({kpi.falsePositiveRate}%)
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
                          <th className="px-4 py-2.5 text-right">ยอดธุรกรรมในเคสที่อายัด</th>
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
                          <th className="px-4 py-2.5 text-right">ยิงเตือน</th>
                          <th className="px-4 py-2.5 text-right">TP / FP (จำลอง)</th>
                          <th className="px-4 py-2.5 text-right">Precision</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rules.map((r) => (
                          <tr key={r.code} className="hover:bg-slate-50">
                            <td className="px-4 py-2 font-mono font-bold text-[#075B3B]">{r.code}</td>
                            <td className="px-4 py-2 font-bold text-slate-900">{r.shortName}</td>
                            <td className="px-4 py-2 text-slate-600">{r.category}</td>
                            <td className="px-4 py-2 text-right font-mono font-bold">{r.hitCount}</td>
                            <td className="px-4 py-2 text-right font-mono">
                              <span className="text-red-700">{r.tpCount}</span> /{" "}
                              <span className="text-[#075B3B]">{r.fpCount}</span>
                            </td>
                            <td className="px-4 py-2 text-right font-mono font-bold">
                              {r.precisionPct !== null ? `${r.precisionPct}%` : "—"}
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
                          <th className="px-4 py-2.5">ช่องทางธุรกรรม</th>
                          <th className="px-4 py-2.5 text-right">จำนวนเคสผิดปกติ</th>
                          <th className="px-4 py-2.5 text-right">มูลค่ารวม</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(kpi.channelBreakdown || []).map((c) => (
                          <tr key={c.channel} className="hover:bg-slate-50">
                            <td className="px-4 py-2.5 font-bold text-slate-900">{c.channel}</td>
                            <td className="px-4 py-2.5 text-right font-mono font-bold">
                              {c.count} เคส
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-bold text-[#075B3B]">
                              {formatTHB(c.amount)}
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
        </>
      ) : (
        /* Dedicated Mock Audit Trail Section */
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <History className="h-4 w-4 text-[#075B3B]" />
                ประวัติการดำเนินการ (Mock Audit Trail · {filteredAudit.length} รายการ)
              </h3>
              <p className="text-xs text-slate-500">
                แสดงประวัติจำลองทุกการเปลี่ยนสถานะเคส การจำลองอายัด และการแก้ไขกฎตรวจจับ
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="ค้นหาเคส, กิจกรรม, หมายเหตุ..."
                  className="w-56 rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs outline-none focus:border-[#075B3B]"
                />
              </div>
              <select
                value={auditOperator}
                onChange={(e) => setAuditOperator(e.target.value)}
                aria-label="กรองตามผู้ดำเนินการ"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#075B3B]"
              >
                <option value="ALL">ผู้ดำเนินการ: ทั้งหมด</option>
                {auditOperators.map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </select>
              <select
                value={auditCategory}
                onChange={(e) =>
                  setAuditCategory(
                    e.target.value as "ALL" | "ALERT_TRIAGE" | "FREEZE_SIMULATION" | "RULE_CHANGE"
                  )
                }
                aria-label="กรองตามประเภทกิจกรรม"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#075B3B]"
              >
                <option value="ALL">กิจกรรม: ทั้งหมด</option>
                <option value="ALERT_TRIAGE">ตรวจสอบ/เปลี่ยนสถานะเคส</option>
                <option value="FREEZE_SIMULATION">จำลองการอายัด</option>
                <option value="RULE_CHANGE">แก้ไขกฎตรวจจับ</option>
              </select>
            </div>
          </div>

          {filteredAudit.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-10 text-center text-xs text-slate-500">
              ไม่พบรายการ Audit Log ที่ตรงตามตัวกรอง
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500">
                    <th className="px-3 py-2.5">วัน-เวลา</th>
                    <th className="px-3 py-2.5">ประเภท</th>
                    <th className="px-3 py-2.5">กิจกรรม</th>
                    <th className="px-3 py-2.5">เป้าหมาย (เคส/กฎ)</th>
                    <th className="px-3 py-2.5">ผู้ดำเนินการ (จำลอง)</th>
                    <th className="px-3 py-2.5">รายละเอียด / เหตุผล</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAudit.slice(0, 60).map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-slate-500">
                        {formatDateTime(log.timestamp)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            log.category === "FREEZE_SIMULATION"
                              ? "bg-amber-100 text-amber-900"
                              : log.category === "RULE_CHANGE"
                                ? "bg-teal-100 text-teal-800"
                                : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {log.category === "FREEZE_SIMULATION"
                            ? "จำลองอายัด"
                            : log.category === "RULE_CHANGE"
                              ? "แก้ไขกฎ"
                              : "คัดกรองเคส"}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-bold text-slate-900">{log.action}</td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[#075B3B]">
                        {log.targetId}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-semibold text-slate-700">
                        {log.operator}
                      </td>
                      <td className="max-w-xs truncate px-3 py-2 text-slate-600" title={log.note}>
                        {log.note}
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
