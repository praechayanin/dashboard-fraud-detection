"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import { getLocalDateKey } from "@/lib/format";

const THAI_MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

const THAI_SHORT_MONTHS = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];

const THAI_WEEKDAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];

function parseDateKey(value: string): Date | null {
  if (!value || value === "ALL") return null;
  const parts = value.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function formatThaiDisplay(value: string): string {
  const dt = parseDateKey(value);
  if (!dt) return "";
  return `${dt.getDate()} ${THAI_SHORT_MONTHS[dt.getMonth()]} ${dt.getFullYear() + 543}`;
}

interface ThaiDatePickerProps {
  value: string;
  onChange: (nextDateKey: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  align?: "left" | "right";
  className?: string;
}

export function ThaiDatePicker({
  value,
  onChange,
  placeholder = "เลือกวันที่",
  ariaLabel = "เลือกวันที่",
  align = "left",
  className = "",
}: ThaiDatePickerProps) {
  const [open, setOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const selectedDate = useMemo(() => parseDateKey(value), [value]);
  const todayKey = useMemo(() => getLocalDateKey(new Date()), []);

  const [viewYear, setViewYear] = useState<number>(() =>
    selectedDate ? selectedDate.getFullYear() : new Date().getFullYear()
  );
  const [viewMonth, setViewMonth] = useState<number>(() =>
    selectedDate ? selectedDate.getMonth() : new Date().getMonth()
  );

  useEffect(() => {
    if (selectedDate) {
      setViewYear(selectedDate.getFullYear());
      setViewMonth(selectedDate.getMonth());
    }
  }, [selectedDate]);

  const updatePopoverPosition = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const POPOVER_W = 276;
    const POPOVER_H = 340;
    const rawLeft = align === "right" ? rect.right - POPOVER_W : rect.left;
    const clampedLeft = Math.max(8, Math.min(rawLeft, window.innerWidth - POPOVER_W - 8));
    let top = rect.bottom + 6;
    if (top + POPOVER_H > window.innerHeight - 8 && rect.top - POPOVER_H - 6 > 8) {
      top = rect.top - POPOVER_H - 6;
    }
    setPopoverPos({ top, left: clampedLeft });
  }, [align]);

  useEffect(() => {
    if (!open) return;
    updatePopoverPosition();
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEsc);
    window.addEventListener("resize", updatePopoverPosition);
    window.addEventListener("scroll", updatePopoverPosition, true);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEsc);
      window.removeEventListener("resize", updatePopoverPosition);
      window.removeEventListener("scroll", updatePopoverPosition, true);
    };
  }, [open, updatePopoverPosition]);

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{ dateKey: string; day: number; inCurrentMonth: boolean }> = [];

    for (let i = firstDayOfMonth - 1; i >= 0; i--) {
      const d = new Date(viewYear, viewMonth - 1, daysInPrevMonth - i);
      cells.push({ dateKey: getLocalDateKey(d), day: d.getDate(), inCurrentMonth: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(viewYear, viewMonth, day);
      cells.push({ dateKey: getLocalDateKey(d), day, inCurrentMonth: true });
    }
    const remaining = 42 - cells.length;
    for (let day = 1; day <= remaining; day++) {
      const d = new Date(viewYear, viewMonth + 1, day);
      cells.push({ dateKey: getLocalDateKey(d), day, inCurrentMonth: false });
    }
    return cells;
  }, [viewYear, viewMonth]);

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const yearOptions = useMemo(() => {
    const start = Math.min(currentYear - 5, viewYear - 2);
    const end = Math.max(currentYear + 2, viewYear + 2);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  }, [currentYear, viewYear]);

  const displayValue = formatThaiDisplay(value);

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <div className="flex items-center">
        <button
          type="button"
          aria-label={ariaLabel}
          onClick={() => setOpen((v) => !v)}
          className={`inline-flex min-w-[148px] items-center justify-between gap-2 rounded-lg border bg-white px-2.5 py-1.5 text-xs font-semibold transition outline-none ${
            open
              ? "border-[#075B3B] ring-2 ring-[#075B3B]/15"
              : "border-slate-300 hover:border-[#075B3B]/60"
          }`}
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-[#075B3B]" />
            <span className={displayValue ? "text-slate-800" : "text-slate-400"}>
              {displayValue || placeholder}
            </span>
          </span>
          {displayValue && (
            <span
              role="button"
              tabIndex={0}
              aria-label="ล้างวันที่"
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.stopPropagation();
                  onChange("");
                }
              }}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3 w-3" />
            </span>
          )}
        </button>
      </div>

      {open &&
        popoverPos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            style={{ top: popoverPos.top, left: popoverPos.left }}
            className="animate-modal-pop fixed z-[9999] w-[276px] overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl"
          >
          {/* Month / Year Header with Direct Selectors */}
          <div className="mb-2.5 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="เดือนก่อนหน้า"
              className="rounded-lg p-1.5 text-slate-600 transition hover:bg-emerald-50 hover:text-[#075B3B]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1">
              <select
                aria-label="เลือกเดือน"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="cursor-pointer rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 text-xs font-bold text-slate-800 outline-none hover:border-[#075B3B]/60 focus:border-[#075B3B]"
              >
                {THAI_MONTHS.map((m, idx) => (
                  <option key={m} value={idx}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                aria-label="เลือกปี พ.ศ."
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="cursor-pointer rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 font-mono text-xs font-bold text-slate-800 outline-none hover:border-[#075B3B]/60 focus:border-[#075B3B]"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y + 543}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={nextMonth}
              aria-label="เดือนถัดไป"
              className="rounded-lg p-1.5 text-slate-600 transition hover:bg-emerald-50 hover:text-[#075B3B]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-bold text-slate-400">
            {THAI_WEEKDAYS.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {calendarCells.map((cell) => {
              const isSelected = value === cell.dateKey;
              const isToday = cell.dateKey === todayKey;
              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => {
                    onChange(cell.dateKey);
                    setOpen(false);
                  }}
                  className={`flex h-8 w-full items-center justify-center rounded-lg text-xs font-semibold transition ${
                    isSelected
                      ? "bg-[#075B3B] font-bold text-white shadow-xs"
                      : isToday
                        ? "bg-emerald-50 font-bold text-[#075B3B] ring-1 ring-[#075B3B]/40 hover:bg-emerald-100"
                        : cell.inCurrentMonth
                          ? "text-slate-700 hover:bg-slate-100"
                          : "text-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          {/* Footer Quick Actions */}
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px]">
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className="rounded-md px-2 py-1 font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              ล้างค่า
            </button>
            <button
              type="button"
              onClick={() => {
                onChange(todayKey);
                setOpen(false);
              }}
              className="rounded-md bg-emerald-50 px-2.5 py-1 font-bold text-[#075B3B] transition hover:bg-emerald-100"
            >
              วันนี้
            </button>
          </div>
        </div>,
          document.body
        )}
    </div>
  );
}
