"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Lock, X } from "lucide-react";

const QUICK_REASONS = [
  "เข้าข่ายบัญชีม้าหลายเงื่อนไขชัดเจน",
  "โอนออกรัวผิดปกติ / Pass-through หมดบัญชี",
  "เชื่อมโยงเครือข่าย Watchlist / Fraud Hub",
  "เจ้าของบัญชียืนยันไม่ได้ทำรายการด้วยตนเอง",
];

interface FreezeConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  operatorName: string;
  initialReason?: string;
  confirmLabel?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
}

export function FreezeConfirmModal({
  open,
  title,
  description,
  operatorName,
  initialReason = "",
  confirmLabel = "ยืนยันการอายัดบัญชี",
  busy = false,
  onCancel,
  onConfirm,
}: FreezeConfirmModalProps) {
  const [reason, setReason] = useState(initialReason);

  useEffect(() => {
    if (open) {
      setReason(initialReason);
    }
  }, [open, initialReason]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const trimmed = reason.trim();
  const isValid = trimmed.length >= 5;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValid || busy) return;
    await onConfirm(trimmed);
  }

  return (
    <div
      onClick={() => {
        if (!busy) onCancel();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-rose-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-rose-900/20 bg-rose-800 px-5 py-4 text-white">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15">
              <Lock className="h-4 w-4 text-amber-300" />
            </div>
            <div>
              <div className="mb-0.5 inline-flex items-center rounded bg-amber-400 px-1.5 py-0.2 text-[10px] font-bold text-slate-950">
                DEMO SIMULATION · จำลองเท่านั้น
              </div>
              <h3 className="text-sm font-bold">{title}</h3>
              <p className="mt-0.5 text-xs text-rose-100">{description}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="ปิดหน้าต่างยืนยัน"
            className="rounded-lg p-1 text-rose-100 hover:bg-white/15 hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <strong>โหมดจำลอง (Demo Simulation):</strong> การยืนยันนี้จะเปลี่ยนสถานะเฉพาะในชุดข้อมูลจำลองและบันทึกใน
              Mock Audit Trail เท่านั้น (ผู้บันทึก: <strong>{operatorName}</strong>) ไม่มีการส่งคำสั่งอายัดไปยังระบบธนาคารจริง
            </div>
          </div>

          <div>
            <label
              htmlFor="freeze-reason-input"
              className="block text-xs font-bold text-slate-800"
            >
              เหตุผลในการอายัด <span className="text-red-600">*</span>
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {QUICK_REASONS.map((qr) => (
                <button
                  key={qr}
                  type="button"
                  onClick={() => setReason(qr)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-[#075B3B]"
                >
                  + {qr}
                </button>
              ))}
            </div>
            <textarea
              id="freeze-reason-input"
              rows={3}
              required
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="ระบุเหตุผล/หลักฐานประกอบการอายัดบัญชี (อย่างน้อย 5 ตัวอักษร)..."
              className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-600 focus:ring-2 focus:ring-rose-600/20"
            />
            {!isValid && (
              <p className="mt-1 text-[11px] font-semibold text-rose-600">
                กรุณาระบุเหตุผลอย่างน้อย 5 ตัวอักษรเพื่อยืนยันการอายัด
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={!isValid || busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-rose-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              <Lock className="h-3.5 w-3.5" />
              {busy ? "กำลังดำเนินการ..." : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
