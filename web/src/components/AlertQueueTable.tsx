"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUpDown,
  BellRing,
  Building2,
  Check,
  Columns3,
  Eye,
  Filter,
  Lock,
  RotateCcw,
  Search,
  ShieldAlert,
  Timer,
  UserCheck,
  X,
} from "lucide-react";
import type { AlertStatus, FraudAlert, RiskLevel, SummaryResponse } from "@/types/fraud";
import type { OperatorProfile, TableDensity } from "@/types/ui";
import {
  CHANNEL_OPTIONS,
  formatTHB,
  formatTimeAgo,
  formatTimeOnly,
  RISK_META,
  STATUS_META,
} from "@/lib/format";
import { FreezeConfirmModal } from "./FreezeConfirmModal";

const RISK_FILTER_TABS: Array<{ value: "ALL" | RiskLevel; label: string }> = [
  { value: "ALL", label: "ทุกระดับ" },
  { value: "CRITICAL", label: "วิกฤต" },
  { value: "HIGH", label: "สูง" },
  { value: "MEDIUM", label: "ปานกลาง" },
  { value: "LOW", label: "ต่ำ" },
];

type ColumnKey = "time" | "account" | "rules" | "amount" | "risk" | "status" | "actions";

const COLUMN_DEFS: Array<{ key: ColumnKey; label: string; locked?: boolean }> = [
  { key: "time", label: "เวลา / รหัส / SLA" },
  { key: "account", label: "บัญชี ธ.ก.ส.", locked: true },
  { key: "rules", label: "เงื่อนไข & พฤติกรรม" },
  { key: "amount", label: "ยอดเงิน / ช่องทาง" },
  { key: "risk", label: "ความเสี่ยง" },
  { key: "status", label: "สถานะ / ผู้รับเคส" },
  { key: "actions", label: "คัดกรองด่วน", locked: true },
];

function formatWaitDuration(mins: number): string {
  if (mins >= 1440) {
    return `${Math.floor(mins / 1440)} วัน`;
  }
  if (mins >= 60) {
    return `${Math.floor(mins / 60)} ชม.`;
  }
  return `${mins} น.`;
}

function getSlaInfo(timestamp: string, status: AlertStatus, isTopUrgent = false) {
  if (status !== "OPEN") return null;
  const mins = Math.max(0, Math.floor((Date.now() - new Date(timestamp).getTime()) / 60000));
  if (mins >= 180) {
    return {
      label: `ด่วนมาก ${formatWaitDuration(mins)}`,
      cls: isTopUrgent
        ? "bg-red-600 text-white"
        : "bg-red-50/80 text-red-700 border border-red-200",
    };
  }
  if (mins >= 60) {
    return {
      label: `เลย SLA ${formatWaitDuration(mins)}`,
      cls: "bg-orange-50 text-orange-800 border border-orange-200",
    };
  }
  if (mins >= 15) {
    return {
      label: `รอ ${mins} น.`,
      cls: "bg-amber-50 text-amber-800 border border-amber-200",
    };
  }
  return {
    label: mins === 0 ? "ใหม่ < 1 น." : `รอ ${mins} น.`,
    cls: "bg-slate-100 text-slate-600",
  };
}

interface AlertQueueTableProps {
  alerts: FraudAlert[];
  total: number;
  loading: boolean;
  summary: SummaryResponse | null;
  pendingCount: number;
  onFlushPending: () => void;
  newIds: Record<string, boolean>;
  currentOperator: OperatorProfile;
  density: TableDensity;
  riskFilter: "ALL" | RiskLevel;
  onChangeRiskFilter: (risk: "ALL" | RiskLevel) => void;
  searchText: string;
  onChangeSearchText: (val: string) => void;
  minRulesFilter: string;
  onChangeMinRulesFilter: (val: string) => void;
  statusFilter: string;
  onChangeStatusFilter: (val: string) => void;
  channelFilter: string;
  onChangeChannelFilter: (val: string) => void;
  sortBy: "priority" | "timestamp" | "matchedRuleCount" | "riskScore" | "amount";
  onChangeSortBy: (
    val: "priority" | "timestamp" | "matchedRuleCount" | "riskScore" | "amount"
  ) => void;
  sortOrder: "desc" | "asc";
  onToggleSortOrder: () => void;
  activeFilterCount: number;
  onResetFilters: () => void;
  onSelectAlert: (alert: FraudAlert, list?: FraudAlert[]) => void;
  onClaimAlert: (id: string) => void;
  onQuickTriage: (
    e: React.MouseEvent,
    alert: FraudAlert,
    nextStatus: AlertStatus,
    defaultNote: string
  ) => void;
  onBulkAction: (ids: string[], action: "CLAIM" | AlertStatus, reason?: string) => Promise<void>;
  page: number;
  pageSize: 12 | 30 | "ALL";
  onChangePage: (nextPage: number) => void;
  onChangePageSize: (size: 12 | 30 | "ALL") => void;
}

export function AlertQueueTable({
  alerts,
  total,
  loading,
  summary,
  pendingCount,
  onFlushPending,
  newIds,
  currentOperator,
  density,
  riskFilter,
  onChangeRiskFilter,
  searchText,
  onChangeSearchText,
  minRulesFilter,
  onChangeMinRulesFilter,
  statusFilter,
  onChangeStatusFilter,
  channelFilter,
  onChangeChannelFilter,
  sortBy,
  onChangeSortBy,
  onToggleSortOrder,
  activeFilterCount,
  onResetFilters,
  onSelectAlert,
  onClaimAlert,
  onQuickTriage,
  onBulkAction,
  page,
  pageSize,
  onChangePage,
  onChangePageSize,
}: AlertQueueTableProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [myCasesOnly, setMyCasesOnly] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkFreezeModalOpen, setBulkFreezeModalOpen] = useState(false);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Record<ColumnKey, boolean>>({
    time: true,
    account: true,
    rules: true,
    amount: true,
    risk: true,
    status: true,
    actions: true,
  });
  const colMenuRef = useRef<HTMLDivElement>(null);

  const canFreeze = true;

  useEffect(() => {
    // Keep selection synced with currently displayed rows
    const currentSet = new Set(alerts.map((a) => a.id));
    setSelectedIds((prev) => prev.filter((id) => currentSet.has(id)));
  }, [alerts]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (colMenuRef.current && !colMenuRef.current.contains(e.target as Node)) {
        setColMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const myCasesCount = alerts.filter((a) => a.assignedTo === currentOperator.name).length;
  const displayedAlerts = myCasesOnly
    ? alerts.filter((a) => a.assignedTo === currentOperator.name)
    : alerts;

  const allSelected =
    displayedAlerts.length > 0 && selectedIds.length === displayedAlerts.length;
  const cellPad =
    density === "compact"
      ? "px-3.5 py-2.5"
      : density === "spacious"
        ? "px-5 py-5"
        : "px-4 py-4";

  function toggleSelectAll() {
    if (allSelected) setSelectedIds([]);
    else setSelectedIds(displayedAlerts.map((a) => a.id));
  }

  function toggleRow(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function runBulk(action: "CLAIM" | AlertStatus, reason?: string) {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await onBulkAction(selectedIds, action, reason);
      setSelectedIds([]);
    } finally {
      setBulkBusy(false);
    }
  }

  const visibleColCount =
    1 + Object.values(visibleCols).filter(Boolean).length;

  // Spotlight: #1 most urgent OPEN alert so analysts can act immediately without hunting
  const topUrgentAlert = alerts.find((a) => a.status === "OPEN") || null;
  // Track top 3 overdue OPEN alerts so only those 3 get solid red badges
  const topThreeOverdueIds = new Set(
    alerts
      .filter(
        (a) =>
          a.status === "OPEN" &&
          Math.floor((Date.now() - new Date(a.timestamp).getTime()) / 60000) >= 180
      )
      .slice(0, 3)
      .map((a) => a.id)
  );

  return (
    <div className="space-y-3">
      {/* Spotlight Card: ตรวจเคสนี้ก่อน */}
      {topUrgentAlert && !loading && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-50/90 via-white to-emerald-50/60 px-4 py-3 shadow-xs">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white shadow-xs">
              <ShieldAlert className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  ตรวจเคสนี้ก่อน
                </span>
                <span className="font-mono text-xs font-bold text-slate-900">
                  {topUrgentAlert.accountNo}
                </span>
                <span className="text-xs font-semibold text-slate-700">
                  {topUrgentAlert.accountName} ({topUrgentAlert.branch})
                </span>
                <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.2 font-mono text-[10px] font-bold text-red-700">
                  คะแนน {topUrgentAlert.riskScore} · ตรง {topUrgentAlert.matchedRuleCount} จาก{" "}
                  {topUrgentAlert.totalRuleCount} กฎ
                </span>
              </div>
              <div className="mt-1 truncate text-xs text-slate-700">
                <strong className="font-mono text-slate-900">
                  {formatTHB(topUrgentAlert.amount)}
                </strong>{" "}
                · {topUrgentAlert.todayBehavior}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!topUrgentAlert.assignedTo && (
              <button
                type="button"
                onClick={() => onClaimAlert(topUrgentAlert.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#075B3B] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#0D8056]"
              >
                <UserCheck className="h-3.5 w-3.5" />
                รับเคสนี้
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectAlert(topUrgentAlert)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 transition hover:border-[#075B3B] hover:text-[#075B3B]"
            >
              <Eye className="h-3.5 w-3.5" />
              เปิดดูรายละเอียด
            </button>
          </div>
        </div>
      )}

    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      {/* Pending Queue Banner */}
      {pendingCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-950 border-b border-amber-200">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-amber-600" />
            <span>
              มีรายการใหม่เข้ามา {pendingCount} รายการ{" "}
              {page > 0
                ? "(กำลังดูหน้าถัดไป จึงพักไว้ไม่ให้ตารางเลื่อน)"
                : "(พักหน้าจอไว้เพื่อไม่ให้ตารางกระโดดระหว่างอ่าน)"}
            </span>
          </div>
          <button
            onClick={onFlushPending}
            className="rounded-lg bg-amber-500 px-3 py-1 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            {page > 0
              ? `กลับหน้าแรกและโหลด ${pendingCount} รายการใหม่`
              : `โหลด ${pendingCount} รายการใหม่ขึ้นด้านบน`}
          </button>
        </div>
      )}

      {/* Multi-Select Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50/90 px-4 py-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-[#075B3B]">
            <span>เลือกไว้ {selectedIds.length} รายการ</span>
            <button
              onClick={() => setSelectedIds([])}
              className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-white"
            >
              <X className="h-3 w-3" />
              ยกเลิก
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              disabled={bulkBusy}
              onClick={() => runBulk("CLAIM")}
              className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-[11px] font-bold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
            >
              <UserCheck className="h-3 w-3" />
              รับเคสทั้งหมด
            </button>
            <button
              disabled={bulkBusy}
              onClick={() => runBulk("RESOLVED_SAFE")}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
            >
              <Check className="h-3 w-3" />
              ปกติทั้งหมด
            </button>
            <button
              disabled={bulkBusy}
              onClick={() => runBulk("CONFIRMED_FRAUD")}
              className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700 disabled:opacity-50"
            >
              <ShieldAlert className="h-3 w-3" />
              ยืนยันทุจริต
            </button>
            <button
              disabled={bulkBusy || !canFreeze}
              onClick={() => setBulkFreezeModalOpen(true)}
              title="จำลองอายัดบัญชีชั่วคราวทั้งหมดที่เลือก (Demo Simulation)"
              className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              <Lock className="h-3 w-3" />
              จำลองอายัดแบบกลุ่ม
            </button>
          </div>
        </div>
      )}

      {/* Filter Header */}
      <div className="border-b border-slate-200 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              คิวตรวจสอบรายการแจ้งเตือน
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
              {displayedAlerts.length} / {total} รายการ
            </span>
            <button
              type="button"
              onClick={() => setMyCasesOnly((v) => !v)}
              title={`แสดงเฉพาะเคสที่มอบหมายให้ ${currentOperator.name}`}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition ${
                myCasesOnly
                  ? "border-[#075B3B] bg-[#075B3B] text-white shadow-xs"
                  : "border-emerald-200 bg-emerald-50/70 text-[#075B3B] hover:bg-emerald-100"
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>เคสของฉัน</span>
              <span
                className={`rounded-full px-1.5 font-mono text-[10px] ${
                  myCasesOnly ? "bg-white/20 text-white" : "bg-emerald-200/70 text-[#075B3B]"
                }`}
              >
                {myCasesCount}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Risk Level Quick Tabs */}
            {RISK_FILTER_TABS.map((tab) => {
              const isActive = riskFilter === tab.value;
              const count =
                tab.value === "ALL" ? summary?.totalAlerts : summary?.riskBreakdown[tab.value];
              return (
                <button
                  key={tab.value}
                  onClick={() => onChangeRiskFilter(tab.value)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${isActive
                    ? "border-[#075B3B] bg-[#075B3B] text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                >
                  <span>{tab.label}</span>
                  {count !== undefined && (
                    <span
                      className={`rounded-full px-1.5 font-mono text-[10px] ${isActive ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"
                        }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}

            {/* Column Visibility Popover */}
            <div ref={colMenuRef} className="relative">
              <button
                onClick={() => setColMenuOpen((v) => !v)}
                title="เลือกคอลัมน์ที่แสดง"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Columns3 className="h-3.5 w-3.5 text-[#075B3B]" />
                <span className="hidden sm:inline">คอลัมน์</span>
              </button>
              {colMenuOpen && (
                <div className="absolute right-0 z-20 mt-1.5 w-52 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl">
                  <div className="mb-1.5 text-[11px] font-bold text-slate-500">
                    แสดง/ซ่อนคอลัมน์
                  </div>
                  <div className="space-y-1">
                    {COLUMN_DEFS.map((col) => (
                      <label
                        key={col.key}
                        className={`flex items-center gap-2 rounded-md px-2 py-1 text-xs ${col.locked ? "opacity-60" : "cursor-pointer hover:bg-slate-50"
                          }`}
                      >
                        <input
                          type="checkbox"
                          disabled={col.locked}
                          checked={visibleCols[col.key]}
                          onChange={() =>
                            setVisibleCols((prev) => ({ ...prev, [col.key]: !prev[col.key] }))
                          }
                          className="accent-[#075B3B]"
                        />
                        <span className="text-slate-700">{col.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Search & Advanced Filters */}
        <div className="mt-2.5 grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => onChangeSearchText(e.target.value)}
              placeholder="กรองในคิว: เลขบัญชี, ชื่อ, สาขา, รหัสกฎ (#1, #2)..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-800 outline-none focus:border-[#075B3B] focus:ring-2 focus:ring-[#075B3B]/15"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={minRulesFilter}
              onChange={(e) => onChangeMinRulesFilter(e.target.value)}
              aria-label="จำนวนเงื่อนไขขั้นต่ำ"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-[#075B3B]"
            >
              <option value="ALL">จำนวนกฎ: ทั้งหมด</option>
              <option value="2">ตรง ≥ 2 กฎ</option>
              <option value="3">ตรง ≥ 3 กฎ</option>
              <option value="5">ตรง ≥ 5 กฎ (เสี่ยงสูงมาก)</option>
              <option value="7">ตรง ≥ 7 กฎ</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => onChangeStatusFilter(e.target.value)}
              aria-label="กรองตามสถานะ"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-[#075B3B]"
            >
              <option value="ALL">สถานะ: ทั้งหมด</option>
              <option value="OPEN">รอตรวจสอบ</option>
              <option value="INVESTIGATING">กำลังตรวจสอบ</option>
              <option value="FROZEN">อายัดชั่วคราว</option>
              <option value="CONFIRMED_FRAUD">ยืนยันทุจริต</option>
              <option value="RESOLVED_SAFE">ปกติ</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={channelFilter}
              onChange={(e) => onChangeChannelFilter(e.target.value)}
              aria-label="กรองตามช่องทาง"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-[#075B3B]"
            >
              <option value="ALL">ช่องทาง: ทั้งหมด</option>
              {CHANNEL_OPTIONS.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 lg:col-span-2">
            <select
              value={sortBy}
              onChange={(e) =>
                onChangeSortBy(
                  e.target.value as
                  | "priority"
                  | "timestamp"
                  | "matchedRuleCount"
                  | "riskScore"
                  | "amount"
                )
              }
              aria-label="เรียงลำดับตาม"
              className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 outline-none focus:border-[#075B3B]"
            >
              <option value="priority">เรียง: ความเสี่ยง &amp; เวลารอ</option>
              <option value="timestamp">เรียง: เวลาล่าสุด</option>
              <option value="matchedRuleCount">เรียง: เงื่อนไขมากสุด</option>
              <option value="riskScore">เรียง: คะแนนเสี่ยง</option>
              <option value="amount">เรียง: ยอดเงินสูงสุด</option>
            </select>
            <button
              onClick={onToggleSortOrder}
              title="สลับมากไปน้อย / น้อยไปมาก"
              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
            </button>
            {activeFilterCount > 0 && (
              <button
                onClick={onResetFilters}
                title="ล้างตัวกรองทั้งหมด"
                className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Full-Height Natural Flow Table Container */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1040px] border-collapse text-left text-[13px]">
          <thead className="bg-slate-50 shadow-[0_1px_0_0_#e2e8f0]">
            <tr className="text-xs font-bold tracking-wide text-slate-600">
              <th className="w-10 px-3 py-3 text-center">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleSelectAll}
                  aria-label="เลือกทุกรายการในหน้านี้"
                  className="accent-[#075B3B]"
                />
              </th>
              {visibleCols.time && <th className="whitespace-nowrap px-4 py-3">เวลา / รหัสเคส</th>}
              {visibleCols.account && <th className="whitespace-nowrap px-4 py-3">บัญชี &amp; สาขา</th>}
              {visibleCols.rules && (
                <th className="px-4 py-3">ความเสี่ยง &amp; เงื่อนไขตรวจจับ (Hover ดูรายละเอียด)</th>
              )}
              {visibleCols.amount && (
                <th className="whitespace-nowrap px-4 py-3 text-right">ธุรกรรม &amp; ช่องทาง</th>
              )}
              {visibleCols.risk && <th className="whitespace-nowrap px-4 py-3">ระดับความเสี่ยง</th>}
              {visibleCols.status && <th className="whitespace-nowrap px-4 py-3">สถานะ</th>}
              {visibleCols.actions && (
                <th className="whitespace-nowrap px-4 py-3 text-right">ดำเนินการ</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <tr key={idx}>
                  <td colSpan={visibleColCount} className="px-4 py-3.5">
                    <div className="h-6 animate-pulse rounded bg-slate-100" />
                  </td>
                </tr>
              ))
            ) : displayedAlerts.length === 0 ? (
              <tr>
                <td colSpan={visibleColCount} className="px-4 py-14 text-center">
                  <Filter className="mx-auto h-9 w-9 text-slate-300" />
                  <div className="mt-2 text-sm font-semibold text-slate-700">
                    {myCasesOnly
                      ? `ยังไม่มีเคสที่มอบหมายให้ ${currentOperator.name} ในหน้านี้`
                      : "ไม่พบรายการตามตัวกรองที่เลือก"}
                  </div>
                  <button
                    onClick={() => {
                      if (myCasesOnly) setMyCasesOnly(false);
                      else onResetFilters();
                    }}
                    className="mt-2 rounded-lg bg-[#075B3B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D8056]"
                  >
                    แสดงรายการทั้งหมด
                  </button>
                </td>
              </tr>
            ) : (
              displayedAlerts.map((alert) => {
                const risk = RISK_META[alert.riskLevel];
                const statusInfo = STATUS_META[alert.status];
                const isNew = Boolean(newIds[alert.id]);
                const isSelected = selectedIds.includes(alert.id);
                const sla = getSlaInfo(
                  alert.timestamp,
                  alert.status,
                  topThreeOverdueIds.has(alert.id)
                );

                return (
                  <tr
                    key={alert.id}
                    onClick={() => onSelectAlert(alert, myCasesOnly ? displayedAlerts : undefined)}
                    className={`cursor-pointer transition hover:bg-emerald-50/40 ${isSelected
                      ? "bg-emerald-50/60"
                      : isNew
                        ? "animate-row-flash bg-amber-50/50"
                        : alert.status === "RESOLVED_SAFE"
                          ? "bg-slate-50/50 opacity-75"
                          : "bg-white"
                      }`}
                  >
                    <td
                      onClick={(e) => e.stopPropagation()}
                      className="w-10 px-3 py-2.5 text-center align-top"
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRow(alert.id)}
                        aria-label={`เลือกเคส ${alert.id}`}
                        className="mt-1 accent-[#075B3B]"
                      />
                    </td>

                    {/* Time & ID */}
                    {visibleCols.time && (
                      <td className={`whitespace-nowrap align-top ${cellPad}`}>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {formatTimeOnly(alert.timestamp)}
                          </span>
                          {isNew && (
                            <span className="rounded bg-amber-400 px-1.5 py-0.2 text-[10px] font-bold text-slate-950">
                              ใหม่
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {alert.id}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <span className="text-[10px] text-slate-400">
                            {formatTimeAgo(alert.timestamp)}
                          </span>
                          {sla && (
                            <span
                              className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[10px] font-bold ${sla.cls}`}
                            >
                              <Timer className="h-2.5 w-2.5" />
                              {sla.label}
                            </span>
                          )}
                        </div>
                      </td>
                    )}

                    {/* BAAC Account */}
                    {visibleCols.account && (
                      <td className={`whitespace-nowrap align-top ${cellPad}`}>
                        <div className="font-mono text-sm font-bold text-slate-900">
                          {alert.accountNo}
                        </div>
                        <div className="font-semibold text-slate-700">{alert.accountName}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-0.5">
                            <Building2 className="h-3 w-3 text-[#075B3B]" />
                            {alert.branch}
                          </span>
                          {alert.accountAgeDays > 0 && alert.accountAgeDays < 30 && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.2 text-[10px] font-bold text-amber-900">
                              บัญชีใหม่ {alert.accountAgeDays} วัน
                            </span>
                          )}
                        </div>
                      </td>
                    )}

                    {/* Matched Rules + Baseline vs Today (calm eye-friendly colors) */}
                    {visibleCols.rules && (
                      <td className={`min-w-[300px] max-w-[460px] align-top ${cellPad}`}>
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${alert.matchedRuleCount >= 5
                              ? "bg-red-600 text-white"
                              : alert.matchedRuleCount >= 3
                                ? "bg-amber-100 text-amber-900"
                                : "bg-slate-100 text-slate-700"
                              }`}
                          >
                            ตรง {alert.matchedRuleCount} จาก {alert.totalRuleCount} กฎ
                          </span>
                          {alert.triggeredRules.map((rule) => (
                            <span
                              key={rule.code}
                              className="group/rule relative inline-flex cursor-help items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700 transition hover:border-[#075B3B] hover:bg-emerald-50 hover:text-[#075B3B]"
                            >
                              {rule.code}
                              <span className="pointer-events-none invisible absolute bottom-full left-0 z-30 mb-1.5 w-64 rounded-xl border border-slate-200 bg-slate-900 p-2.5 font-sans text-left text-[11px] font-normal text-white opacity-0 shadow-xl transition-opacity group-hover/rule:visible group-hover/rule:opacity-100">
                                <span className="block font-bold text-amber-300">
                                  {rule.code} · {rule.shortName} (+{rule.weight} คะแนน)
                                </span>
                                <span className="mt-0.5 block text-slate-200">{rule.detail}</span>
                              </span>
                            </span>
                          ))}
                        </div>
                        {density !== "compact" && (
                          <div
                            className="mt-1.5 truncate rounded-md bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800"
                            title={`ปกติ: ${alert.normalBehavior} | วันนี้: ${alert.todayBehavior}`}
                          >
                            <span className="font-bold text-amber-700">วันนี้:</span>{" "}
                            {alert.todayBehavior}
                          </div>
                        )}
                      </td>
                    )}

                    {/* Amount & Channel */}
                    {visibleCols.amount && (
                      <td className={`text-right align-top ${cellPad}`}>
                        <div className="flex items-center justify-end gap-1">
                          <span
                            className={`rounded px-1.5 py-0.2 text-[10px] font-bold ${alert.direction === "DEPOSIT"
                              ? "bg-sky-100 text-sky-800"
                              : "bg-slate-200 text-slate-700"
                              }`}
                          >
                            {alert.direction === "DEPOSIT" ? "เข้า +" : "ออก -"}
                          </span>
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {formatTHB(alert.amount)}
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-600">
                          {alert.txCountInWindow} ครั้ง/ช่วงเวลา
                        </div>
                        <div className="mt-1 flex flex-wrap justify-end gap-1">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {alert.channel}
                          </span>
                          {alert.remainingBalance !== null && alert.remainingBalance <= 100 && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                              เหลือ {alert.remainingBalance} บ.
                            </span>
                          )}
                        </div>
                      </td>
                    )}

                    {/* Risk */}
                    {visibleCols.risk && (
                      <td className={`whitespace-nowrap align-top ${cellPad}`}>
                        <span
                          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${risk.badgeClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${risk.dotClass}`} />
                          {risk.label} ({alert.riskScore})
                        </span>
                      </td>
                    )}

                    {/* Status & Assigned Operator */}
                    {visibleCols.status && (
                      <td className={`whitespace-nowrap align-top ${cellPad}`}>
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusInfo.badgeClass}`}
                        >
                          {statusInfo.shortLabel}
                        </span>
                        {alert.assignedTo && (
                          <div className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-teal-700">
                            <UserCheck className="h-3 w-3 shrink-0" />
                            <span>{alert.assignedTo}</span>
                          </div>
                        )}
                      </td>
                    )}

                    {/* Clean Simplified Row Actions (Reduced Clutter) */}
                    {visibleCols.actions && (
                      <td className={`whitespace-nowrap text-right align-top ${cellPad}`}>
                        <div className="inline-flex items-center gap-1.5">
                          {!alert.assignedTo && alert.status === "OPEN" && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onClaimAlert(alert.id);
                              }}
                              title={`รับเคสนี้ในชื่อ ${currentOperator.name}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-bold text-teal-800 transition hover:bg-teal-700 hover:text-white"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              รับเคส
                            </button>
                          )}

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectAlert(alert, myCasesOnly ? displayedAlerts : undefined);
                            }}
                            title="เปิดแผงรายละเอียดเคส ประวัติการตรวจสอบ และบันทึกผล"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#075B3B] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0D8056]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            ตรวจสอบ
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination & Page Size Footer */}
      {(total > 12 || pageSize !== 12) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono">
              {pageSize === "ALL" ? (
                <>
                  แสดงทั้งหมด <strong>{displayedAlerts.length}</strong> จาก{" "}
                  <strong>{total.toLocaleString("th-TH")}</strong> รายการ
                </>
              ) : (
                <>
                  หน้า <strong>{page + 1}</strong> จาก{" "}
                  <strong>{Math.max(1, Math.ceil(total / pageSize))}</strong> (ทั้งหมด{" "}
                  {total.toLocaleString("th-TH")} รายการ)
                </>
              )}
            </span>

            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
              <span className="px-1.5 text-slate-400">แสดง:</span>
              {([12, 30, "ALL"] as const).map((sz) => (
                <button
                  key={String(sz)}
                  type="button"
                  onClick={() => onChangePageSize(sz)}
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

          {pageSize !== "ALL" && total > pageSize && (
            <div className="flex items-center gap-1.5">
              <button
                disabled={page === 0}
                onClick={() => onChangePage(Math.max(0, page - 1))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                ก่อนหน้า
              </button>
              <button
                disabled={(page + 1) * pageSize >= total}
                onClick={() => onChangePage(page + 1)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                ถัดไป
              </button>
            </div>
          )}
        </div>
      )}
      <FreezeConfirmModal
        open={bulkFreezeModalOpen}
        title={`ยืนยันการอายัดแบบกลุ่ม (${selectedIds.length} รายการ)`}
        description={`คุณกำลังจะสั่งอายัดบัญชีชั่วคราวพร้อมกัน ${selectedIds.length} เคสที่เลือกไว้`}
        operatorName={currentOperator.name}
        confirmLabel={`ยืนยันอายัด ${selectedIds.length} รายการ`}
        busy={bulkBusy}
        onCancel={() => setBulkFreezeModalOpen(false)}
        onConfirm={async (reason) => {
          await runBulk("FROZEN", reason);
          setBulkFreezeModalOpen(false);
        }}
      />
    </section>
    </div>
  );
}
