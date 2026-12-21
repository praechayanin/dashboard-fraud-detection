"use client";

import { Keyboard, X } from "lucide-react";

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: "1 – 4", desc: "สลับแท็บหลัก (Alert Queue / Link Analysis / Executive KPI / Rules)" },
  { keys: "/", desc: "โฟกัสช่องค้นหา Global Search ทันที" },
  { keys: "F", desc: "เปิด/ปิด Focus Mode (ซ่อนกราฟและส่วนเกินเพื่อโฟกัสตาราง)" },
  { keys: "P", desc: "พัก/เปิดการอัปเดตฟีดแบบ Real-time" },
  { keys: "D", desc: "สลับโหมดสว่าง / โหมดมืด (Light / Dark Mode)" },
  { keys: "?", desc: "เปิดหน้าต่างคีย์ลัดนี้" },
  { keys: "Esc", desc: "ปิดหน้าต่าง Drawer หรือ Modal ที่เปิดอยู่" },
];

export function KeyboardShortcutsModal({ open, onClose }: KeyboardShortcutsModalProps) {
  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 bg-[#075B3B] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Keyboard className="h-4 w-4 text-amber-300" />
            <span>คีย์ลัดสำหรับเจ้าหน้าที่ (Keyboard Shortcuts)</span>
          </div>
          <button
            onClick={onClose}
            aria-label="ปิด"
            className="rounded-lg p-1 text-emerald-100 hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="divide-y divide-slate-100 p-4">
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="flex items-center justify-between gap-4 py-2.5 text-xs">
              <span className="text-slate-700">{s.desc}</span>
              <kbd className="shrink-0 rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800">
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
