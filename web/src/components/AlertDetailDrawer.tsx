"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  History,
  IdCard,
  Lock,
  MapPin,
  MinusCircle,
  Phone,
  SearchCheck,
  ShieldAlert,
  Smartphone,
  UserCheck,
  X,
} from "lucide-react";
import type { AlertStatus, FraudAlert, MuleRuleMeta } from "@/types/fraud";
import { formatDateTime, formatTHB, RISK_META, STATUS_META } from "@/lib/format";
import { MOCK_OPERATORS } from "@/mocks/alerts";
import { FreezeConfirmModal } from "./FreezeConfirmModal";

interface AlertDetailDrawerProps {
  alert: FraudAlert | null;
  allRules: MuleRuleMeta[];
  currentOperator: string;
  canFreeze?: boolean;
  positionLabel?: string | null;
  hasPrev?: boolean;
  hasNext?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
  onClaim: (id: string, operator?: string) => Promise<void>;
  onUpdateStatus: (id: string, status: AlertStatus, analystNote: string) => Promise<void>;
}

export function AlertDetailDrawer({
  alert,
  allRules,
  currentOperator,
  canFreeze = true,
  positionLabel = null,
  hasPrev = false,
  hasNext = false,
  onPrev,
  onNext,
  onClose,
  onClaim,
  onUpdateStatus,
}: AlertDetailDrawerProps) {
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [freezeModalOpen, setFreezeModalOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<"OVERVIEW" | "RULES" | "HISTORY">("OVERVIEW");
  const [hoveredHistIdx, setHoveredHistIdx] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (alert) {
      setNote(alert.analystNote || "");
      setFreezeModalOpen(false);
      setDrawerTab("OVERVIEW");
      setHoveredHistIdx(null);
    }
  }, [alert]);

  // Accessible dialog: capture opener, move focus inside, trap Tab, and restore focus on close
  useEffect(() => {
    if (!alert) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    const panel = dialogRef.current;
    const focusables = panel?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    focusables?.[0]?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
        if (e.key === "ArrowLeft" && hasPrev && onPrev) {
          e.preventDefault();
          onPrev();
          return;
        }
        if (e.key === "ArrowRight" && hasNext && onNext) {
          e.preventDefault();
          onNext();
          return;
        }
      }
      if (e.key === "Tab" && panel) {
        const list = Array.from(
          panel.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (list.length === 0) return;
        const first = list[0];
        const last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      openerRef.current?.focus();
    };
  }, [alert, onClose, hasPrev, hasNext, onPrev, onNext]);

  if (!alert) return null;

  const risk = RISK_META[alert.riskLevel];
  const statusInfo = STATUS_META[alert.status];
  const isDeposit = alert.direction === "DEPOSIT";
  const triggeredByCode = new Map(alert.triggeredRules.map((r) => [r.code, r]));
  const unmatchedRules = allRules.filter((r) => !triggeredByCode.has(r.code));

  async function handleAction(nextStatus: AlertStatus, overrideNote?: string) {
    if (!alert) return;
    setSaving(true);
    try {
      const finalNote = overrideNote !== undefined ? overrideNote : note;
      await onUpdateStatus(alert.id, nextStatus, finalNote);
      if (overrideNote !== undefined) setNote(overrideNote);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      onClick={onClose}
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-[3px] sm:p-6"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="alert-drawer-title"
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-pop relative flex h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-emerald-900/40 bg-[#075B3B] px-6 py-4 text-white">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-200">
              <span className="font-mono font-semibold">{alert.id}</span>
              <span>•</span>
              <span className="font-mono">{alert.txId}</span>
              <span>•</span>
              <span>วันที่ข้อมูล {alert.businessDate}</span>
            </div>
            <h2 id="alert-drawer-title" className="mt-1 text-lg font-bold">
              ตรวจสอบเงื่อนไขความผิดปกติ ({alert.matchedRuleCount}/{alert.totalRuleCount} เงื่อนไข)
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-emerald-100">
              <Clock className="h-3.5 w-3.5" />
              <span>{formatDateTime(alert.timestamp)}</span>
              <span>•</span>
              <span>ช่องทาง: {alert.channel}</span>
              {alert.detectionModuleLabel && (
                <>
                  <span>•</span>
                  <span className="rounded bg-white/15 px-1.5 py-0.2 font-semibold text-amber-200">
                    {alert.detectionModuleLabel}
                  </span>
                </>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {(onPrev || onNext) && positionLabel && (
              <div className="inline-flex items-center gap-1 rounded-xl bg-black/20 px-1.5 py-1 ring-1 ring-white/15">
                <button
                  type="button"
                  disabled={!hasPrev}
                  onClick={onPrev}
                  title="เคสก่อนหน้า (←)"
                  aria-label="เคสก่อนหน้า"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-emerald-100 transition hover:bg-white/15 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">ก่อนหน้า</span>
                </button>
                <span className="px-1.5 font-mono text-[11px] font-bold text-amber-200">
                  {positionLabel}
                </span>
                <button
                  type="button"
                  disabled={!hasNext}
                  onClick={onNext}
                  title="เคสถัดไป (→)"
                  aria-label="เคสถัดไป"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-emerald-100 transition hover:bg-white/15 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <span className="hidden sm:inline">ถัดไป</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-emerald-100 transition hover:bg-white/15 hover:text-white"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Case Investigation Tabs: สรุปเคส -> เหตุผลที่แจ้งเตือน -> ประวัติ */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-6">
          <div className="flex items-center gap-1">
            {(
              [
                { id: "OVERVIEW" as const, label: "สรุปเคส" },
                {
                  id: "RULES" as const,
                  label: `เหตุผลที่แจ้งเตือน (${alert.triggeredRules.length}/${alert.totalRuleCount})`,
                },
                {
                  id: "HISTORY" as const,
                  label: `ประวัติ (${(alert.recentTransactions?.length ?? 0) + (alert.auditLog?.length ?? 0)})`,
                },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setDrawerTab(t.id)}
                className={`border-b-2 px-3.5 py-2.5 text-sm font-semibold transition ${
                  drawerTab === t.id
                    ? "border-[#075B3B] text-[#075B3B]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            <span
              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusInfo.badgeClass}`}
            >
              {statusInfo.label}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${risk.badgeClass}`}
            >
              <span className={`h-2 w-2 rounded-full ${risk.dotClass}`} />
              {risk.label} ({alert.riskScore}/100)
            </span>
          </div>
        </div>

        {/* Body (flat sections separated by thin dividers, no nested boxes) */}
        <div className="flex-1 divide-y divide-slate-200 overflow-y-auto px-6 py-5">
          {/* Status & Assignee Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs text-slate-500">ผู้รับผิดชอบ:</span>
              <select
                aria-label="มอบหมายผู้รับผิดชอบ"
                value={alert.assignedTo || ""}
                disabled={saving}
                onChange={(e) => {
                  if (e.target.value) onClaim(alert.id, e.target.value);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-[#075B3B]"
              >
                <option value="">ยังไม่มอบหมาย (เลือกเจ้าหน้าที่)</option>
                {MOCK_OPERATORS.map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>มูลค่าธุรกรรม</span>
              <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {formatTHB(alert.amount)}
              </span>
            </div>
          </div>

          {/* Tab 1: สรุปเคส (Baseline vs Today + Account Transfer + KYC) */}
          {drawerTab === "OVERVIEW" && (
          <>
          <div className="grid grid-cols-1 gap-4 py-4 sm:grid-cols-2">
            <div className="border-l-2 border-emerald-600 pl-3.5">
              <div className="text-xs font-semibold text-emerald-800">พฤติกรรมปกติเดิม</div>
              <div className="mt-1 text-sm text-slate-800">{alert.normalBehavior}</div>
            </div>
            <div className="border-l-2 border-red-600 pl-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-red-700">ความผิดปกติที่พบวันนี้</span>
                {alert.remainingBalance !== null && (
                  <span className="font-mono text-xs font-semibold text-red-700 tabular-nums">
                    คงเหลือ {formatTHB(alert.remainingBalance)}
                  </span>
                )}
              </div>
              <div className="mt-1 text-sm font-semibold text-red-900">{alert.todayBehavior}</div>
            </div>
          </div>

          {/* Transfer & Account Profile + KYC side-by-side separated by hairline */}
          <div className="grid grid-cols-1 gap-6 py-5 lg:grid-cols-2">
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">ข้อมูลบัญชีและธุรกรรม</h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    isDeposit
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-rose-50 text-rose-800"
                  }`}
                >
                  {isDeposit ? "เงินเข้า" : "เงินออก"}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                <div className="border-l-2 border-[#075B3B] pl-3">
                  <div className="text-xs text-slate-500">
                    {isDeposit ? "บัญชี ธ.ก.ส. (รับเงิน)" : "บัญชี ธ.ก.ส. (โอนออก)"}
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {alert.accountNo}
                  </div>
                  <div className="text-sm text-slate-800">{alert.accountName}</div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {alert.branch} ({alert.province}) · {alert.accountType}
                  </div>
                  {alert.accountAgeDays > 0 && (
                    <div
                      className={`mt-0.5 text-xs ${
                        alert.accountAgeDays < 30 ? "font-semibold text-red-700" : "text-slate-500"
                      }`}
                    >
                      อายุบัญชี {alert.accountAgeDays} วัน
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-center justify-center gap-1 text-slate-500">
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-full ${
                      isDeposit ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {isDeposit ? (
                      <ArrowLeft className="h-3.5 w-3.5" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5" />
                    )}
                  </div>
                  <span className="text-xs">{isDeposit ? "รับเงินเข้า" : "โอนเงินออก"}</span>
                </div>

                <div className="border-l-2 border-slate-300 pl-3">
                  <div className="text-xs text-slate-500">
                    {isDeposit ? "บัญชีต้นทาง (ผู้โอน)" : "บัญชีปลายทาง (ผู้รับเงิน)"}
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {alert.counterpartyAccount}
                  </div>
                  <div className="text-sm text-slate-800">{alert.counterpartyName}</div>
                  <div className="mt-0.5 text-xs text-slate-500">{alert.counterpartyBank}</div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
                <span>อุปกรณ์: {alert.deviceInfo}</span>
                <span>พิกัด: {alert.ipLocation}</span>
              </div>
            </div>

            {alert.kyc && (
              <div className="border-t border-slate-200 pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">ข้อมูลลูกค้า (KYC)</h3>
                  <span className="text-xs font-semibold text-slate-600">
                    KYC Risk: {alert.kyc.kycRiskRating}
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                  <div>
                    <dt className="text-slate-500">อาชีพที่แจ้งไว้</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-slate-800">{alert.kyc.occupation}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">เบอร์โทรติดต่อ</dt>
                    <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-800 tabular-nums">{alert.kyc.phone}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">เลขบัตรประชาชน</dt>
                    <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-800 tabular-nums">
                      {alert.kyc.nationalIdMasked}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">รายได้ต่อเดือนที่แจ้ง</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-slate-800">
                      {alert.kyc.monthlyDeclaredIncome}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">อายุบัญชี</dt>
                    <dd
                      className={`mt-0.5 text-sm font-semibold ${
                        alert.kyc.accountAgeDays < 30 ? "text-red-700" : "text-slate-800"
                      }`}
                    >
                      {alert.kyc.accountAgeDays} วัน
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">สาขาเจ้าของบัญชี</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-slate-800">
                      {alert.kyc.branch} ({alert.kyc.province})
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </div>
          </>
          )}

          {drawerTab === "HISTORY" && (
          <div className="space-y-6 py-4">
          {alert.history30d && alert.history30d.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <BarChart3 className="h-4 w-4 text-[#006837]" />
                  <span>ประวัติยอดธุรกรรมย้อนหลัง 30 วัน เทียบวันนี้</span>
                </div>
                <span className="text-[11px] font-semibold text-red-600">
                  แท่งสีแดง = ยอดพุ่งผิดปกติวันนี้
                </span>
              </div>

              {(() => {
                const hist = alert.history30d;
                const maxVal = Math.max(1, ...hist.map((d) => d.totalAmount));
                const normalDays = hist.filter((d) => !d.isAnomaly);
                const avgBaseline =
                  normalDays.length > 0
                    ? Math.round(
                        normalDays.reduce((s, d) => s + d.totalAmount, 0) / normalDays.length
                      )
                    : 0;
                const avgLineBottomPct = Math.min(95, Math.round((avgBaseline / maxVal) * 100));
                const hoveredPoint = hoveredHistIdx !== null ? hist[hoveredHistIdx] || null : null;

                const fmtShort = (n: number) =>
                  n >= 1_000_000
                    ? `฿${(n / 1_000_000).toFixed(1)}M`
                    : n >= 1_000
                      ? `฿${Math.round(n / 1_000)}K`
                      : `฿${n}`;

                return (
                  <div
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                    onMouseLeave={() => setHoveredHistIdx(null)}
                  >
                    <div className="mb-2 flex min-h-[20px] flex-wrap items-center justify-between gap-1 text-[11px]">
                      {hoveredPoint ? (
                        <span className="rounded bg-white px-2 py-0.5 font-mono font-bold text-slate-800 ring-1 ring-slate-200">
                          วันที่ {hoveredPoint.dayLabel} : {formatTHB(hoveredPoint.totalAmount)} (
                          {hoveredPoint.txCount} ครั้ง)
                          {hoveredPoint.isAnomaly ? " · ผิดปกติ" : ""}
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          ค่าเฉลี่ยปกติ 29 วัน:{" "}
                          <strong className="font-mono text-[#075B3B]">
                            {formatTHB(avgBaseline)}/วัน
                          </strong>
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-slate-400">
                        หน่วย: บาท/วัน
                      </span>
                    </div>

                    <div className="flex items-stretch gap-2">
                      {/* Y-Axis Ticks */}
                      <div className="flex h-28 w-12 shrink-0 flex-col justify-between text-right font-mono text-[10px] font-semibold text-slate-500">
                        <span className="leading-none">{fmtShort(maxVal)}</span>
                        <span className="leading-none">{fmtShort(Math.round(maxVal / 2))}</span>
                        <span className="leading-none">฿0</span>
                      </div>

                      {/* Bar Plot Area */}
                      <div className="relative flex h-28 flex-1 items-end gap-[2px] border-b border-l border-slate-300 bg-white/70 px-1 pt-2">
                        {/* Dashed Baseline Avg Line */}
                        {avgBaseline > 0 && (
                          <div
                            style={{ bottom: `${avgLineBottomPct}%` }}
                            title={`ค่าเฉลี่ยปกติ ${formatTHB(avgBaseline)}/วัน`}
                            className="pointer-events-none absolute right-0 left-0 border-t border-dashed border-[#075B3B]/60"
                          />
                        )}

                        {hist.map((d, idx) => {
                          const pct = Math.max(5, Math.round((d.totalAmount / maxVal) * 100));
                          const isHovered = hoveredHistIdx === idx;
                          return (
                            <div
                              key={d.date}
                              onMouseEnter={() => setHoveredHistIdx(idx)}
                              className="flex h-full flex-1 cursor-pointer items-end"
                            >
                              <div
                                style={{ height: `${pct}%` }}
                                className={`w-full rounded-t-xs transition-all ${
                                  d.isAnomaly
                                    ? isHovered
                                      ? "bg-red-700"
                                      : "bg-red-600"
                                    : isHovered
                                      ? "bg-[#075B3B]"
                                      : "bg-[#0D8056]/60"
                                }`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-1.5 flex justify-between pl-14 font-mono text-[10px] text-slate-500">
                      <span>30 วันก่อน ({hist[0]?.dayLabel})</span>
                      <span>15 วันก่อน ({hist[14]?.dayLabel})</span>
                      <span className="font-bold text-red-600">วันนี้ ({hist[29]?.dayLabel})</span>
                    </div>
                  </div>
                );
              })()}

              {alert.recentTransactions && alert.recentTransactions.length > 0 && (
                <div className="mt-3 overflow-x-auto">
                  <div className="mb-1 text-[11px] font-bold text-slate-600">
                    ตัวอย่างรายการล่าสุดของบัญชีนี้ (เปรียบเทียบปกติ vs ต้องสงสัย)
                  </div>
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-1.5 pr-2">วัน-เวลา</th>
                        <th className="py-1.5 pr-2">คู่ธุรกรรม / ช่องทาง</th>
                        <th className="py-1.5 text-right">ยอดเงิน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {alert.recentTransactions.map((tx) => (
                        <tr
                          key={tx.txId}
                          className={tx.isSuspicious ? "bg-red-50/60 font-semibold" : ""}
                        >
                          <td className="whitespace-nowrap py-1.5 pr-2 font-mono text-slate-600">
                            {formatDateTime(tx.timestamp)}
                          </td>
                          <td className="py-1.5 pr-2 text-slate-800">
                            <span className="mr-1">{tx.counterparty}</span>
                            <span className="rounded bg-slate-100 px-1 py-0.2 text-[10px] text-slate-500">
                              {tx.channel}
                            </span>
                          </td>
                          <td
                            className={`whitespace-nowrap py-1.5 text-right font-mono font-bold ${
                              tx.isSuspicious ? "text-red-700" : "text-slate-700"
                            }`}
                          >
                            {tx.direction === "DEPOSIT" ? "+" : "-"}
                            {formatTHB(tx.amount)}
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
          )}

          {/* Dynamic Custom Metadata (supports future models & external fields) */}
          {drawerTab === "OVERVIEW" && alert.metadata && Object.keys(alert.metadata).length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="mb-2 text-[11px] font-bold text-slate-600">
                ข้อมูลเพิ่มเติมจากระบบตรวจจับ (Model Metadata)
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {Object.entries(alert.metadata).map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-500">{k}</div>
                    <div className="truncate text-xs font-bold text-slate-800" title={String(v)}>
                      {String(v)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 12-Condition Checklist Matrix */}
          {drawerTab === "RULES" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-red-600" />
                เงื่อนไขที่เข้าข่าย ({alert.triggeredRules.length} เงื่อนไข)
              </h3>
              <span className="text-xs text-slate-500">
                ตรวจสอบครบทั้ง {alert.totalRuleCount} เงื่อนไข
              </span>
            </div>

            <div className="space-y-2">
              {alert.triggeredRules.map((rule) => (
                <div
                  key={rule.code}
                  className="rounded-xl border border-red-200 bg-red-50/50 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-red-600 px-2 py-0.5 font-mono text-xs font-bold text-white">
                        {rule.code}
                      </span>
                      <div>
                        <div className="text-xs font-bold text-slate-900">{rule.name}</div>
                        <div className="text-[11px] text-slate-500">หมวด: {rule.category}</div>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                      +{rule.weight} คะแนน
                    </span>
                  </div>
                  <div className="mt-2 rounded-lg bg-white/80 px-3 py-1.5 text-xs font-medium text-red-900">
                    หลักฐานที่พบ: {rule.detail}
                  </div>
                </div>
              ))}
            </div>

            {unmatchedRules.length > 0 && (
              <div className="pt-2">
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <MinusCircle className="h-3.5 w-3.5 text-emerald-600" />
                  เงื่อนไขที่ไม่เข้าข่าย ({unmatchedRules.length} เงื่อนไข)
                </h4>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {unmatchedRules.map((rule) => (
                    <div
                      key={rule.code}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-500"
                    >
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                        {rule.code}
                      </span>
                      <span className="truncate">{rule.shortName}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          )}

          {drawerTab === "HISTORY" && (
          <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <label htmlFor="analyst-note" className="block text-xs font-bold text-slate-700">
              บันทึกผลการตรวจสอบ (Analyst Note · โดย {currentOperator})
            </label>
            <textarea
              id="analyst-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น โทรสอบถามเจ้าของบัญชีแล้ว / พบเป็นร้านค้าเกษตรกรปกติ / ยืนยันทุจริตส่งต่ออายัด..."
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#006837] focus:ring-2 focus:ring-[#006837]/15"
            />
          </div>

          {/* Audit Trail Timeline */}
          {alert.auditLog && alert.auditLog.length > 0 && (
            <div className="rounded-xl border border-slate-200 p-4">
              <h4 className="mb-3 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <History className="h-4 w-4 text-[#075B3B]" />
                ประวัติการดำเนินการ (Audit Trail · {alert.auditLog.length} รายการ)
              </h4>
              <ol className="space-y-2.5 border-l-2 border-emerald-200 pl-3.5">
                {alert.auditLog.map((entry, idx) => (
                  <li key={`${entry.timestamp}-${idx}`} className="relative text-xs">
                    <span className="absolute -left-[19px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#075B3B]" />
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-bold text-slate-900">{entry.action}</span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {formatDateTime(entry.timestamp)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] font-semibold text-teal-700">
                      ผู้ดำเนินการ: {entry.operator}
                    </div>
                    {entry.note && entry.note !== "-" && (
                      <div className="mt-0.5 text-[11px] text-slate-600">{entry.note}</div>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
          </div>
          )}
        </div>

        {/* Sticky Decision Footer (pinned at bottom of modal) */}
        <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button
              disabled={saving}
              onClick={() => handleAction("CONFIRMED_FRAUD")}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              ยืนยันทุจริต
            </button>
            <button
              disabled={saving || !canFreeze}
              onClick={() => setFreezeModalOpen(true)}
              title="อายัดชั่วคราว (ต้องยืนยันพร้อมเหตุผล)"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-rose-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
            >
              <Lock className="h-3.5 w-3.5" />
              อายัดชั่วคราว
            </button>
            <button
              disabled={saving}
              onClick={() => handleAction("RESOLVED_SAFE")}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              ปกติ
            </button>
            <button
              disabled={saving}
              onClick={() => handleAction("INVESTIGATING")}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 transition hover:bg-blue-100 disabled:opacity-50"
            >
              <SearchCheck className="h-3.5 w-3.5" />
              กำลังตรวจสอบ
            </button>
          </div>
        </div>
      </div>

      <FreezeConfirmModal
        open={freezeModalOpen}
        title={`ยืนยันการอายัดบัญชีชั่วคราว (${alert.accountNo})`}
        description={`เคส ${alert.id} · ${alert.accountName} · ยอดธุรกรรม ${formatTHB(alert.amount)}`}
        operatorName={currentOperator}
        initialReason={note}
        busy={saving}
        onCancel={() => setFreezeModalOpen(false)}
        onConfirm={async (reason) => {
          await handleAction("FROZEN", reason);
          setFreezeModalOpen(false);
        }}
      />
    </div>
  );
}
