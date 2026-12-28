"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Download,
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
  onInspectAlert: (alert: FraudAlert, list?: FraudAlert[]) => void;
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
  const [histSeries, setHistSeries] = useState<"ALL" | "HIGH_RISK" | "NORMAL">("ALL");
  const [selectedBucket, setSelectedBucket] = useState<{
    label: string;
    min: number;
    max: number;
    segment: "HIGH_RISK" | "NORMAL";
  } | null>(null);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<15 | 30 | "ALL">(15);

  const { items, loading, reload: load } = useTransactionMonitoring({
    businessDate,
    channelFilter,
    search: localSearch || globalSearch,
    sortBy,
    syncVersion,
  });

  const baseFiltered = useMemo(() => {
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

  // Histogram buckets for Transaction Amount Distribution
  const amountHistogram = useMemo(() => {
    const buckets = [
      { label: "< ฿25K", min: 0, max: 25000, normal: 0, highRisk: 0 },
      { label: "฿25K–50K", min: 25000, max: 50000, normal: 0, highRisk: 0 },
      { label: "฿50K–100K", min: 50000, max: 100000, normal: 0, highRisk: 0 },
      { label: "฿100K–200K", min: 100000, max: 200000, normal: 0, highRisk: 0 },
      { label: "> ฿200K", min: 200000, max: Infinity, normal: 0, highRisk: 0 },
    ];
    for (const tx of baseFiltered) {
      const b = buckets.find((x) => tx.amount >= x.min && tx.amount < x.max);
      if (!b) continue;
      if (tx.riskLevel === "CRITICAL" || tx.riskLevel === "HIGH") b.highRisk += 1;
      else b.normal += 1;
    }
    return buckets;
  }, [baseFiltered]);

  const totalHighRiskBase = useMemo(
    () => amountHistogram.reduce((s, b) => s + b.highRisk, 0),
    [amountHistogram]
  );
  const totalNormalBase = useMemo(
    () => amountHistogram.reduce((s, b) => s + b.normal, 0),
    [amountHistogram]
  );

  const maxHistCount = useMemo(() => {
    const vals = amountHistogram.map((b) => {
      if (histSeries === "HIGH_RISK") return b.highRisk;
      if (histSeries === "NORMAL") return b.normal;
      return b.normal + b.highRisk;
    });
    return Math.max(1, ...vals);
  }, [amountHistogram, histSeries]);

  const filtered = useMemo(() => {
    return baseFiltered.filter((tx) => {
      const isHighRisk = tx.riskLevel === "CRITICAL" || tx.riskLevel === "HIGH";
      if (selectedBucket) {
        if (tx.amount < selectedBucket.min || tx.amount >= selectedBucket.max) return false;
        if (selectedBucket.segment === "HIGH_RISK" && !isHighRisk) return false;
        if (selectedBucket.segment === "NORMAL" && isHighRisk) return false;
        return true;
      }
      if (histSeries === "HIGH_RISK" && !isHighRisk) return false;
      if (histSeries === "NORMAL" && isHighRisk) return false;
      return true;
    });
  }, [baseFiltered, histSeries, selectedBucket]);

  const effectivePageSize = pageSize === "ALL" ? Math.max(1, filtered.length) : pageSize;
  const totalPages =
    pageSize === "ALL" ? 1 : Math.max(1, Math.ceil(filtered.length / effectivePageSize));
  const safePage = Math.min(page, totalPages - 1);
  const pagedItems =
    pageSize === "ALL"
      ? filtered
      : filtered.slice(safePage * effectivePageSize, (safePage + 1) * effectivePageSize);

  const selectedBucketStats = selectedBucket
    ? amountHistogram.find((b) => b.label === selectedBucket.label) || null
    : null;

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

      {/* Transaction Amount Distribution Histogram (Interactive Split Blocks: High/Critical vs Normal/Medium) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              การกระจายตัวของจำนวนเงินธุรกรรม
            </h3>
            <p className="text-[11px] text-slate-500">
              แกน X: ช่วงจำนวนเงิน (บาท) · แกน Y: จำนวนรายการ · คลิกปุ่มสีหรือบล็อกบนแท่งกราฟเพื่อแยกดูจำนวนและกรองตารางด้านล่าง
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => {
                setHistSeries("ALL");
                setSelectedBucket(null);
                setPage(0);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition ${
                histSeries === "ALL" && !selectedBucket
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span>ทั้งหมด</span>
              <span className="font-mono text-[10px] opacity-85">({baseFiltered.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedBucket(null);
                setHistSeries((prev) => (prev === "HIGH_RISK" ? "ALL" : "HIGH_RISK"));
                setPage(0);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition ${
                histSeries === "HIGH_RISK"
                  ? "border-red-600 bg-red-600 text-white shadow-xs"
                  : "border-red-200 bg-red-50/70 text-red-700 hover:bg-red-100"
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-xs ${
                  histSeries === "HIGH_RISK" ? "bg-white" : "bg-red-600"
                }`}
              />
              <span>เสี่ยงสูง/วิกฤต</span>
              <span className="font-mono text-[10px] font-bold">({totalHighRiskBase})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedBucket(null);
                setHistSeries((prev) => (prev === "NORMAL" ? "ALL" : "NORMAL"));
                setPage(0);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition ${
                histSeries === "NORMAL"
                  ? "border-[#0D8056] bg-[#0D8056] text-white shadow-xs"
                  : "border-emerald-200 bg-emerald-50/70 text-[#075B3B] hover:bg-emerald-100"
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-xs ${
                  histSeries === "NORMAL" ? "bg-white" : "bg-[#0D8056]"
                }`}
              />
              <span>ปานกลาง/ต่ำ</span>
              <span className="font-mono text-[10px] font-bold">({totalNormalBase})</span>
            </button>
          </div>
        </div>

        <div className="grid h-44 grid-cols-5 items-end gap-3 border-b border-slate-200 bg-slate-50/50 px-4 pt-6">
          {amountHistogram.map((b) => {
            const showHigh = histSeries !== "NORMAL" && b.highRisk > 0;
            const showNormal = histSeries !== "HIGH_RISK" && b.normal > 0;
            const visibleCount =
              histSeries === "HIGH_RISK"
                ? b.highRisk
                : histSeries === "NORMAL"
                  ? b.normal
                  : b.highRisk + b.normal;

            const highHeightPct = showHigh
              ? Math.max(14, Math.round((b.highRisk / maxHistCount) * 100))
              : 0;
            const normalHeightPct = showNormal
              ? Math.max(14, Math.round((b.normal / maxHistCount) * 100))
              : 0;
            const combinedHeightPct = Math.min(100, highHeightPct + normalHeightPct);
            const highSharePct =
              combinedHeightPct > 0 ? Math.round((highHeightPct / combinedHeightPct) * 100) : 0;
            const normalSharePct = 100 - highSharePct;

            const isHighSelected =
              selectedBucket?.label === b.label && selectedBucket.segment === "HIGH_RISK";
            const isNormalSelected =
              selectedBucket?.label === b.label && selectedBucket.segment === "NORMAL";
            const hasSelection = selectedBucket !== null;

            return (
              <div
                key={b.label}
                className="flex h-full flex-col items-center justify-end"
              >
                {/* Top count label: total by default, switches to clicked color count when selected */}
                <div className="mb-1 flex items-center gap-1 font-mono text-[11px] font-bold">
                  {isHighSelected ? (
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-red-700">
                      {b.highRisk}
                    </span>
                  ) : isNormalSelected ? (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[#075B3B]">
                      {b.normal}
                    </span>
                  ) : histSeries === "HIGH_RISK" ? (
                    <span className="text-red-700">{visibleCount}</span>
                  ) : histSeries === "NORMAL" ? (
                    <span className="text-[#075B3B]">{visibleCount}</span>
                  ) : (
                    <span className="text-slate-700">{visibleCount}</span>
                  )}
                </div>

                {/* Seamless stacked clickable color blocks (clean, no inner text) */}
                {combinedHeightPct > 0 && (
                  <div
                    style={{ height: `${combinedHeightPct}%` }}
                    className="flex w-full max-w-[72px] flex-col overflow-hidden rounded-t-md shadow-xs transition-[height] duration-300 ease-out"
                  >
                    {showHigh && (
                      <button
                        type="button"
                        onClick={() => {
                          setHistSeries("ALL");
                          setSelectedBucket((prev) =>
                            prev?.label === b.label && prev.segment === "HIGH_RISK"
                              ? null
                              : { label: b.label, min: b.min, max: b.max, segment: "HIGH_RISK" }
                          );
                          setPage(0);
                        }}
                        style={{ height: showNormal ? `${highSharePct}%` : "100%" }}
                        title={`${b.label} · เสี่ยงสูง/วิกฤต: ${b.highRisk} รายการ (คลิกเพื่อดูจำนวนและกรอง)`}
                        aria-label={`${b.label} เสี่ยงสูง/วิกฤต ${b.highRisk} รายการ`}
                        className={`w-full cursor-pointer bg-red-600 transition hover:bg-red-700 ${
                          isHighSelected
                            ? "z-10 ring-2 ring-inset ring-white"
                            : hasSelection
                              ? "opacity-40 hover:opacity-85"
                              : ""
                        }`}
                      />
                    )}

                    {showNormal && (
                      <button
                        type="button"
                        onClick={() => {
                          setHistSeries("ALL");
                          setSelectedBucket((prev) =>
                            prev?.label === b.label && prev.segment === "NORMAL"
                              ? null
                              : { label: b.label, min: b.min, max: b.max, segment: "NORMAL" }
                          );
                          setPage(0);
                        }}
                        style={{ height: showHigh ? `${normalSharePct}%` : "100%" }}
                        title={`${b.label} · ปานกลาง/ต่ำ: ${b.normal} รายการ (คลิกเพื่อดูจำนวนและกรอง)`}
                        aria-label={`${b.label} ปานกลาง/ต่ำ ${b.normal} รายการ`}
                        className={`w-full cursor-pointer bg-[#0D8056] transition hover:bg-[#075B3B] ${
                          isNormalSelected
                            ? "z-10 ring-2 ring-inset ring-white"
                            : hasSelection
                              ? "opacity-40 hover:opacity-85"
                              : ""
                        }`}
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-1.5 grid grid-cols-5 gap-3 px-4 text-center font-mono text-[11px] font-semibold text-slate-600">
          {amountHistogram.map((b) => (
            <span key={b.label}>{b.label}</span>
          ))}
        </div>

        {/* Active selection breakdown banner */}
        {(selectedBucket || histSeries !== "ALL") && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-slate-700">
              {selectedBucket && selectedBucketStats ? (
                <>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold text-white ${
                      selectedBucket.segment === "HIGH_RISK" ? "bg-red-600" : "bg-[#0D8056]"
                    }`}
                  >
                    {selectedBucket.segment === "HIGH_RISK" ? "เสี่ยงสูง/วิกฤต" : "ปานกลาง/ต่ำ"}
                  </span>
                  <span>
                    ช่วง <strong>{selectedBucket.label}</strong>:{" "}
                    <strong className="font-mono">
                      {selectedBucket.segment === "HIGH_RISK"
                        ? selectedBucketStats.highRisk
                        : selectedBucketStats.normal}{" "}
                      รายการ
                    </strong>
                  </span>
                  <span className="text-slate-400">
                    (เสี่ยงสูง/วิกฤต {selectedBucketStats.highRisk} · ปานกลาง/ต่ำ{" "}
                    {selectedBucketStats.normal} · รวม{" "}
                    {selectedBucketStats.highRisk + selectedBucketStats.normal} รายการ)
                  </span>
                </>
              ) : (
                <>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold text-white ${
                      histSeries === "HIGH_RISK" ? "bg-red-600" : "bg-[#0D8056]"
                    }`}
                  >
                    {histSeries === "HIGH_RISK" ? "เสี่ยงสูง/วิกฤต" : "ปานกลาง/ต่ำ"}
                  </span>
                  <span>
                    กำลังแสดงเฉพาะกลุ่ม{" "}
                    <strong>
                      {histSeries === "HIGH_RISK" ? "เสี่ยงสูง/วิกฤต" : "ปานกลาง/ต่ำ"}
                    </strong>{" "}
                    (<strong className="font-mono">{filtered.length}</strong> จาก{" "}
                    <span className="font-mono">{baseFiltered.length}</span> รายการ)
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setHistSeries("ALL");
                setSelectedBucket(null);
                setPage(0);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-[#075B3B] hover:text-[#075B3B]"
            >
              แสดงทั้งหมด
            </button>
          </div>
        )}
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
            <table className="w-full min-w-[920px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                  <th className="px-4 py-3">รหัสธุรกรรม / เวลา</th>
                  <th className="px-4 py-3">บัญชี ธ.ก.ส.</th>
                  <th className="px-4 py-3">บัญชีคู่ธุรกรรม</th>
                  <th className="px-4 py-3">ช่องทาง</th>
                  <th className="px-4 py-3 text-right">จำนวนเงิน</th>
                  <th className="px-4 py-3">สถานะธุรกรรม / เคส</th>
                  <th className="px-4 py-3">เงื่อนไขผิดปกติ</th>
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
                      onClick={() => onInspectAlert(tx, filtered)}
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
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {(filtered.length > 15 || pageSize !== 15) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono">
                {pageSize === "ALL" ? (
                  <>
                    แสดงทั้งหมด <strong>{filtered.length.toLocaleString("th-TH")}</strong> รายการ
                  </>
                ) : (
                  <>
                    หน้า <strong>{safePage + 1}</strong> จาก <strong>{totalPages}</strong> (ทั้งหมด{" "}
                    {filtered.length.toLocaleString("th-TH")} รายการ)
                  </>
                )}
              </span>

              <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
                <span className="px-1.5 text-slate-400">แสดง:</span>
                {([15, 30, "ALL"] as const).map((sz) => (
                  <button
                    key={String(sz)}
                    type="button"
                    onClick={() => {
                      setPageSize(sz);
                      setPage(0);
                    }}
                    className={`rounded-md px-2 py-0.5 transition ${
                      pageSize === sz
                        ? "bg-[#075B3B] text-white shadow-xs"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {sz === "ALL" ? "ทั้งหมด" : `${sz} รายการ`}
                  </button>
                ))}
              </div>
            </div>

            {pageSize !== "ALL" && totalPages > 1 && (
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
            )}
          </div>
        )}
      </div>
    </div>
  );
}
