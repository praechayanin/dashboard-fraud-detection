"use client";

import { useEffect } from "react";
import { AlertOctagon, RefreshCw, RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[BAAC Dashboard Error Boundary]", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F0F4F2] p-6 text-slate-900">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-lg">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600 ring-1 ring-red-200">
          <AlertOctagon className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-base font-bold text-slate-900">
          เกิดข้อผิดพลาดในการแสดงผลหน้าจอ
        </h2>
        <p className="mt-1.5 text-xs text-slate-600">
          {error?.message || "ระบบไม่สามารถเรนเดอร์ข้อมูลส่วนนี้ได้ชั่วคราว กรุณาลองใหม่อีกครั้ง"}
        </p>
        <div className="mt-5 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#075B3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#0D8056]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            ลองใหม่อีกครั้ง
          </button>
          <button
            type="button"
            onClick={() => {
              window.location.href = "/";
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            กลับหน้าหลัก
          </button>
        </div>
      </div>
    </div>
  );
}
