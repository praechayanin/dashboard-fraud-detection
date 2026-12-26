"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string | number> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T | null;
  onChange: (value: T) => void;
  size?: "xs" | "sm";
  className?: string;
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  size = "sm",
  className = "",
}: SegmentedControlProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [pill, setPill] = useState<{ left: number; width: number; visible: boolean }>({
    left: 0,
    width: 0,
    visible: false,
  });

  const activeIdx = options.findIndex((o) => o.value === value);

  const measure = useCallback(() => {
    const activeBtn = activeIdx >= 0 ? btnRefs.current[activeIdx] : null;
    if (!activeBtn) {
      setPill((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    setPill({
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
      visible: true,
    });
  }, [activeIdx]);

  useLayoutEffect(() => {
    measure();
  }, [measure, options]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  const padClass = size === "xs" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-[11px]";

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center rounded-xl border border-emerald-900/10 bg-emerald-50/60 p-0.5 shadow-inner ${className}`}
    >
      {/* Silky Sliding 3D BAAC Emerald Indicator */}
      <span
        aria-hidden="true"
        style={{
          transform: `translateX(${pill.left}px)`,
          width: `${pill.width}px`,
          opacity: pill.visible ? 1 : 0,
          transition:
            "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), width 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
        }}
        className="pointer-events-none absolute top-0.5 bottom-0.5 left-0 rounded-[10px] bg-gradient-to-br from-[#075B3B] via-[#0D8056] to-[#159E6B] shadow-[0_4px_14px_rgba(13,128,86,0.32),inset_0_1px_0_rgba(255,255,255,0.28)]"
      />

      {options.map((opt, idx) => {
        const isActive = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`relative z-10 cursor-pointer whitespace-nowrap rounded-[10px] font-bold transition-colors duration-200 ${padClass} ${
              isActive ? "text-white" : "text-slate-600 hover:text-[#075B3B]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
