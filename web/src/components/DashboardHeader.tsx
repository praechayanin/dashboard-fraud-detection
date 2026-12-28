"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Activity,
  BarChart2,
  Bell,
  Camera,
  Clock,
  Eye,
  FileSpreadsheet,
  FlaskConical,
  Keyboard,
  ListChecks,
  Maximize2,
  Minimize2,
  Moon,
  Network,
  Pause,
  Play,
  Radio,
  Search,
  Settings2,
  ShieldAlert,
  Sliders,
  Sun,
  UserCheck,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import type {
  SmartNotification,
  TableDensity,
  UiPreferences,
} from "@/types/ui";
import { formatTimeAgo, RISK_META } from "@/lib/format";
import { DATA_SOURCE } from "@/services/fraudApi";

const NAV_TABS = [
  { id: "EXECUTIVE" as const, label: "Executive Overview", icon: BarChart2, shortcut: "1" },
  { id: "QUEUE" as const, label: "Alert Queue", icon: ListChecks, shortcut: "2" },
  { id: "TRANSACTIONS" as const, label: "Transaction Monitoring", icon: Activity, shortcut: "3" },
  { id: "NETWORK" as const, label: "Network Analysis", icon: Network, shortcut: "4" },
  { id: "RULES" as const, label: "Detection Rules & Model", icon: Sliders, shortcut: "5" },
  { id: "REPORTS" as const, label: "Reports & Audit", icon: FileSpreadsheet, shortcut: "6" },
] as const;

export type ActiveTab = "EXECUTIVE" | "QUEUE" | "TRANSACTIONS" | "NETWORK" | "RULES" | "REPORTS";

const TAB_TITLES: Record<ActiveTab, string> = {
  EXECUTIVE: "Executive Overview",
  QUEUE: "Alert Queue",
  TRANSACTIONS: "Transaction Monitoring",
  NETWORK: "Network Analysis",
  RULES: "Detection Rules & Model",
  REPORTS: "Reports & Audit",
};

interface DashboardHeaderProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  openCount?: number;
  dataPeriodLabel?: string;
  globalSearch: string;
  onChangeGlobalSearch: (val: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  soundEnabled: boolean;
  onToggleSound: () => void;
  nowText: string;
  lastUpdatedText: string;
  streamConnected: boolean;
  autoInsertFeed: boolean;
  pendingCount: number;
  onToggleHoldFeed: () => void;
  simulatorEnabled: boolean;
  busyAction: boolean;
  onToggleSimulator: () => void;
  onSimulateCritical: () => void;
  prefs: UiPreferences;
  onUpdatePrefs: (patch: Partial<UiPreferences>) => void;
  onToggleTheme: (e?: React.MouseEvent<HTMLElement>) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  wallboardMode: boolean;
  onToggleWallboard: () => void;
  notifications: SmartNotification[];
  onMarkAllRead: () => void;
  onDismissNotification: (id: string) => void;
  onClearAllNotifications: () => void;
  onClickNotification: (n: SmartNotification) => void;
  onOpenShortcuts: () => void;
  onCaptureScreenshot: () => void;
  capturingScreen?: boolean;
}

export function DashboardHeader({
  activeTab,
  onChangeTab,
  openCount,
  dataPeriodLabel = "7 วันล่าสุด (Mock)",
  globalSearch,
  onChangeGlobalSearch,
  searchInputRef,
  soundEnabled,
  onToggleSound,
  nowText,
  lastUpdatedText,
  streamConnected,
  autoInsertFeed,
  pendingCount,
  onToggleHoldFeed,
  simulatorEnabled,
  busyAction,
  onToggleSimulator,
  onSimulateCritical,
  prefs,
  onUpdatePrefs,
  onToggleTheme,
  isFullscreen,
  onToggleFullscreen,
  wallboardMode,
  onToggleWallboard,
  notifications,
  onMarkAllRead,
  onDismissNotification,
  onClearAllNotifications,
  onClickNotification,
  onOpenShortcuts,
  onCaptureScreenshot,
  capturingScreen = false,
}: DashboardHeaderProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [navPill, setNavPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });
  const [hoverPill, setHoverPill] = useState<{ left: number; width: number; visible: boolean }>({
    left: 0,
    width: 0,
    visible: false,
  });
  const notifRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const navTrackRef = useRef<HTMLDivElement>(null);
  const tabBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const updateNavPill = useCallback(() => {
    const activeBtn = tabBtnRefs.current[activeTab];
    if (!activeBtn) return;
    setNavPill({
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
      ready: true,
    });
  }, [activeTab]);

  useLayoutEffect(() => {
    updateNavPill();
  }, [updateNavPill]);

  useEffect(() => {
    window.addEventListener("resize", updateNavPill);
    const track = navTrackRef.current;
    let ro: ResizeObserver | null = null;
    if (track && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(updateNavPill);
      ro.observe(track);
    }
    return () => {
      window.removeEventListener("resize", updateNavPill);
      ro?.disconnect();
    };
  }, [updateNavPill]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-emerald-900/40 bg-[#075B3B] text-white shadow-sm">
      {/* Row 1: Compact Operations Bar */}
      <div className="relative z-20 mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2.5 px-4 py-2 sm:px-6">
        {/* Brand & Mock Badge */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0D8056] ring-1 ring-amber-300/50">
            <ShieldAlert className="h-4.5 w-4.5 text-amber-300" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-bold tracking-tight">
                BAAC Fraud &amp; Anomaly Operations Center
              </h1>
            </div>
            {!prefs.focusMode && (
              <p className="hidden text-[11px] text-emerald-100/85 xl:block">
                หน้าปัจจุบัน: <strong className="text-amber-200">{TAB_TITLES[activeTab]}</strong> · ช่วงข้อมูล: {dataPeriodLabel} ·{" "}
                {DATA_SOURCE === "mock" ? "อัปเดตจำลองล่าสุด" : "อัปเดตล่าสุด"} {lastUpdatedText || "—"}
              </p>
            )}
          </div>
        </div>

        {/* Center: Global Search */}
        <div className="relative order-3 w-full sm:order-2 sm:w-64 lg:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-emerald-200/80" />
          <input
            ref={searchInputRef}
            type="text"
            value={globalSearch}
            onChange={(e) => onChangeGlobalSearch(e.target.value)}
            placeholder="ค้นหาบัญชี, ชื่อ, สาขา, กฎ (#1-#12)... (กด /)"
            className="w-full rounded-lg border border-white/15 bg-black/20 py-1.5 pr-7 pl-8 text-xs text-white placeholder:text-emerald-200/70 outline-none focus:border-amber-300/70 focus:bg-black/30"
          />
          {globalSearch && (
            <button
              onClick={() => onChangeGlobalSearch("")}
              aria-label="ล้างคำค้นหา"
              className="absolute top-1/2 right-2 -translate-y-1/2 text-emerald-200 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Right: Status, Operator, Notification Center & Controls */}
        <div className="order-2 flex flex-wrap items-center gap-1.5 sm:order-3">
          {/* Dynamic Data Source Status Pill (always visible on every screen size) */}
          {DATA_SOURCE === "mock" ? (
            <div
              title="กำลังทำงานในโหมดต้นแบบด้วยชุดข้อมูลจำลอง"
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-950/60 px-2.5 py-1 text-[11px] font-semibold text-amber-200 ring-1 ring-amber-300/40"
            >
              <Radio className="h-3 w-3 shrink-0 text-amber-300" />
              <span>ข้อมูลจำลอง</span>
            </div>
          ) : (
            <div
              title={streamConnected ? "เชื่อมต่อ Backend API แล้ว" : "ยังไม่สามารถเชื่อมต่อ Backend API"}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${
                streamConnected
                  ? "bg-emerald-950/60 text-emerald-200 ring-emerald-400/40"
                  : "bg-red-950/60 text-red-200 ring-red-400/40"
              }`}
            >
              <Radio className={`h-3 w-3 shrink-0 ${streamConnected ? "text-emerald-400" : "text-red-400"}`} />
              <span>{streamConnected ? "เชื่อมต่อ API" : "API ออฟไลน์"}</span>
            </div>
          )}

          {/* Clock */}
          {nowText && (
            <div className="hidden items-center gap-1 rounded-lg bg-black/20 px-2.5 py-1 font-mono text-[11px] font-semibold text-amber-200 ring-1 ring-white/10 lg:inline-flex">
              <Clock className="h-3 w-3 text-amber-300" />
              <span>{nowText}</span>
            </div>
          )}

          {/* Show quick resume pill only when feed is paused */}
          {!autoInsertFeed && (
            <button
              onClick={onToggleHoldFeed}
              title="คลิกเพื่อกลับมาอัปเดตฟีดตามปกติ"
              className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2 py-1.5 text-xs font-semibold text-slate-950 ring-1 ring-amber-300 transition hover:bg-amber-300"
            >
              <Play className="h-3.5 w-3.5" />
              <span>พักฟีด ({pendingCount})</span>
            </button>
          )}

          {/* 1-Click Theme Toggle with Circular View Transition Ripple */}
          <button
            type="button"
            onClick={(e) => onToggleTheme(e)}
            aria-label="สลับโหมดสว่าง / โหมดมืด"
            title={prefs.theme === "light" ? "สลับเป็นโหมดมืด (D)" : "สลับเป็นโหมดสว่าง (D)"}
            className="inline-flex items-center justify-center rounded-lg bg-white/10 p-1.5 text-amber-200 ring-1 ring-white/15 transition hover:bg-white/20"
          >
            {prefs.theme === "light" ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4 text-amber-300" />
            )}
          </button>

          {/* Notification Center */}
          <div ref={notifRef} className="relative">
            <button
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="ศูนย์การแจ้งเตือน"
              title="ศูนย์การแจ้งเตือน (Smart Notifications)"
              className="relative inline-flex items-center justify-center rounded-lg bg-white/10 p-1.5 text-white ring-1 ring-white/15 transition hover:bg-white/20"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="animate-modal-pop absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:w-[420px]">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <span className="text-xs font-bold text-slate-900">
                    การแจ้งเตือนสำคัญ ({notifications.length})
                  </span>
                  <div className="flex items-center gap-2.5">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllRead}
                        className="text-[11px] font-semibold text-[#075B3B] hover:underline"
                      >
                        อ่านแล้วทั้งหมด
                      </button>
                    )}
                    {notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={onClearAllNotifications}
                        className="text-[11px] font-semibold text-red-600 hover:underline"
                      >
                        ล้างทั้งหมด
                      </button>
                    )}
                  </div>
                </div>
                <div className="max-h-[min(520px,72vh)] divide-y divide-slate-100 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      ไม่มีการแจ้งเตือนในรายการ
                    </div>
                  ) : (
                    notifications.map((n) => {
                      const risk = RISK_META[n.riskLevel];
                      return (
                        <div
                          key={n.id}
                          onClick={() => {
                            onClickNotification(n);
                            setNotifOpen(false);
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onClickNotification(n);
                              setNotifOpen(false);
                            }
                          }}
                          className={`group relative w-full cursor-pointer px-3.5 py-2.5 text-left transition hover:bg-emerald-50/50 ${
                            n.read ? "opacity-70" : "bg-amber-50/30"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`rounded-full border px-1.5 py-0.2 text-[10px] font-bold ${risk.badgeClass}`}
                            >
                              {risk.label}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] text-slate-400">
                                {formatTimeAgo(n.timestamp)}
                              </span>
                              <button
                                type="button"
                                aria-label="ลบข้อความแจ้งเตือนนี้"
                                title="ลบข้อความนี้"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDismissNotification(n.id);
                                }}
                                className="rounded-md p-1 text-slate-400 transition hover:bg-red-100 hover:text-red-600"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          <div className="mt-1 text-xs font-bold text-slate-900">{n.title}</div>
                          <div className="truncate text-[11px] text-slate-600">{n.detail}</div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Display & Operations Preferences Popover */}
          <div ref={settingsRef} className="relative">
            <button
              onClick={() => setSettingsOpen((v) => !v)}
              aria-label="ตั้งค่าการแสดงผลและระบบ"
              title="ตั้งค่าหน้าจอ (Theme, Density, Focus, Auto-Refresh, Simulator)"
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 p-1.5 text-white ring-1 ring-white/15 transition hover:bg-white/20"
            >
              <Settings2 className="h-4 w-4" />
            </button>

            {settingsOpen && (
              <div className="absolute right-0 z-50 mt-2 w-72 space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-900 shadow-xl">
                <div className="font-bold text-slate-900">ตั้งค่าการเฝ้าระวังระยะยาว</div>

                {/* Theme + Focus + Fullscreen */}
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    onClick={(e) => onToggleTheme(e)}
                    className="flex flex-col items-center gap-1 rounded-lg border border-slate-200 p-2 text-[11px] font-semibold hover:bg-slate-50"
                  >
                    {prefs.theme === "light" ? (
                      <Moon className="h-4 w-4 text-slate-700" />
                    ) : (
                      <Sun className="h-4 w-4 text-amber-500" />
                    )}
                    <span>{prefs.theme === "light" ? "Dark Mode" : "Light Mode"}</span>
                  </button>

                  <button
                    onClick={() => onUpdatePrefs({ focusMode: !prefs.focusMode })}
                    className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-[11px] font-semibold ${
                      prefs.focusMode
                        ? "border-[#075B3B] bg-emerald-50 text-[#075B3B]"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <Eye className="h-4 w-4" />
                    <span>Focus Mode</span>
                  </button>

                  <button
                    onClick={onToggleFullscreen}
                    className="flex flex-col items-center gap-1 rounded-lg border border-slate-200 p-2 text-[11px] font-semibold hover:bg-slate-50"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="h-4 w-4" />
                    ) : (
                      <Maximize2 className="h-4 w-4" />
                    )}
                    <span>{isFullscreen ? "ออกเต็มจอ" : "เต็มจอ"}</span>
                  </button>
                </div>

                {/* Table Density */}
                <div>
                  <div className="mb-1 text-[11px] font-semibold text-slate-500">
                    ความหนาแน่นตาราง (View Density)
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: "compact", label: "Compact" },
                        { id: "comfortable", label: "Comfort" },
                        { id: "spacious", label: "Spacious" },
                      ] as Array<{ id: TableDensity; label: string }>
                    ).map((d) => (
                      <button
                        key={d.id}
                        onClick={() => onUpdatePrefs({ density: d.id })}
                        className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
                          prefs.density === d.id
                            ? "border-[#075B3B] bg-emerald-50 text-[#075B3B]"
                            : "border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Auto Refresh Telemetry */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600">Auto Refresh</span>
                  <select
                    value={prefs.refreshIntervalSec}
                    onChange={(e) => onUpdatePrefs({ refreshIntervalSec: Number(e.target.value) })}
                    className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold"
                  >
                    <option value={0}>ปิด (Manual)</option>
                    <option value={8}>ทุก 8 วินาที</option>
                    <option value={15}>ทุก 15 วินาที</option>
                    <option value={30}>ทุก 30 วินาที</option>
                  </select>
                </div>

                {/* Sound, Feed Hold, Screenshot & Reduce Motion */}
                <div className="space-y-1.5 border-t border-slate-100 pt-2">
                  <button
                    onClick={onToggleHoldFeed}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[11px] font-semibold hover:bg-slate-50"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {autoInsertFeed ? (
                        <Pause className="h-3.5 w-3.5 text-slate-500" />
                      ) : (
                        <Play className="h-3.5 w-3.5 text-amber-600" />
                      )}
                      พักฟีดชั่วคราว
                    </span>
                    <span className={autoInsertFeed ? "text-slate-400" : "text-amber-700"}>
                      {autoInsertFeed ? "กำลังอัปเดต" : `พักไว้ (${pendingCount})`}
                    </span>
                  </button>

                  <button
                    disabled={capturingScreen}
                    onClick={() => {
                      setSettingsOpen(false);
                      onCaptureScreenshot();
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[11px] font-semibold hover:bg-slate-50 disabled:opacity-50"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Camera className="h-3.5 w-3.5 text-[#075B3B]" />
                      บันทึกภาพหน้าจอ (PNG)
                    </span>
                    <span className="text-slate-400">
                      {capturingScreen ? "กำลังจับภาพ..." : "จับภาพ"}
                    </span>
                  </button>

                  <button
                    onClick={onToggleSound}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[11px] font-semibold hover:bg-slate-50"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {soundEnabled ? (
                        <Volume2 className="h-3.5 w-3.5 text-[#075B3B]" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      เสียงเตือนเคสวิกฤต
                    </span>
                    <span className={soundEnabled ? "text-[#075B3B]" : "text-slate-400"}>
                      {soundEnabled ? "เปิด" : "ปิด"}
                    </span>
                  </button>

                  <button
                    onClick={() => onUpdatePrefs({ reduceMotion: !prefs.reduceMotion })}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[11px] font-semibold hover:bg-slate-50"
                  >
                    <span>ลดแอนิเมชัน (Reduce Motion)</span>
                    <span className={prefs.reduceMotion ? "text-[#075B3B]" : "text-slate-400"}>
                      {prefs.reduceMotion ? "เปิด" : "ปิด"}
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      setSettingsOpen(false);
                      onToggleWallboard();
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[11px] font-semibold hover:bg-slate-50 ${
                      wallboardMode ? "bg-emerald-50 text-[#075B3B]" : ""
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Maximize2 className="h-3.5 w-3.5 text-[#075B3B]" />
                      โหมดจอใหญ่ (แสดงเลขสำคัญ)
                    </span>
                    <span className={wallboardMode ? "text-[#075B3B]" : "text-slate-400"}>
                      {wallboardMode ? "เปิด" : "ปิด"}
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      setSettingsOpen(false);
                      onOpenShortcuts();
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[11px] font-semibold hover:bg-slate-50"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Keyboard className="h-3.5 w-3.5 text-slate-500" />
                      คีย์ลัด (Keyboard Shortcuts)
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.2 font-mono text-[10px]">?</span>
                  </button>
                </div>

                {/* Mock Simulator Controls */}
                <div className="space-y-1.5 border-t border-slate-100 pt-2">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                    Mock Simulator Controls
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      disabled={busyAction}
                      onClick={onToggleSimulator}
                      className="rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-semibold hover:bg-slate-50 disabled:opacity-50"
                    >
                      {simulatorEnabled ? "หยุดจำลอง" : "เปิดจำลอง"}
                    </button>
                    <button
                      disabled={busyAction}
                      onClick={onSimulateCritical}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-amber-400 px-2 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                    >
                      <Zap className="h-3 w-3" />
                      เคสวิกฤต
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Sticky Top Navigation (BAAC Smooth Sliding Pill Nav) */}
      <nav
        aria-label="เมนูหลัก"
        className="border-t border-white/10 bg-[#05472E]"
      >
        <div className="mx-auto flex max-w-[1640px] items-center justify-between gap-2 overflow-x-auto px-4 py-1.5 sm:px-6">
          <div
            ref={navTrackRef}
            onMouseLeave={() => setHoverPill((prev) => ({ ...prev, visible: false }))}
            className="relative inline-flex items-center gap-0.5 rounded-full bg-black/20 p-1 ring-1 ring-white/12"
          >
            {/* Subtle Gliding Hover Pill */}
            <div
              aria-hidden="true"
              style={{
                transform: `translate3d(${hoverPill.left}px, 0, 0)`,
                width: `${hoverPill.width}px`,
                opacity: hoverPill.visible ? 1 : 0,
                transition:
                  "transform 420ms cubic-bezier(0.32, 0.72, 0, 1), width 420ms cubic-bezier(0.32, 0.72, 0, 1), opacity 220ms ease",
              }}
              className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-full bg-white/8 will-change-transform"
            />
            {/* Silky Fluid Sliding Active Pill */}
            <div
              aria-hidden="true"
              style={{
                transform: `translate3d(${navPill.left}px, 0, 0)`,
                width: `${navPill.width}px`,
                opacity: navPill.ready ? 1 : 0,
                transition:
                  "transform 540ms cubic-bezier(0.32, 0.72, 0, 1), width 540ms cubic-bezier(0.32, 0.72, 0, 1), opacity 220ms ease",
              }}
              className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-full bg-white/18 shadow-[0_2px_14px_rgba(245,158,11,0.24),inset_0_1px_0_rgba(255,255,255,0.3)] ring-1 ring-amber-300/65 will-change-transform"
            />
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabBtnRefs.current[tab.id] = el;
                  }}
                  type="button"
                  onMouseEnter={(e) => {
                    const el = e.currentTarget;
                    setHoverPill({
                      left: el.offsetLeft,
                      width: el.offsetWidth,
                      visible: true,
                    });
                  }}
                  onClick={() => onChangeTab(tab.id)}
                  className={`relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors duration-300 active:scale-100 ${
                    isActive
                      ? "text-white"
                      : "text-emerald-100/75 hover:text-white"
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 transition-colors duration-200 ${
                      isActive ? "text-amber-300" : ""
                    }`}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {prefs.focusMode && (
            <button
              onClick={() => onUpdatePrefs({ focusMode: false })}
              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-400/20 px-2 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-400/30"
            >
              <Eye className="h-3 w-3" />
              ออกจาก Focus Mode
            </button>
          )}
        </div>
      </nav>
    </header>
  );
}
