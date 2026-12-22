"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
import { fetchAlerts } from "@/lib/api";
import { CHANNEL_OPTIONS, formatDateTime, formatTHB, RISK_META, STATUS_META } from "@/lib/format";
import { SegmentedControl } from "./SegmentedControl";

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
  const [items, setItems] = useState<FraudAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [channelFilter, setChannelFilter] = useState("ALL");
  const [timeSlot, setTimeSlot] = useState<TimeSlotFilter>("ALL");
  const [directionFilter, setDirectionFilter] = useState<"ALL" | "DEPOSIT" | "WITHDRAW">("ALL");
  const [anomalyOnly, setAnomalyOnly] = useState(false);
  const [localSearch, setLocalSearch] = useState("");
  const [sortBy, setSortBy] = useState<"timestamp" | "amount" | "riskScore">("timestamp");
  const [pageSize, setPageSize] = useState<12 | 30 | "ALL">(12);
  const [page, setPage] = useState(0);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetchAlerts({
          businessDate,
          channel: channelFilter,
          search: (localSearch || globalSearch).trim(),
          sortBy,
          sortOrder: "desc",
          limit: 120,
          offset: 0,
        });
        setItems(res.items);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [businessDate, channelFilter, localSearch, globalSearch, sortBy]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  useEffect(() => {
    if (syncVersion > 0) load(true);
  }, [syncVersion, load]);

  const filtered = useMemo(() => {
    return items.filter((tx) => {
      if (!matchesTimeSlot(tx.timestamp, timeSlot)) return false;
      if (directionFilter !== "ALL" && tx.direction !== directionFilter) return false;
      if (anomalyOnly && tx.riskLevel !== "CRITICAL" && tx.riskLevel !== "HIGH") return false;
      return true;
    });
  }, [items, timeSlot, directionFilter, anomalyOnly]);

  useEffect(() => {
    setPage(0);
  }, [businessDate, channelFilter, timeSlot, directionFilter, anomalyOnly, localSearch, globalSearch, sortBy, pageSize]);

  const effectiveSize = pageSize === "ALL" ? Math.max(1, filtered.length) : pageSize;
  const totalPages = Math.max(1, Math.ceil(filtered.length / effectiveSize));
  const safePage = Math.min(page, totalPages - 1);
  const displayed =
    pageSize === "ALL"
      ? filtered
      : filtered.slice(safePage * effectiveSize, (safePage + 1) * effectiveSize);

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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-5 py-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Activity className="h-4 w-4 text-[#075B3B]" />
            <span>
              ตารางติดตามธุรกรรม (Transaction Monitoring · แสดง {displayed.length} /{" "}
              {filtered.length} รายการ)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-500">แสดงต่อหน้า:</span>
            <SegmentedControl
              value={pageSize}
              onChange={setPageSize}
              options={[
                { value: 12 as const, label: "12 รายการ" },
                { value: 30 as const, label: "30 รายการ" },
                { value: "ALL" as const, label: "ทั้งหมด" },
              ]}
            />
          </div>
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
                  <th className="px-4 py-3">บัญชีต้นทาง (ธ.ก.ส.)</th>
                  <th className="px-4 py-3">บัญชีปลายทาง</th>
                  <th className="px-4 py-3">ช่องทาง</th>
                  <th className="px-4 py-3 text-right">จำนวนเงิน</th>
                  <th className="px-4 py-3">สถานะธุรกรรม / เคส</th>
                  <th className="px-4 py-3">เงื่อนไขผิดปกติ</th>
                  <th className="px-4 py-3 text-right">รายละเอียด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayed.map((tx) => {
                  const isDeposit = tx.direction === "DEPOSIT";
                  const risk = RISK_META[tx.riskLevel];
                  const statusInfo = STATUS_META[tx.status];
                  return (
                    <tr
                      key={tx.id}
                      onClick={() => onInspectAlert(tx)}
                      className="cursor-pointer transition hover:bg-emerald-50/40"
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
                          className="inline-flex items-center gap-1 rounded-lg bg-[#075B3B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0D8056]"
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

        {/* Pagination Footer */}
        {pageSize !== "ALL" && totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
            <span className="font-mono">
              แสดง {safePage * effectiveSize + 1}–
              {Math.min((safePage + 1) * effectiveSize, filtered.length)} จาก{" "}
              <strong>{filtered.length}</strong> รายการ (หน้า {safePage + 1}/{totalPages})
            </span>
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage(Math.max(0, safePage - 1))}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                ก่อนหน้า
              </button>
              {Array.from({ length: totalPages }, (_, idx) => idx)
                .filter(
                  (idx) =>
                    idx === 0 ||
                    idx === totalPages - 1 ||
                    Math.abs(idx - safePage) <= 2
                )
                .map((idx, pos, arr) => {
                  const prev = arr[pos - 1];
                  const showDots = prev !== undefined && idx - prev > 1;
                  return (
                    <span key={idx} className="inline-flex items-center gap-1">
                      {showDots && <span className="px-1 text-slate-400">…</span>}
                      <button
                        type="button"
                        onClick={() => setPage(idx)}
                        className={`min-w-[28px] rounded-lg border px-2 py-1 font-mono font-bold transition ${
                          idx === safePage
                            ? "border-[#075B3B] bg-[#075B3B] text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {idx + 1}
                      </button>
                    </span>
                  );
                })}
              <button
                type="button"
                disabled={safePage + 1 >= totalPages}
                onClick={() => setPage(Math.min(totalPages - 1, safePage + 1))}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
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
