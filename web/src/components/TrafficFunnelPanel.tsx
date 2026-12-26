"use client";

import { useState } from "react";
import { Activity, ArrowRight, Filter, Gauge } from "lucide-react";
import type {
  DailyTelemetryPoint,
  HourlyTelemetryPoint,
  TelemetryResponse,
} from "@/types/fraud";
import { SegmentedControl } from "./SegmentedControl";

interface TrafficFunnelPanelProps {
  telemetry: TelemetryResponse | null;
}

type ChartMode = "DAILY" | "WEEKLY" | "MONTHLY";

function formatCompactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return n.toLocaleString("th-TH");
}

function formatAxisTick(n: number): string {
  if (n === 0) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

function getNiceCeil(maxVal: number): number {
  if (maxVal <= 100) return 100;
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const normalized = maxVal / magnitude;
  let nice;
  if (normalized <= 1.2) nice = 1.2;
  else if (normalized <= 1.5) nice = 1.5;
  else if (normalized <= 2) nice = 2;
  else if (normalized <= 3) nice = 3;
  else if (normalized <= 5) nice = 5;
  else if (normalized <= 8) nice = 8;
  else nice = 10;
  return Math.round(nice * magnitude);
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function TrafficFunnelPanel({ telemetry }: TrafficFunnelPanelProps) {
  const [chartMode, setChartMode] = useState<ChartMode>("DAILY");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!telemetry) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="h-44 animate-pulse rounded-xl bg-slate-100" />
      </section>
    );
  }

  const peakBadge =
    telemetry.peakStatus === "PEAK"
      ? { label: "Peak Load", cls: "bg-red-50 text-red-700 border-red-200" }
      : telemetry.peakStatus === "NORMAL"
        ? { label: "ปกติ", cls: "bg-emerald-50 text-[#075B3B] border-emerald-200" }
        : { label: "Off-Peak", cls: "bg-sky-50 text-sky-700 border-sky-200" };

  // Normalize active dataset across Daily (24h), Weekly (7d), Monthly (30d)
  type UnifiedPoint = {
    key: string;
    label: string;
    axisLabel: string;
    txCount: number;
    ruleHits: number;
    alertCount: number;
    isCurrent: boolean;
    isFuture: boolean;
  };

  let dataset: UnifiedPoint[] = [];
  if (chartMode === "DAILY") {
    dataset = telemetry.hours.map((h: HourlyTelemetryPoint) => ({
      key: `h-${h.hour}`,
      label: `เวลา ${h.label} น.`,
      axisLabel: `${String(h.hour).padStart(2, "0")}:00`,
      txCount: h.txCount,
      ruleHits: h.ruleHits,
      alertCount: h.alertCount,
      isCurrent: h.isCurrent,
      isFuture: h.isFuture,
    }));
  } else {
    const raw: DailyTelemetryPoint[] =
      chartMode === "WEEKLY" ? telemetry.weekly || [] : telemetry.monthly || [];
    dataset = raw.map((d) => ({
      key: d.date,
      label: d.isToday ? `${d.label} (วันนี้)` : d.label,
      axisLabel: d.shortLabel,
      txCount: d.txCount,
      ruleHits: d.ruleHits,
      alertCount: d.alertCount,
      isCurrent: d.isToday,
      isFuture: false,
    }));
  }

  const rawMax = Math.max(
    chartMode === "DAILY" ? 1000 : 1_000_000,
    ...dataset.map((p) => p.txCount)
  );
  const yMax = getNiceCeil(rawMax);
  const yTicks = [yMax, Math.round((yMax * 2) / 3), Math.round(yMax / 3), 0];

  const W = 1200;
  const H = 136;
  const PAD_TOP = 8;
  const PAD_BOTTOM = 2;
  const plotH = H - PAD_TOP - PAD_BOTTOM;
  const colW = dataset.length > 0 ? W / dataset.length : W;

  const allPoints = dataset.map((item, idx) => {
    const x = colW * idx + colW / 2;
    const ratio = item.isFuture ? 0 : Math.min(1, item.txCount / yMax);
    const y = PAD_TOP + plotH * (1 - ratio);
    return { x, y, idx, item };
  });

  const activePoints = allPoints.filter((p) => !p.item.isFuture);
  const linePath = buildSmoothPath(activePoints);
  const areaPath =
    activePoints.length > 0
      ? `${linePath} L ${activePoints[activePoints.length - 1].x.toFixed(1)} ${(PAD_TOP + plotH).toFixed(1)} L ${activePoints[0].x.toFixed(1)} ${(PAD_TOP + plotH).toFixed(1)} Z`
      : "";

  const currentPoint = allPoints.find((p) => p.item.isCurrent);
  const hoveredPoint = hoveredIdx !== null ? allPoints[hoveredIdx] || null : null;
  const displayPoint = hoveredPoint || currentPoint || allPoints[allPoints.length - 1];

  return (
    <section
      className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-xs"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      {/* Top Row: Compact Inline Funnel Summary + 3-Mode Chart Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        {/* Left: Compact Funnel Metrics */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-slate-900">
            <Activity className="h-4 w-4 text-[#075B3B]" />
            <span>ปริมาณธุรกรรม</span>
          </div>

          <span className="hidden h-4 w-px bg-slate-200 sm:inline-block" />

          <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1 text-[11px] ring-1 ring-slate-200/80">
            <span className="text-slate-500">สแกนวันนี้</span>
            <strong className="font-mono text-slate-900">
              {formatCompactNumber(telemetry.totalScannedTx)}
            </strong>
            <ArrowRight className="h-3 w-3 text-slate-400" />
            <span className="text-amber-800">เข้าเงื่อนไข</span>
            <strong className="font-mono text-amber-900">
              {telemetry.totalRuleHits.toLocaleString("th-TH")}
            </strong>
            <ArrowRight className="h-3 w-3 text-slate-400" />
            <span className="inline-flex items-center gap-0.5 text-[#075B3B]">
              <Filter className="h-2.5 w-2.5" />
              คิวตรวจ
            </span>
            <strong className="font-mono text-[#075B3B]">
              {telemetry.uniqueAccountsFlagged.toLocaleString("th-TH")} บัญชี
            </strong>
            <span className="hidden font-mono text-[10px] text-[#0D8056] md:inline">
              (กรองออก {telemetry.filterReductionPct}%)
            </span>
          </div>

          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold ${peakBadge.cls}`}
          >
            <Gauge className="h-3 w-3" />
            {telemetry.liveTps.toLocaleString("th-TH")}/วิ · {peakBadge.label}
          </span>
        </div>

        {/* Right: Daily / Weekly / Monthly Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          {displayPoint && (
            <span className="hidden rounded-md bg-slate-50 px-2 py-1 font-mono text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200/80 xl:inline">
              {displayPoint.item.label} :{" "}
              {displayPoint.item.isFuture
                ? "ยังไม่ถึงเวลา"
                : `${formatCompactNumber(displayPoint.item.txCount)} รายการ · ${displayPoint.item.alertCount} เคส`}
            </span>
          )}

          <SegmentedControl
            value={chartMode}
            onChange={(val) => {
              setChartMode(val);
              setHoveredIdx(null);
            }}
            options={[
              { value: "DAILY" as const, label: "รายวัน (24 ชม.)" },
              { value: "WEEKLY" as const, label: "รายสัปดาห์ (7 วัน)" },
              { value: "MONTHLY" as const, label: "รายเดือน (30 วัน)" },
            ]}
          />
        </div>
      </div>

      {/* Axis Unit & Legend Row */}
      <div className="mt-2.5 mb-1 flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-slate-500">
        <span>
          แกน Y:{" "}
          {chartMode === "DAILY"
            ? "จำนวนรายการ (ธุรกรรม/ชม.)"
            : "จำนวนรายการรวม (ล้านรายการ/วัน)"}
        </span>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#075B3B]" />
            ปริมาณธุรกรรม
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            {chartMode === "DAILY" ? "ชม.ปัจจุบัน" : "วันนี้"}
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-red-600" />
            ชั่วโมงผิดปกติ
          </span>
        </div>
      </div>

      {/* Plot Row (Y-Axis strictly matched to h-36 plot area) */}
      <div className="flex items-stretch gap-2.5">
        <div className="flex h-36 w-11 shrink-0 flex-col justify-between text-right font-mono text-[10px] font-semibold text-slate-500">
          {yTicks.map((tick, idx) => (
            <span key={idx} className="leading-none">
              {formatAxisTick(tick)}
            </span>
          ))}
        </div>

        <div className="relative h-36 min-w-0 flex-1 border-b border-l border-slate-300 bg-slate-50/40">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-full w-full overflow-visible"
            preserveAspectRatio="none"
            role="img"
            aria-label="กราฟเส้นปริมาณธุรกรรม"
          >
            <defs>
              <linearGradient id="baacUnifiedGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0D8056" stopOpacity="0.28" />
                <stop offset="75%" stopColor="#0D8056" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#0D8056" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {[0, 1 / 3, 2 / 3].map((frac, idx) => {
              const gy = PAD_TOP + plotH * frac;
              return (
                <line
                  key={idx}
                  x1={0}
                  y1={gy}
                  x2={W}
                  y2={gy}
                  stroke="#cbd5e1"
                  strokeDasharray="3 3"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}

            {chartMode === "DAILY" &&
              activePoints.length > 0 &&
              activePoints.length < dataset.length && (
                <line
                  x1={activePoints[activePoints.length - 1].x}
                  y1={PAD_TOP + plotH}
                  x2={allPoints[allPoints.length - 1].x}
                  y2={PAD_TOP + plotH}
                  stroke="#cbd5e1"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  vectorEffect="non-scaling-stroke"
                />
              )}

            {areaPath && <path d={areaPath} fill="url(#baacUnifiedGradient)" />}

            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="#075B3B"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            )}

            {currentPoint && (
              <line
                x1={currentPoint.x}
                y1={0}
                x2={currentPoint.x}
                y2={H}
                stroke="#f59e0b"
                strokeDasharray="3 3"
                strokeWidth={1.4}
                vectorEffect="non-scaling-stroke"
              />
            )}

            {hoveredPoint && !hoveredPoint.item.isFuture && (
              <line
                x1={hoveredPoint.x}
                y1={0}
                x2={hoveredPoint.x}
                y2={H}
                stroke="#075B3B"
                strokeDasharray="2 2"
                strokeWidth={1.2}
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>

          {/* Crisp Circular HTML Dots + Hover Zones */}
          <div className="pointer-events-none absolute inset-0 flex">
            {allPoints.map((p) => {
              const isHovered = hoveredIdx === p.idx;
              const isAnomaly = p.item.alertCount >= 3;
              const showDot =
                !p.item.isFuture &&
                (chartMode === "WEEKLY" ||
                  isHovered ||
                  p.item.isCurrent ||
                  isAnomaly);
              const topPct = (p.y / H) * 100;
              const dotClass = p.item.isCurrent
                ? "h-3 w-3 bg-amber-500 ring-2 ring-amber-200"
                : isHovered
                  ? "h-3 w-3 bg-[#075B3B] ring-2 ring-emerald-200"
                  : isAnomaly
                    ? "h-2.5 w-2.5 bg-red-600"
                    : "h-2 w-2 bg-[#075B3B]";

              return (
                <div
                  key={p.item.key}
                  onMouseEnter={() => setHoveredIdx(p.idx)}
                  className="pointer-events-auto relative h-full flex-1 cursor-pointer"
                >
                  {showDot && (
                    <span
                      style={{ top: `${topPct}%` }}
                      className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-xs ${dotClass}`}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Floating Hover Tooltip */}
          {hoveredPoint && (
            <div
              style={{
                left: `${Math.min(
                  86,
                  Math.max(14, ((hoveredPoint.idx + 0.5) / dataset.length) * 100)
                )}%`,
              }}
              className="pointer-events-none absolute top-1.5 z-20 -translate-x-1/2 rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 text-[11px] shadow-md backdrop-blur-xs"
            >
              <div className="font-mono font-bold text-slate-900">{hoveredPoint.item.label}</div>
              {hoveredPoint.item.isFuture ? (
                <div className="text-slate-500">ยังไม่ถึงช่วงเวลานี้</div>
              ) : (
                <div className="mt-0.5 space-y-0.5 font-mono text-[10px]">
                  <div className="text-[#075B3B]">
                    ธุรกรรม: <strong>{hoveredPoint.item.txCount.toLocaleString("th-TH")}</strong>{" "}
                    รายการ
                  </div>
                  <div className="text-slate-600">
                    เข้าเงื่อนไข: {hoveredPoint.item.ruleHits.toLocaleString("th-TH")} · คิวตรวจ:{" "}
                    <strong className={hoveredPoint.item.alertCount > 0 ? "text-red-600" : ""}>
                      {hoveredPoint.item.alertCount} เคส
                    </strong>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* X-Axis Labels (responsive density so labels never overlap when resizing) */}
      <div className="mt-1.5 flex pl-[54px] font-mono text-[10px]">
        {dataset.map((item, idx) => {
          const isMonthlyMajor =
            idx === 0 || idx === dataset.length - 1 || idx % 3 === 0 || hoveredIdx === idx;
          const isDailyMajor = idx % 3 === 0 || idx === dataset.length - 1 || hoveredIdx === idx;
          const isDailyMedium = idx % 2 === 0 || idx === dataset.length - 1 || hoveredIdx === idx;

          const labelVisClass =
            chartMode === "MONTHLY"
              ? isMonthlyMajor
                ? ""
                : "hidden"
              : chartMode === "DAILY"
                ? isDailyMajor
                  ? ""
                  : isDailyMedium
                    ? "hidden md:inline"
                    : "hidden xl:inline"
                : "";

          return (
            <div
              key={item.key}
              onMouseEnter={() => setHoveredIdx(idx)}
              className={`flex-1 cursor-pointer truncate text-center ${
                item.isCurrent
                  ? "font-bold text-amber-700"
                  : hoveredIdx === idx
                    ? "font-bold text-[#075B3B]"
                    : item.isFuture
                      ? "text-slate-300"
                      : "font-medium text-slate-600"
              }`}
            >
              <span className={labelVisClass}>{item.axisLabel}</span>
            </div>
          );
        })}
      </div>

      {/* X-Axis Title */}
      <div className="mt-0.5 pl-[54px] text-center text-[10px] font-semibold text-slate-500">
        แกน X:{" "}
        {chartMode === "DAILY"
          ? "ช่วงเวลา (00:00 – 23:00 น.)"
          : chartMode === "WEEKLY"
            ? "วันที่ (ย้อนหลัง 7 วัน)"
            : "วันที่ (ย้อนหลัง 30 วัน)"}
      </div>
    </section>
  );
}
