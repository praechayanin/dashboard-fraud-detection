"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Eye,
  RefreshCw,
  Search,
} from "lucide-react";
import type { FraudAlert, TelemetryResponse } from "@/types/fraud";
import { useTransactionMonitoring } from "@/hooks/useTransactionMonitoring";
import { CHANNEL_OPTIONS, formatDateTime, formatTHB, RISK_META, STATUS_META } from "@/lib/format";

type TimeSlotFilter = "ALL" | "MORNING" | "AFTERNOON" | "NIGHT";

function matchesTimeSlot(ts: string, slot: TimeSlotFilter): boolean {
  if (slot === "ALL") return true;
  const h = new Date(ts).getHours();
  if (slot === "MORNING") return h >= 6 && h < 12;
  if (slot === "AFTERNOON") return h >= 12 && h < 18;
  return h >= 18 || h < 6;
}

interface TransactionMonitoringViewProps {
  businessDate: string;
  globalSearch?: string;
  telemetry: TelemetryResponse | null;
  syncVersion?: number;
  onInspectAlert: (alert: FraudAlert) => void;
}

export function TransactionMonitoringView({
  businessDate,
  globalSearch = "",
  telemetry,
  syncVersion = 0,
  onInspectAlert,
}: TransactionMonitoringViewProps) {
  const [channelFilter, setChannelFilter] = useState("ALL");
  const [riskFilter, setRiskFilter] = useState<"ALL" | "CRITICAL" | "HIGH" | "MEDIUM" | "LOW">("ALL");
  const [amountBand, setAmountBand] = useState<"ALL" | "UNDER_50K" | "50K_150K" | "OVER_150K">("ALL");
  const [timeSlot, setTimeSlot] = useState<TimeSlotFilter>("ALL");
  const [directionFilter, setDirectionFilter] = useState<"ALL" | "DEPOSIT" | "WITHDRAW">("ALL");
  const [anomalyOnly, setAnomalyOnly] = useState(false);
  const [localSearch, setLocalSearch] = useState("");
  const [sortBy, setSortBy] = useState<"timestamp" | "amount" | "riskScore">("timestamp");
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 15;

  const { items, loading, reload: load } = useTransactionMonitoring({
    businessDate,
    channelFilter,
    search: localSearch || globalSearch,
    sortBy,
    syncVersion,
  });

  const filtered = useMemo(() => {
    return items.filter((tx) => {
      if (!matchesTimeSlot(tx.timestamp, timeSlot)) return false;
      if (directionFilter !== "ALL" && tx.direction !== directionFilter) return false;
      if (riskFilter !== "ALL" && tx.riskLevel !== riskFilter) return false;
      if (amountBand === "UNDER_50K" && tx.amount >= 50000) return false;
      if (amountBand === "50K_150K" && (tx.amount < 50000 || tx.amount > 150000)) return false;
      if (amountBand === "OVER_150K" && tx.amount <= 150000) return false;
      if (anomalyOnly && tx.riskLevel !== "CRITICAL" && tx.riskLevel !== "HIGH") return false;
      return true;
    });
  }, [items, timeSlot, directionFilter, riskFilter, amountBand, anomalyOnly]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedItems = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  // Histogram buckets for Transaction Amount Distribution
  const amountHistogram = useMemo(() => {
    const buckets = [
      { label: "< ฿25K", min: 0, max: 25000, normal: 0, highRisk: 0 },
      { label: "฿25K–50K", min: 25000, max: 50000, normal: 0, highRisk: 0 },
      { label: "฿50K–100K", min: 50000, max: 100000, normal: 0, highRisk: 0 },
      { label: "฿100K–200K", min: 100000, max: 200000, normal: 0, highRisk: 0 },
      { label: "> ฿200K", min: 200000, max: Infinity, normal: 0, highRisk: 0 },
    ];
    for (const tx of filtered) {
      const b = buckets.find((x) => tx.amount >= x.min && tx.amount < x.max);
      if (!b) continue;
      if (tx.riskLevel === "CRITICAL" || tx.riskLevel === "HIGH") b.highRisk += 1;
      else b.normal += 1;
    }
    return buckets;
  }, [filtered]);
  const maxHistCount = Math.max(1, ...amountHistogram.map((b) => b.normal + b.highRisk));

  const totalVolume = filtered.reduce((s, a) => s + a.amount, 0);
  const highRiskCount = filtered.filter(
    (a) => a.riskLevel === "CRITICAL" || a.riskLevel === "HIGH"
  ).length;

  function handleExportCsv() {
    const headers = [
      "TxID",
      "AlertID",
      "Timestamp",
      "Direction",
      "AmountTHB",
      "SourceAccount",
      "SourceName",
      "CounterpartyAccount",
      "CounterpartyBank",
      "Channel",
      "Frequency",
      "Status",
      "RiskLevel",
      "MatchedRules",
    ];
    const rows = filtered.map((a) => [
      a.txId,
      a.id,
      a.timestamp,
      a.direction || "WITHDRAW",
      a.amount,
      a.accountNo,
      a.accountName,
      a.counterpartyAccount,
      a.counterpartyBank,
      a.channel,
      a.txCountInWindow,
      a.status,
      a.riskLevel,
      a.matchedRuleCodes.join(" "),
    ]);
    const csv =
      "\uFEFF" +
      [headers, ...rows]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
        .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `baac-transaction-monitoring-${businessDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">
            ธุรกรรมที่ระบบสแกนทั้งหมด (ประมาณการวัน)
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
            {telemetry ? telemetry.totalScannedTx.toLocaleString("th-TH") : "—"}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            อัตราไหลปัจจุบัน ~{telemetry?.liveTps ?? 0} รายการ/วิ (จำลอง)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">
            รายการธุรกรรมที่ติดตาม (ตามตัวกรอง)
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
            {filtered.length.toLocaleString("th-TH")} รายการ
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            สอดคล้องกับรายการใน Alert Queue ชุดเดียวกัน
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">
            รายการที่เข้าเงื่อนไขเสี่ยงสูง/วิกฤต
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-red-700">
            {highRiskCount.toLocaleString("th-TH")} รายการ
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            ระดับ Critical และ High ที่ต้องตรวจสอบด่วน
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">มูลค่าธุรกรรมรวมที่แสดง</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#075B3B]">
            {formatTHB(totalVolume)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            รวมทั้งโอนเข้าและโอนออกตามตัวกรองปัจจุบัน
          </div>
        </div>
      </div>

      {/* Transaction Amount Distribution Histogram (Normal/Medium vs High/Critical) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              การกระจายตัวของจำนวนเงินธุรกรรม
            </h3>
            <p className="text-[11px] text-slate-500">
              แกน X: ช่วงจำนวนเงิน (บาท) · แกน Y: จำนวนรายการ (เปรียบเทียบเสี่ยงสูง/วิกฤต vs ปกติ/เฝ้าระวัง)
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-red-600" />
              เสี่ยงสูง/วิกฤต
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0D8056]" />
              ปานกลาง/ต่ำ
            </span>
          </div>
        </div>
        <div className="grid h-36 grid-cols-5 items-end gap-3 border-b border-slate-200 bg-slate-50/50 px-4 pt-4">
          {amountHistogram.map((b) => {
            const totalB = b.normal + b.highRisk;
            const totalPct = totalB > 0 ? Math.max(8, Math.round((totalB / maxHistCount) * 100)) : 0;
            const highPct = totalB > 0 ? Math.round((b.highRisk / totalB) * 100) : 0;
            return (
              <div
                key={b.label}
                title={`${b.label}: ทั้งหมด ${totalB} รายการ (เสี่ยงสูง/วิกฤต ${b.highRisk}, อื่นๆ ${b.normal})`}
                className="flex h-full flex-col items-center justify-end"
              >
                <span className="mb-1 font-mono text-[11px] font-bold text-slate-700">{totalB}</span>
                <div
                  style={{ height: `${totalPct}%` }}
                  className="flex w-full max-w-[64px] flex-col overflow-hidden rounded-t-md bg-[#0D8056]"
                >
                  {highPct > 0 && (
                    <div className="w-full bg-red-600" style={{ height: `${highPct}%` }} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-1.5 grid grid-cols-5 gap-3 px-4 text-center font-mono text-[11px] font-semibold text-slate-600">
          {amountHistogram.map((b) => (
            <span key={b.label}>{b.label}</span>
          ))}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="ค้นหาบัญชีต้นทาง, บัญชีปลายทาง, TX ID..."
              className="w-64 rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs outline-none focus:border-[#075B3B]"
            />
          </div>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            aria-label="กรองตามช่องทาง"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#075B3B]"
          >
            <option value="ALL">ช่องทาง: ทั้งหมด</option>
            {CHANNEL_OPTIONS.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>

          <select
            value={riskFilter}
            onChange={(e) => {
              setRiskFilter(e.target.value as "ALL" | "CRITICAL" | "HIGH" | "MEDIUM" | "LOW");
              setPage(0);
            }}
            aria-label="กรองตามระดับความเสี่ยง"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#075B3B]"
          >
            <option value="ALL">ความเสี่ยง: ทุกระดับ</option>
            <option value="CRITICAL">วิกฤต (Critical)</option>
            <option value="HIGH">สูง (High)</option>
            <option value="MEDIUM">ปานกลาง (Medium)</option>
            <option value="LOW">ต่ำ (Low)</option>
          </select>

          <select
            value={amountBand}
            onChange={(e) => {
              setAmountBand(e.target.value as "ALL" | "UNDER_50K" | "50K_150K" | "OVER_150K");
              setPage(0);
            }}
            aria-label="กรองตามช่วงจำนวนเงิน"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#075B3B]"
          >
            <option value="ALL">จำนวนเงิน: ทุกช่วง</option>
            <option value="UNDER_50K">ต่ำกว่า ฿50,000</option>
            <option value="50K_150K">฿50,000 – ฿150,000</option>
            <option value="OVER_150K">มากกว่า ฿150,000</option>
          </select>

          <select
            value={timeSlot}
            onChange={(e) => setTimeSlot(e.target.value as TimeSlotFilter)}
            aria-label="กรองตามช่วงเวลา"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#075B3B]"
          >
            <option value="ALL">ช่วงเวลา: ทั้งวัน (00–24 น.)</option>
            <option value="MORNING">ช่วงเช้า (06:00–12:00 น.)</option>
            <option value="AFTERNOON">ช่วงบ่าย (12:00–18:00 น.)</option>
            <option value="NIGHT">ช่วงค่ำ/วิกาล (18:00–06:00 น.)</option>
          </select>

          <select
            value={directionFilter}
            onChange={(e) => setDirectionFilter(e.target.value as "ALL" | "DEPOSIT" | "WITHDRAW")}
            aria-label="ทิศทางเงิน"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#075B3B]"
          >
            <option value="ALL">ทิศทาง: ทั้งหมด</option>
            <option value="WITHDRAW">โอนออก / ถอนเงิน (-)</option>
            <option value="DEPOSIT">รับโอนเข้า (+)</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "timestamp" | "amount" | "riskScore")}
            aria-label="เรียงลำดับ"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#075B3B]"
          >
            <option value="timestamp">เรียง: เวลาล่าสุด</option>
            <option value="amount">เรียง: จำนวนเงินสูงสุด</option>
            <option value="riskScore">เรียง: ความเสี่ยงสูงสุด</option>
          </select>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={anomalyOnly}
              onChange={(e) => setAnomalyOnly(e.target.checked)}
              className="accent-[#075B3B]"
            />
            <span>เฉพาะเสี่ยงสูง/วิกฤต</span>
          </label>
        </div>

        <div className="flex items-center gap-1.5">
          {(localSearch ||
            channelFilter !== "ALL" ||
            riskFilter !== "ALL" ||
            amountBand !== "ALL" ||
            timeSlot !== "ALL" ||
            directionFilter !== "ALL" ||
            anomalyOnly) && (
            <button
              type="button"
              onClick={() => {
                setLocalSearch("");
                setChannelFilter("ALL");
                setRiskFilter("ALL");
                setAmountBand("ALL");
                setTimeSlot("ALL");
                setDirectionFilter("ALL");
                setAnomalyOnly(false);
                setPage(0);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              ล้างตัวกรอง
            </button>
          )}
          <button
            type="button"
            onClick={() => load(false)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            รีเฟรช
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 rounded-lg bg-[#075B3B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0D8056] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Transaction Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-5 py-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Activity className="h-4 w-4 text-[#075B3B]" />
            <span>ตารางติดตามธุรกรรม ({filtered.length} รายการ)</span>
          </div>
          <span className="text-xs text-slate-500">
            คลิกที่แถวใดก็ได้เพื่อดูรายละเอียดและประวัติธุรกรรม
          </span>
        </div>

        {loading && items.length === 0 ? (
          <div className="space-y-2.5 p-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-14 text-center text-sm text-slate-500">
            ไม่พบรายการธุรกรรมที่ตรงตามตัวกรองที่เลือก
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1060px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                  <th className="px-4 py-3">รหัสธุรกรรม / เวลา</th>
                  <th className="px-4 py-3">บัญชี ธ.ก.ส.</th>
                  <th className="px-4 py-3">บัญชีคู่ธุรกรรม</th>
                  <th className="px-4 py-3">ช่องทาง</th>
                  <th className="px-4 py-3 text-right">จำนวนเงิน</th>
                  <th className="px-4 py-3">สถานะธุรกรรม / เคส</th>
                  <th className="px-4 py-3">เงื่อนไขผิดปกติ</th>
                  <th className="px-4 py-3 text-right">รายละเอียด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedItems.map((tx) => {
                  const isDeposit = tx.direction === "DEPOSIT";
                  const risk = RISK_META[tx.riskLevel];
                  const statusInfo = STATUS_META[tx.status];
                  return (
                    <tr
                      key={tx.id}
                      onClick={() => onInspectAlert(tx)}
                      className="group cursor-pointer transition hover:bg-emerald-50/50"
                    >
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <div className="font-mono font-bold text-slate-900">{tx.txId}</div>
                        <div className="font-mono text-xs text-slate-500">
                          {formatDateTime(tx.timestamp)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-mono font-bold text-slate-900">{tx.accountNo}</div>
                        <div className="text-xs text-slate-600">
                          {tx.accountName} · {tx.branch}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-mono font-semibold text-slate-800">
                          {tx.counterpartyAccount}
                        </div>
                        <div className="text-xs text-slate-500">
                          {tx.counterpartyName} ({tx.counterpartyBank})
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                          {tx.channel}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono">
                        <div
                          className={`inline-flex items-center gap-1 font-bold ${
                            isDeposit ? "text-sky-700" : "text-red-700"
                          }`}
                        >
                          {isDeposit ? (
                            <ArrowDownLeft className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {isDeposit ? "+" : "-"}
                            {formatTHB(tx.amount)}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          ความถี่ {tx.txCountInWindow} ครั้ง
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusInfo.badgeClass}`}
                        >
                          {statusInfo.shortLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${risk.badgeClass}`}
                          >
                            {risk.label} ({tx.riskScore})
                          </span>
                          {tx.triggeredRules.slice(0, 3).map((r) => (
                            <span
                              key={r.code}
                              title={`${r.code} ${r.shortName}: ${r.detail}`}
                              className="cursor-help rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-700"
                            >
                              {r.code}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectAlert(tx);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-[#075B3B] opacity-0 transition group-hover:opacity-100 hover:bg-[#075B3B] hover:text-white focus:opacity-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          ดูรายละเอียด
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {filtered.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
            <span className="font-mono">
              หน้า <strong>{safePage + 1}</strong> จาก <strong>{totalPages}</strong> (ทั้งหมด{" "}
              {filtered.length.toLocaleString("th-TH")} รายการ)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage(Math.max(0, safePage - 1))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                ก่อนหน้า
              </button>
              <button
                type="button"
                disabled={safePage + 1 >= totalPages}
                onClick={() => setPage(Math.min(totalPages - 1, safePage + 1))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                ถัดไป
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
