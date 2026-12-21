"use client";

import { AlertOctagon, Banknote, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import type { SummaryResponse } from "@/types/fraud";
import { formatTHB } from "@/lib/format";

interface KpiAndRuleFilterStripProps {
  summary: SummaryResponse | null;
  statusFilter: string;
  onChangeStatusFilter: (status: string) => void;
  showRuleMatrixBar: boolean;
  moduleFilter: string;
  onChangeModuleFilter: (mod: string) => void;
  ruleCodeFilter: string;
  onChangeRuleCodeFilter: (code: string) => void;
}

export function KpiAndRuleFilterStrip({
  summary,
  statusFilter,
  onChangeStatusFilter,
  showRuleMatrixBar,
  moduleFilter,
  onChangeModuleFilter,
  ruleCodeFilter,
  onChangeRuleCodeFilter,
}: KpiAndRuleFilterStripProps) {
  return (
    <>
      {/* Compact KPI Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <button
          onClick={() => onChangeStatusFilter("OPEN")}
          className={`rounded-xl border p-3.5 text-left shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
            statusFilter === "OPEN"
              ? "border-rose-400 bg-rose-50/70 ring-2 ring-rose-200"
              : "border-slate-200 bg-white hover:border-rose-300"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>รอตรวจสอบ (คิวงาน)</span>
            <AlertOctagon className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-rose-700">
              {summary ? summary.openCount : "—"}
            </span>
            {summary && (
              <span className="rounded-full bg-red-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-red-700">
                วิกฤต {summary.riskBreakdown.CRITICAL}
              </span>
            )}
          </div>
        </button>

        <button
          onClick={() => onChangeStatusFilter("CONFIRMED_FRAUD")}
          className={`rounded-xl border p-3.5 text-left shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
            statusFilter === "CONFIRMED_FRAUD"
              ? "border-red-400 bg-red-50/70 ring-2 ring-red-200"
              : "border-slate-200 bg-white hover:border-red-300"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>ยืนยันทุจริต</span>
            <ShieldAlert className="h-4 w-4 text-red-600" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-red-700">
            {summary ? summary.confirmedFraudCount : "—"}
          </div>
        </button>

        <button
          onClick={() => onChangeStatusFilter("FROZEN")}
          className={`rounded-xl border p-3.5 text-left shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
            statusFilter === "FROZEN"
              ? "border-purple-400 bg-purple-50/70 ring-2 ring-purple-200"
              : "border-slate-200 bg-white hover:border-purple-300"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>อายัดบัญชีชั่วคราว</span>
            <Lock className="h-4 w-4 text-purple-700" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-purple-800">
            {summary ? summary.frozenCount : "—"}
          </div>
        </button>

        <button
          onClick={() => onChangeStatusFilter("RESOLVED_SAFE")}
          className={`rounded-xl border p-3.5 text-left shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
            statusFilter === "RESOLVED_SAFE"
              ? "border-emerald-400 bg-emerald-50/70 ring-2 ring-emerald-200"
              : "border-slate-200 bg-white hover:border-emerald-300"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>ปกติ (ไม่เข้าเงื่อนไข)</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[#075B3B]">
            {summary ? summary.resolvedSafeCount : "—"}
          </div>
        </button>

        <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs lg:col-span-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>มูลค่าความเสี่ยงรวม</span>
            <Banknote className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-slate-900">
            {summary ? formatTHB(summary.totalAtRiskAmount) : "—"}
          </div>
        </div>
      </section>

      {/* Dynamic Detection Rules Filter Strip */}
      {showRuleMatrixBar && summary && (
        <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-800">
              ตัวกรองตามเงื่อนไขตรวจจับ ({summary.byRule.length} กฎ) — รองรับการเพิ่มกฎใหม่จาก API อัตโนมัติ
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {summary.byModule && summary.byModule.length > 0 && (
                <>
                  <button
                    onClick={() => onChangeModuleFilter("ALL")}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                      moduleFilter === "ALL"
                        ? "bg-slate-800 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    ทุกโมเดล
                  </button>
                  {summary.byModule.map((m) => (
                    <button
                      key={m.code}
                      onClick={() =>
                        onChangeModuleFilter(moduleFilter === m.code ? "ALL" : m.code)
                      }
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                        moduleFilter === m.code
                          ? "bg-[#006837] text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {m.label} ({m.count})
                    </button>
                  ))}
                </>
              )}
              {ruleCodeFilter !== "ALL" && (
                <button
                  onClick={() => onChangeRuleCodeFilter("ALL")}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  ล้างเงื่อนไข ({ruleCodeFilter})
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {summary.byRule.map((rule) => {
              const active = ruleCodeFilter === rule.code;
              return (
                <button
                  key={rule.code}
                  onClick={() => onChangeRuleCodeFilter(active ? "ALL" : rule.code)}
                  title={rule.name}
                  className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition ${
                    active
                      ? "border-[#006837] bg-[#006837] text-white shadow-xs"
                      : "border-slate-200 bg-slate-50/80 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/40"
                  }`}
                >
                  <div className="min-w-0 truncate">
                    <span
                      className={`mr-1 font-mono font-bold ${
                        active ? "text-amber-300" : "text-[#006837]"
                      }`}
                    >
                      {rule.code}
                    </span>
                    <span className="font-medium">{rule.shortName}</span>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      active ? "bg-white/20 text-white" : "bg-slate-200 text-slate-800"
                    }`}
                  >
                    {rule.count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
