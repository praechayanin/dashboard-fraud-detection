"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Award,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  PieChart,
  RefreshCw,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { ExecutiveKpiResponse } from "@/types/fraud";
import { fetchExecutiveKpi } from "@/lib/api";
import { formatThaiDateLabel, formatTHB } from "@/lib/format";

function DeltaBadge({ value, invertGood = false }: { value: number | null; invertGood?: boolean }) {
  if (value === null) {
    return <span className="text-[11px] text-slate-400">ไม่มีช่วงเปรียบเทียบ</span>;
  }
  const positive = value >= 0;
  const isGood = invertGood ? !positive : positive;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
        isGood ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"
      }`}
    >
      {positive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {positive ? "+" : ""}
      {value}% เทียบวันก่อนหน้า
    </span>
  );
}

const CHANNEL_COLORS = ["#075B3B", "#2563EB", "#14B8A6", "#F59E0B", "#8B5CF6", "#E11D48"];
const RISK_DONUT_META = [
  { key: "CRITICAL" as const, label: "วิกฤต (Critical)", color: "#DC2626" },
  { key: "HIGH" as const, label: "สูง (High)", color: "#EA580C" },
  { key: "MEDIUM" as const, label: "ปานกลาง (Medium)", color: "#F59E0B" },
  { key: "LOW" as const, label: "ต่ำ (Low)", color: "#0284C7" },
];

function formatCompactTHB(n: number): string {
  if (n >= 1_000_000) return `฿${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `฿${Math.round(n / 1_000)}K`;
  return `฿${n}`;
}

export function ExecutiveKpiView() {
  const [kpi, setKpi] = useState<ExecutiveKpiResponse | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [trendMode, setTrendMode] = useState<"CASES" | "SAVED" | "RESOLUTION">("CASES");
  const [donutMode, setDonutMode] = useState<"CHANNEL" | "RISK">("CHANNEL");
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [hoveredSliceIdx, setHoveredSliceIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchExecutiveKpi({ startDate, endDate });
      setKpi(res);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !kpi) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        กำลังโหลดรายงานภาพรวมผู้บริหาร...
      </div>
    );
  }

  if (!kpi) return null;

  const resolutionRate =
    kpi.totalAlerts > 0 ? Math.round((kpi.closedCount / kpi.totalAlerts) * 100) : 0;

  // Prepare X/Y Trend Chart data
  const days = kpi.dailyTrend;
  const yMax =
    trendMode === "CASES"
      ? Math.max(10, Math.ceil(Math.max(1, ...days.map((d) => d.total)) / 10) * 10)
      : trendMode === "SAVED"
        ? Math.max(100_000, Math.ceil(Math.max(1, ...days.map((d) => d.amountSaved)) / 500_000) * 500_000)
        : 100;

  const yTicks = [yMax, Math.round((yMax * 2) / 3), Math.round(yMax / 3), 0];

  // Prepare Donut Chart slices
  const donutSlices =
    donutMode === "CHANNEL"
      ? (kpi.channelBreakdown || []).map((c, idx) => ({
          label: c.channel,
          value: c.count,
          sub: formatTHB(c.amount),
          color: CHANNEL_COLORS[idx % CHANNEL_COLORS.length],
        }))
      : RISK_DONUT_META.map((r) => ({
          label: r.label,
          value: kpi.riskBreakdown?.[r.key] ?? 0,
          sub: `${
            kpi.totalAlerts > 0
              ? Math.round(((kpi.riskBreakdown?.[r.key] ?? 0) / kpi.totalAlerts) * 100)
              : 0
          }% ของทั้งหมด`,
          color: r.color,
        })).filter((s) => s.value > 0);

  const donutTotal = donutSlices.reduce((s, x) => s + x.value, 0);
  const RADIUS = 54;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
  let runningOffset = 0;

  const hoveredDay = hoveredDayIdx !== null ? days[hoveredDayIdx] || null : null;
  const hoveredSlice = hoveredSliceIdx !== null ? donutSlices[hoveredSliceIdx] || null : null;

  return (
    <div className="space-y-4">
      {/* Header & Date Range Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div>
          <h2 className="text-sm font-bold text-slate-900 sm:text-base">
            ภาพรวมผลการดำเนินงานศูนย์เฝ้าระวังทุจริต (Executive KPI)
          </h2>
          <p className="text-xs text-slate-500">
            สรุปมูลค่าที่ช่วยระงับ/อายัดได้ทัน แนวโน้มรายวัน สัดส่วนความเสี่ยง และผลงานรายเจ้าหน้าที่
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <Calendar className="h-3.5 w-3.5 text-[#075B3B]" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="วันที่เริ่มต้น"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold outline-none focus:border-[#075B3B]"
            />
            <span>ถึง</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="วันที่สิ้นสุด"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold outline-none focus:border-[#075B3B]"
            />
          </div>
          {(startDate || endDate) && (
            <button
              onClick={() => {
                setStartDate("");
                setEndDate("");
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              ทุกช่วงเวลา
            </button>
          )}
          <button
            onClick={load}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            อัปเดต
          </button>
        </div>
      </div>

      {/* 4 Hero Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-800/30 bg-gradient-to-br from-[#075B3B] to-[#0D8056] p-5 text-white shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-100">
            <span>มูลค่าที่ระงับ/อายัดได้ทัน (Amount Saved)</span>
            <ShieldCheck className="h-5 w-5 text-amber-300" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-white">
            {formatTHB(kpi.amountSaved)}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs text-emerald-100">
            <span>จากเสี่ยงรวม {formatTHB(kpi.totalAtRisk)}</span>
            {kpi.periodComparison?.savedDeltaPct !== undefined &&
              kpi.periodComparison?.savedDeltaPct !== null && (
                <span className="rounded-full bg-white/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                  {kpi.periodComparison.savedDeltaPct >= 0 ? "+" : ""}
                  {kpi.periodComparison.savedDeltaPct}% vs วันก่อน
                </span>
              )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>ความแม่นยำ / อัตราเตือนหลอก (FP Rate)</span>
            <Target className="h-5 w-5 text-[#075B3B]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-slate-900">
              {kpi.precisionRate}%
            </span>
            <span className="font-mono text-xs font-bold text-amber-700">
              FP: {kpi.falsePositiveRate}%
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            ยืนยันทุจริต <strong className="font-mono">{kpi.truePositiveCount}</strong> · ปกติ{" "}
            <strong className="font-mono">{kpi.falsePositiveCount}</strong> เคส
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>เวลาเฉลี่ยในการปิดเคส (Avg Resolution)</span>
            <Clock className="h-5 w-5 text-purple-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-3xl font-bold text-slate-900">
              {kpi.avgResolutionMins}
            </span>
            <span className="text-sm font-semibold text-slate-500">นาที / เคส</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-[#075B3B]">เป้าหมาย SLA ≤ 5.0 นาที</span>
            <span className="font-mono text-slate-500">ปิดเคสแล้ว {resolutionRate}%</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>ปริมาณเคสทั้งหมดในช่วงที่เลือก</span>
            <CheckCircle2 className="h-5 w-5 text-amber-600" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-slate-900">
            {kpi.totalAlerts.toLocaleString("th-TH")}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-xs text-slate-500">
            <span>
              ปิดแล้ว <strong className="font-mono">{kpi.closedCount}</strong> · รอตรวจ{" "}
              <strong className="font-mono">{kpi.openCount}</strong>
            </span>
            <DeltaBadge value={kpi.periodComparison?.alertsDeltaPct ?? null} invertGood />
          </div>
        </div>
      </div>

      {/* Main Executive Visual Row: X/Y Trend Chart (Left 7 cols) + Donut Distribution Chart (Right 5 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Interactive X/Y Trend Bar Chart */}
        <div
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7"
          onMouseLeave={() => setHoveredDayIdx(null)}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <BarChart3 className="h-4 w-4 text-[#075B3B]" />
                กราฟแนวโน้มผลการดำเนินงานรายวัน
              </h3>
              <p className="text-[11px] text-slate-500">
                {trendMode === "CASES"
                  ? "แกน Y: จำนวนเคส (ทั้งหมด vs ทุจริต/อายัด) · แกน X: วันที่"
                  : trendMode === "SAVED"
                    ? "แกน Y: มูลค่าที่ระงับ/อายัดได้ทัน (บาท) · แกน X: วันที่"
                    : "แกน Y: อัตราการปิดเคส (%) · แกน X: วันที่"}
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
              {(
                [
                  { id: "CASES" as const, label: "เคสทุจริต" },
                  { id: "SAVED" as const, label: "มูลค่าที่ระงับได้" },
                  { id: "RESOLUTION" as const, label: "% ปิดเคส" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => setTrendMode(m.id)}
                  className={`rounded-md px-2.5 py-1 font-bold transition ${
                    trendMode === m.id
                      ? "bg-[#075B3B] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {days.length === 0 ? (
            <div className="flex h-52 items-center justify-center text-xs text-slate-400">
              ไม่มีข้อมูลในช่วงวันที่ที่เลือก
            </div>
          ) : (
            <div>
              {/* Live Hover Summary Strip */}
              <div className="mb-2 flex min-h-[24px] items-center justify-between text-[11px]">
                {hoveredDay ? (
                  <span className="rounded-md bg-slate-50 px-2.5 py-0.5 font-mono font-semibold text-slate-800 ring-1 ring-slate-200">
                    {formatThaiDateLabel(hoveredDay.date)} : ทั้งหมด {hoveredDay.total} เคส · ทุจริต/อายัด{" "}
                    <strong className="text-red-700">{hoveredDay.fraudOrFrozen}</strong> · ระงับได้{" "}
                    <strong className="text-[#075B3B]">{formatTHB(hoveredDay.amountSaved)}</strong>
                  </span>
                ) : (
                  <span className="text-slate-400">ชี้เมาส์ที่แท่งกราฟเพื่อดูรายละเอียดแต่ละวัน</span>
                )}
                <div className="flex items-center gap-3 text-[10px] text-slate-500">
                  {trendMode === "CASES" && (
                    <>
                      <span className="flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-xs bg-[#0D8056]/75" />
                        เคสทั้งหมด
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-xs bg-red-600" />
                        ทุจริต/อายัด
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Plot Row with Y-Axis */}
              <div className="flex items-stretch gap-2.5">
                <div className="flex h-44 w-14 shrink-0 flex-col justify-between text-right font-mono text-[10px] font-semibold text-slate-500">
                  {yTicks.map((t, i) => (
                    <span key={i} className="leading-none">
                      {trendMode === "SAVED"
                        ? formatCompactTHB(t)
                        : trendMode === "RESOLUTION"
                          ? `${t}%`
                          : t}
                    </span>
                  ))}
                </div>

                <div className="relative flex h-44 flex-1 items-end justify-around gap-3 border-b border-l border-slate-300 bg-slate-50/40 px-4 pt-3">
                  {/* Horizontal Gridlines */}
                  {[0, 33.3, 66.6].map((topPct) => (
                    <div
                      key={topPct}
                      style={{ top: `${topPct}%` }}
                      className="pointer-events-none absolute right-0 left-0 border-t border-dashed border-slate-200"
                    />
                  ))}

                  {days.map((d, idx) => {
                    const closed = d.closedCount ?? d.fraudOrFrozen + d.safe;
                    const resPct = d.total > 0 ? Math.round((closed / d.total) * 100) : 0;
                    const totalH = Math.max(4, Math.round((d.total / yMax) * 100));
                    const fraudH = Math.max(4, Math.round((d.fraudOrFrozen / yMax) * 100));
                    const savedH = Math.max(4, Math.round((d.amountSaved / yMax) * 100));
                    const isHovered = hoveredDayIdx === idx;

                    return (
                      <div
                        key={d.date}
                        onMouseEnter={() => setHoveredDayIdx(idx)}
                        className={`relative z-10 flex h-full flex-1 cursor-pointer items-end justify-center gap-1.5 rounded-t-lg px-1 transition ${
                          isHovered ? "bg-emerald-50/60" : ""
                        }`}
                      >
                        {trendMode === "CASES" ? (
                          <>
                            <div
                              style={{ height: `${totalH}%` }}
                              className="relative w-6 max-w-[32px] rounded-t-md bg-[#0D8056]/80 transition-all"
                            >
                              <span className="absolute -top-4 left-1/2 -translate-x-1/2 font-mono text-[10px] font-bold text-slate-700">
                                {d.total}
                              </span>
                            </div>
                            <div
                              style={{ height: `${fraudH}%` }}
                              className="relative w-6 max-w-[32px] rounded-t-md bg-red-600 transition-all"
                            >
                              <span className="absolute -top-4 left-1/2 -translate-x-1/2 font-mono text-[10px] font-bold text-red-700">
                                {d.fraudOrFrozen}
                              </span>
                            </div>
                          </>
                        ) : trendMode === "SAVED" ? (
                          <div
                            style={{ height: `${savedH}%` }}
                            className="relative w-10 max-w-[48px] rounded-t-md bg-[#075B3B] transition-all"
                          >
                            <span className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] font-bold text-[#075B3B]">
                              {formatCompactTHB(d.amountSaved)}
                            </span>
                          </div>
                        ) : (
                          <div
                            style={{ height: `${Math.max(4, resPct)}%` }}
                            className="relative w-10 max-w-[48px] rounded-t-md bg-emerald-600 transition-all"
                          >
                            <span className="absolute -top-4 left-1/2 -translate-x-1/2 font-mono text-[10px] font-bold text-[#075B3B]">
                              {resPct}%
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* X-Axis Date Labels */}
              <div className="mt-1.5 flex pl-[66px]">
                {days.map((d, idx) => (
                  <div
                    key={d.date}
                    onMouseEnter={() => setHoveredDayIdx(idx)}
                    className={`flex-1 cursor-pointer text-center text-[11px] ${
                      hoveredDayIdx === idx
                        ? "font-bold text-[#075B3B]"
                        : "font-medium text-slate-600"
                    }`}
                  >
                    {formatThaiDateLabel(d.date)}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Interactive SVG Donut Chart (Channel / Risk Distribution) */}
        <div
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5"
          onMouseLeave={() => setHoveredSliceIdx(null)}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <PieChart className="h-4 w-4 text-[#075B3B]" />
              สัดส่วนเคสต้องสงสัย
            </h3>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
              <button
                onClick={() => {
                  setDonutMode("CHANNEL");
                  setHoveredSliceIdx(null);
                }}
                className={`rounded-md px-2.5 py-1 font-bold transition ${
                  donutMode === "CHANNEL"
                    ? "bg-[#075B3B] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                ตามช่องทาง
              </button>
              <button
                onClick={() => {
                  setDonutMode("RISK");
                  setHoveredSliceIdx(null);
                }}
                className={`rounded-md px-2.5 py-1 font-bold transition ${
                  donutMode === "RISK"
                    ? "bg-[#075B3B] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                ระดับความเสี่ยง
              </button>
            </div>
          </div>

          {donutTotal === 0 ? (
            <div className="flex h-48 items-center justify-center text-xs text-slate-400">
              ไม่มีข้อมูลในช่วงวันที่ที่เลือก
            </div>
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
              {/* SVG Donut */}
              <div className="relative mx-auto flex h-40 w-40 items-center justify-center sm:col-span-5">
                <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                  <circle
                    cx="70"
                    cy="70"
                    r={RADIUS}
                    fill="none"
                    stroke="#f1f5f9"
                    strokeWidth="20"
                  />
                  {donutSlices.map((slice, idx) => {
                    const pct = slice.value / donutTotal;
                    const rawDash = pct * CIRCUMFERENCE;
                    const gap = donutSlices.length > 1 ? 3 : 0;
                    const dash = Math.max(2, rawDash - gap);
                    const offset = -runningOffset;
                    runningOffset += rawDash;
                    const isHovered = hoveredSliceIdx === idx;
                    return (
                      <circle
                        key={slice.label}
                        cx="70"
                        cy="70"
                        r={RADIUS}
                        fill="none"
                        stroke={slice.color}
                        strokeWidth={isHovered ? 24 : 20}
                        strokeDasharray={`${dash} ${CIRCUMFERENCE}`}
                        strokeDashoffset={offset}
                        onMouseEnter={() => setHoveredSliceIdx(idx)}
                        className="cursor-pointer transition-all"
                      />
                    );
                  })}
                </svg>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-2xl font-bold text-slate-900">
                    {hoveredSlice ? hoveredSlice.value : donutTotal}
                  </span>
                  <span className="max-w-[82px] truncate text-[10px] font-semibold text-slate-500">
                    {hoveredSlice ? hoveredSlice.label : "เคสทั้งหมด"}
                  </span>
                </div>
              </div>

              {/* Legend */}
              <div className="space-y-2 sm:col-span-7">
                {donutSlices.map((slice, idx) => {
                  const pct = Math.round((slice.value / donutTotal) * 100);
                  const isHovered = hoveredSliceIdx === idx;
                  return (
                    <div
                      key={slice.label}
                      onMouseEnter={() => setHoveredSliceIdx(idx)}
                      className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition ${
                        isHovered ? "bg-slate-100" : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: slice.color }}
                        />
                        <div className="min-w-0">
                          <div className="truncate font-bold text-slate-800">{slice.label}</div>
                          <div className="font-mono text-[10px] text-slate-500">{slice.sub}</div>
                        </div>
                      </div>
                      <div className="shrink-0 pl-2 text-right font-mono">
                        <span className="font-bold text-slate-900">{slice.value}</span>
                        <span className="ml-1 text-[10px] text-slate-500">({pct}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Branch Risk Ranking + Operator Performance */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Building2 className="h-4 w-4 text-[#075B3B]" />
            อันดับสาขาที่พบความเสี่ยงสูงสุด (Branch Risk Ranking)
          </h3>
          <div className="mt-3 divide-y divide-slate-100">
            {kpi.topBranches.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                ไม่มีข้อมูลในช่วงวันที่ที่เลือก
              </div>
            ) : (
              kpi.topBranches.map((b, idx) => (
                <div
                  key={`${b.branch}-${idx}`}
                  className="flex items-center justify-between py-2.5 text-xs"
                >
                  <div>
                    <span className="mr-2 font-mono font-bold text-slate-400">#{idx + 1}</span>
                    <span className="font-bold text-slate-800">{b.branch}</span>
                    <span className="ml-1.5 text-slate-500">({b.province})</span>
                  </div>
                  <div className="text-right">
                    <span className="rounded-full bg-red-50 px-2 py-0.5 font-mono font-bold text-red-700">
                      {b.count} เคส
                    </span>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                      {formatTHB(b.amount)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Award className="h-4 w-4 text-amber-500" />
            ผลงานการคัดกรองรายเจ้าหน้าที่ (Operator Performance)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500">
                  <th className="px-3 py-2">เจ้าหน้าที่</th>
                  <th className="px-3 py-2 text-right">รับผิดชอบ</th>
                  <th className="px-3 py-2 text-right">อายัด</th>
                  <th className="px-3 py-2 text-right">ทุจริต</th>
                  <th className="px-3 py-2 text-right">ปกติ</th>
                  <th className="px-3 py-2 text-right">มูลค่าที่ระงับได้</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kpi.operatorStats.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                      ยังไม่มีข้อมูลการรับเคสของเจ้าหน้าที่ในช่วงนี้
                    </td>
                  </tr>
                ) : (
                  kpi.operatorStats.map((op) => (
                    <tr key={op.operator} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-bold text-slate-900">{op.operator}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold">{op.handled}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-purple-700">
                        {op.frozen}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-red-700">
                        {op.confirmedFraud}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-[#075B3B]">
                        {op.safe}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-[#075B3B]">
                        {formatTHB(op.amountSaved)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
