"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertOctagon,
  Calendar,
  CheckCircle2,
  Download,
  FlaskConical,
  Info,
  RefreshCw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type {
  AlertStatus,
  FraudAlert,
  MuleRuleMeta,
  RiskLevel,
  SummaryResponse,
  TelemetryResponse,
} from "@/types/fraud";
import {
  OPERATOR_PROFILES,
  type OperatorProfile,
  type SmartNotification,
  type UiPreferences,
} from "@/types/ui";
import {
  API_BASE_URL,
  claimAlert,
  fetchAlertById,
  fetchAlerts,
  fetchMeta,
  fetchSummary,
  fetchTelemetry,
  toggleSimulator,
  triggerSimulatedAlert,
  updateAlertStatus,
} from "@/lib/api";
import { playCriticalChime } from "@/lib/sound";
import { captureDashboardScreenshot } from "@/lib/screenshot";
import { downloadCsv } from "@/lib/export";
import { formatTHB, formatTimeOnly, getLocalDateKey, STATUS_META } from "@/lib/format";
import { AlertDetailDrawer } from "./AlertDetailDrawer";
import { AlertQueueTable } from "./AlertQueueTable";
import { type ActiveTab, DashboardHeader } from "./DashboardHeader";
import { ExecutiveKpiView } from "./ExecutiveKpiView";
import { FraudReportsView } from "./FraudReportsView";
import { KeyboardShortcutsModal } from "./KeyboardShortcutsModal";
import { KpiAndRuleFilterStrip } from "./KpiAndRuleFilterStrip";
import { NetworkAnalysisView } from "./NetworkAnalysisView";
import { RuleManagementView } from "./RuleManagementView";
import { TrafficFunnelPanel } from "./TrafficFunnelPanel";
import { TransactionMonitoringView } from "./TransactionMonitoringView";

const PAGE_SIZE = 12;

export function FraudDashboard({ initialTab = "QUEUE" }: { initialTab?: ActiveTab }) {
  const todayKey = useMemo(() => getLocalDateKey(new Date()), []);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [alerts, setAlerts] = useState<FraudAlert[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryResponse | null>(null);
  const [allRules, setAllRules] = useState<MuleRuleMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>(initialTab);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<12 | 30 | "ALL">(12);

  // Filters
  const [businessDate, setBusinessDate] = useState<string>(todayKey);
  const [moduleFilter, setModuleFilter] = useState<string>("ALL");
  const [riskFilter, setRiskFilter] = useState<"ALL" | RiskLevel>("ALL");
  const [ruleCodeFilter, setRuleCodeFilter] = useState<string>("ALL");
  const [minRulesFilter, setMinRulesFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [channelFilter, setChannelFilter] = useState<string>("ALL");
  const [searchText, setSearchText] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState<"timestamp" | "matchedRuleCount" | "riskScore" | "amount">(
    "timestamp"
  );
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [showRuleMatrixBar, setShowRuleMatrixBar] = useState(false);
  const [showTrafficPanel, setShowTrafficPanel] = useState(true);

  // Long-shift UI preferences & operator state
  const [currentOperator, setCurrentOperator] = useState<OperatorProfile>(OPERATOR_PROFILES[0]);
  const [prefs, setPrefs] = useState<UiPreferences>({
    theme: "light",
    density: "comfortable",
    focusMode: false,
    reduceMotion: false,
    refreshIntervalSec: 8,
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [notifications, setNotifications] = useState<SmartNotification[]>([]);

  // Live-feed & action controls
  const [streamConnected, setStreamConnected] = useState(false);
  const [simulatorEnabled, setSimulatorEnabled] = useState(true);
  const [autoInsertFeed, setAutoInsertFeed] = useState(true);
  const [pendingQueue, setPendingQueue] = useState<FraudAlert[]>([]);
  const [newIds, setNewIds] = useState<Record<string, boolean>>({});
  const [selectedAlert, setSelectedAlert] = useState<FraudAlert | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [capturingScreen, setCapturingScreen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [nowText, setNowText] = useState<string>("");
  const [lastUpdatedText, setLastUpdatedText] = useState<string>("");
  const [, setTimeTick] = useState(0);
  const [syncVersion, setSyncVersion] = useState(0);
  const [showMockBanner, setShowMockBanner] = useState(true);

  const tabHydratedRef = useRef(false);
  const prefsHydratedRef = useRef(false);
  const pourRef = useRef<{
    ready: Promise<void>;
    finished: Promise<void>;
    skipTransition: () => void;
  } | null>(null);

  // Load saved UI preferences & last active tab (URL ?tab=... or sessionStorage)
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("baac-fraud-ui-prefs");
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UiPreferences>;
        setPrefs((prev) => ({ ...prev, ...parsed }));
      }
      const validTabs: ActiveTab[] = [
        "EXECUTIVE",
        "QUEUE",
        "TRANSACTIONS",
        "NETWORK",
        "RULES",
        "REPORTS",
      ];
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get("tab")?.toUpperCase() as ActiveTab | undefined;
      const savedTab = window.sessionStorage.getItem("baac-fraud-active-tab") as ActiveTab | null;
      if (urlTab && validTabs.includes(urlTab)) {
        setActiveTab(urlTab);
      } else if (savedTab && validTabs.includes(savedTab)) {
        setActiveTab(savedTab);
      }
    } catch {
      // ignore storage errors
    } finally {
      tabHydratedRef.current = true;
      prefsHydratedRef.current = true;
    }
  }, []);

  // Persist activeTab to sessionStorage & URL query (?tab=...) so F5 stays on the same page
  useEffect(() => {
    if (!tabHydratedRef.current) return;
    try {
      window.sessionStorage.setItem("baac-fraud-active-tab", activeTab);
      const url = new URL(window.location.href);
      if (url.searchParams.get("tab") !== activeTab) {
        url.searchParams.set("tab", activeTab);
        window.history.replaceState({}, "", url.toString());
      }
    } catch {
      // ignore history/storage errors
    }
  }, [activeTab]);

  // Apply Dark Mode & Reduce Motion classes on <html> and persist to localStorage
  useEffect(() => {
    if (!prefsHydratedRef.current) return;
    const root = document.documentElement;
    root.classList.toggle("dark", prefs.theme === "dark");
    root.classList.toggle("reduce-motion", prefs.reduceMotion);
    try {
      window.localStorage.setItem("baac-fraud-ui-prefs", JSON.stringify(prefs));
    } catch {
      // ignore storage errors
    }
  }, [prefs]);

  // Sync fullscreen state
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  function updatePrefs(patch: Partial<UiPreferences>) {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }

  // Click pass-through while liquid theme transition is pouring
  useEffect(() => {
    let clicks = 0;
    const root = document.documentElement;
    const onCaptureClick = (e: MouseEvent) => {
      if (!e.isTrusted) return;
      const mine = ++clicks;
      const activePour = pourRef.current;
      if (e.target !== root || !activePour) return;
      const { clientX: x, clientY: y } = e;
      const hand = () => {
        if (mine !== clicks) return;
        const el = document.elementFromPoint(x, y);
        if (el === root && pourRef.current) {
          const p = pourRef.current;
          p.skipTransition();
          p.finished.then(() => requestAnimationFrame(hand)).catch(() => {});
          return;
        }
        const target = el?.closest<HTMLElement>("button,a,select,input,summary");
        target?.focus();
        target?.click();
      };
      activePour.finished.then(hand).catch(() => {});
      activePour.skipTransition();
    };
    window.addEventListener("click", onCaptureClick, true);
    return () => window.removeEventListener("click", onCaptureClick, true);
  }, []);

  function handleToggleTheme(e?: React.MouseEvent<HTMLElement>) {
    const nextTheme = prefs.theme === "light" ? "dark" : "light";
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => {
        ready: Promise<void>;
        finished: Promise<void>;
        skipTransition: () => void;
      };
    };

    const apply = () => {
      document.documentElement.classList.toggle("dark", nextTheme === "dark");
      setPrefs((prev) => ({ ...prev, theme: nextTheme }));
    };

    pourRef.current?.skipTransition();

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (!doc.startViewTransition || prefs.reduceMotion || prefersReduced) {
      apply();
      return;
    }

    let x = window.innerWidth - 60;
    let y = 24;
    if (e?.currentTarget) {
      const rect = e.currentTarget.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }

    const R =
      Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) * 1.25;

    const blob = (cx: number, cy: number, r: number, wobble: number) =>
      `polygon(${Array.from({ length: 48 }, (_, i) => {
        const a = (i / 48) * Math.PI * 2;
        const k = r * (1 + wobble * (0.09 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 7)));
        return `${cx + Math.cos(a) * k}px ${cy + Math.sin(a) * k}px`;
      }).join(",")})`;

    const transition = doc.startViewTransition(apply);
    pourRef.current = transition;
    transition.finished.finally(() => {
      if (pourRef.current === transition) pourRef.current = null;
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [blob(x, y, 0, 1), blob(x, y, R * 0.45, 1.6), blob(x, y, R, 0.6)],
          },
          {
            duration: 1100,
            easing: "cubic-bezier(0.35, 0, 0.2, 1)",
            pseudoElement: "::view-transition-new(root)",
          }
        );
      })
      .catch(() => {});
  }

  function handleToggleFullscreen() {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  // Live clock
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const dateStr = new Intl.DateTimeFormat("th-TH", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(now);
      const timeStr = new Intl.DateTimeFormat("th-TH", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(now);
      setNowText(`${dateStr} · ${timeStr} น.`);
    };
    updateClock();
    const secTimer = setInterval(updateClock, 1000);
    const agoTimer = setInterval(() => setTimeTick((t) => t + 1), 15000);
    return () => {
      clearInterval(secTimer);
      clearInterval(agoTimer);
    };
  }, []);

  const stateRef = useRef({
    businessDate,
    moduleFilter,
    riskFilter,
    ruleCodeFilter,
    minRulesFilter,
    statusFilter,
    channelFilter,
    debouncedSearch,
    autoInsertFeed,
    soundEnabled,
    page,
    pageSize,
  });
  stateRef.current = {
    businessDate,
    moduleFilter,
    riskFilter,
    ruleCodeFilter,
    minRulesFilter,
    statusFilter,
    channelFilter,
    debouncedSearch,
    autoInsertFeed,
    soundEnabled,
    page,
    pageSize,
  };

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2600);
  }

  useEffect(() => {
    fetchMeta()
      .then((m) => setAllRules(m.rules))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchText), 220);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    setPage(0);
  }, [
    businessDate,
    moduleFilter,
    riskFilter,
    ruleCodeFilter,
    minRulesFilter,
    statusFilter,
    channelFilter,
    debouncedSearch,
    pageSize,
  ]);

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const effectiveLimit = pageSize === "ALL" ? 500 : pageSize;
      const effectiveOffset = pageSize === "ALL" ? 0 : page * pageSize;
      const [alertsRes, summaryRes, telemetryRes] = await Promise.all([
        fetchAlerts({
          businessDate,
          detectionModule: moduleFilter,
          riskLevel: riskFilter,
          ruleCode: ruleCodeFilter,
          minRules: minRulesFilter === "ALL" ? undefined : minRulesFilter,
          status: statusFilter,
          channel: channelFilter,
          search: debouncedSearch,
          sortBy,
          sortOrder,
          limit: effectiveLimit,
          offset: effectiveOffset,
        }),
        fetchSummary(businessDate),
        fetchTelemetry(businessDate),
      ]);
      setAlerts(alertsRes.items);
      setTotal(alertsRes.total);
      setSummary(summaryRes);
      setTelemetry(telemetryRes);
      setSimulatorEnabled(summaryRes.simulator.enabled);
      setPendingQueue([]);
      setLastUpdatedText(formatTimeOnly(new Date().toISOString()));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถเชื่อมต่อ Node.js API ได้ กรุณาตรวจสอบว่า API ทำงานอยู่ที่พอร์ต 4000"
      );
    } finally {
      setLoading(false);
    }
  }, [
    businessDate,
    moduleFilter,
    riskFilter,
    ruleCodeFilter,
    minRulesFilter,
    statusFilter,
    channelFilter,
    debouncedSearch,
    sortBy,
    sortOrder,
    page,
    pageSize,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        if (e.key === "Escape") (e.target as HTMLElement).blur();
        return;
      }
      if (e.key === "1") setActiveTab("EXECUTIVE");
      else if (e.key === "2") setActiveTab("QUEUE");
      else if (e.key === "3") setActiveTab("TRANSACTIONS");
      else if (e.key === "4") setActiveTab("NETWORK");
      else if (e.key === "5") setActiveTab("RULES");
      else if (e.key === "6") setActiveTab("REPORTS");
      else if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "?") {
        setShortcutsOpen((v) => !v);
      } else if (e.key === "Escape") {
        setShortcutsOpen(false);
      } else if (e.key.toLowerCase() === "f") {
        setPrefs((p) => ({ ...p, focusMode: !p.focusMode }));
      } else if (e.key.toLowerCase() === "d") {
        setPrefs((p) => ({ ...p, theme: p.theme === "light" ? "dark" : "light" }));
      } else if (e.key.toLowerCase() === "p") {
        setAutoInsertFeed((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Configurable Auto-Refresh Telemetry
  useEffect(() => {
    if (prefs.refreshIntervalSec <= 0) return;
    const timer = setInterval(() => {
      fetchTelemetry(stateRef.current.businessDate)
        .then((t) => {
          setTelemetry(t);
          setLastUpdatedText(formatTimeOnly(new Date().toISOString()));
        })
        .catch(() => {});
    }, prefs.refreshIntervalSec * 1000);
    return () => clearInterval(timer);
  }, [prefs.refreshIntervalSec]);

  // Real-time SSE connection
  useEffect(() => {
    const es = new EventSource(`${API_BASE_URL}/api/alerts/stream`);

    es.addEventListener("connected", (evt) => {
      setStreamConnected(true);
      try {
        const parsed = JSON.parse((evt as MessageEvent).data);
        if (parsed?.simulator) setSimulatorEnabled(Boolean(parsed.simulator.enabled));
      } catch {
        // ignore
      }
    });

    es.addEventListener("simulator:status", (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent).data);
        setSimulatorEnabled(Boolean(parsed.enabled));
      } catch {
        // ignore
      }
    });

    es.addEventListener("alert:new", (evt) => {
      try {
        const incoming: FraudAlert = JSON.parse((evt as MessageEvent).data);
        const s = stateRef.current;

        // Smart Notification for CRITICAL / HIGH alerts
        if (incoming.riskLevel === "CRITICAL" || incoming.riskLevel === "HIGH") {
          setNotifications((prev) =>
            [
              {
                id: `${incoming.id}-${Date.now()}`,
                alertId: incoming.id,
                title: `${incoming.accountNo} · ${formatTHB(incoming.amount)}`,
                detail: `${incoming.accountName} (${incoming.branch}) — ${incoming.todayBehavior}`,
                riskLevel: incoming.riskLevel,
                timestamp: incoming.timestamp,
                read: false,
              },
              ...prev,
            ].slice(0, 20)
          );
        }

        const matchesDate = s.businessDate === "ALL" || incoming.businessDate === s.businessDate;
        const matchesModule =
          s.moduleFilter === "ALL" || incoming.detectionModule === s.moduleFilter;
        const matchesRisk = s.riskFilter === "ALL" || incoming.riskLevel === s.riskFilter;
        const matchesRule =
          s.ruleCodeFilter === "ALL" || incoming.matchedRuleCodes.includes(s.ruleCodeFilter);
        const matchesMinRules =
          s.minRulesFilter === "ALL" || incoming.matchedRuleCount >= Number(s.minRulesFilter);
        const matchesStatus = s.statusFilter === "ALL" || incoming.status === s.statusFilter;
        const matchesChannel = s.channelFilter === "ALL" || incoming.channel === s.channelFilter;
        const q = s.debouncedSearch.trim().toLowerCase();
        const matchesSearch =
          !q ||
          incoming.id.toLowerCase().includes(q) ||
          incoming.txId.toLowerCase().includes(q) ||
          incoming.accountNo.toLowerCase().includes(q) ||
          incoming.accountName.toLowerCase().includes(q) ||
          incoming.branch.toLowerCase().includes(q) ||
          incoming.province.toLowerCase().includes(q) ||
          incoming.counterpartyName.toLowerCase().includes(q) ||
          incoming.counterpartyAccount.toLowerCase().includes(q) ||
          incoming.matchedRuleCodes.some((c) => c.toLowerCase().includes(q));

        if (
          matchesDate &&
          matchesModule &&
          matchesRisk &&
          matchesRule &&
          matchesMinRules &&
          matchesStatus &&
          matchesChannel &&
          matchesSearch
        ) {
          if (s.soundEnabled && incoming.riskLevel === "CRITICAL") {
            playCriticalChime();
          }
          if (s.autoInsertFeed && s.page === 0) {
            const cap = s.pageSize === "ALL" ? 500 : s.pageSize;
            setAlerts((prev) =>
              [incoming, ...prev.filter((a) => a.id !== incoming.id)].slice(0, cap)
            );
            setNewIds((prev) => ({ ...prev, [incoming.id]: true }));
            setTimeout(() => {
              setNewIds((prev) => {
                const copy = { ...prev };
                delete copy[incoming.id];
                return copy;
              });
            }, 4000);
          } else {
            setPendingQueue((prev) => [incoming, ...prev.filter((a) => a.id !== incoming.id)]);
          }
        }

        // Always sync exact total & summary from server (Single Source of Truth, prevents 500 vs 511 drift)
        setLastUpdatedText(formatTimeOnly(new Date().toISOString()));
        setSyncVersion((v) => v + 1);
        Promise.all([
          fetchSummary(s.businessDate),
          fetchAlerts({
            businessDate: s.businessDate,
            detectionModule: s.moduleFilter,
            riskLevel: s.riskFilter,
            ruleCode: s.ruleCodeFilter,
            minRules: s.minRulesFilter === "ALL" ? undefined : s.minRulesFilter,
            status: s.statusFilter,
            channel: s.channelFilter,
            search: s.debouncedSearch,
            limit: 1,
            offset: 0,
          }),
        ])
          .then(([sum, countRes]) => {
            setSummary(sum);
            setTotal(countRes.total);
          })
          .catch(() => {});
      } catch {
        // ignore
      }
    });

    es.addEventListener("alert:updated", (evt) => {
      try {
        const updated: FraudAlert = JSON.parse((evt as MessageEvent).data);
        setAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
        setSelectedAlert((prev) => (prev && prev.id === updated.id ? updated : prev));
        setSyncVersion((v) => v + 1);
        fetchSummary(stateRef.current.businessDate)
          .then((sum) => setSummary(sum))
          .catch(() => {});
      } catch {
        // ignore
      }
    });

    es.onerror = () => setStreamConnected(false);
    return () => es.close();
  }, []);

  function flushPendingQueue() {
    if (pendingQueue.length === 0) return;
    setPendingQueue([]);
    if (page > 0) {
      setPage(0);
    } else {
      loadData();
    }
  }

  function handleExecutiveDrillDown(filters: {
    status?: string;
    riskLevel?: "ALL" | RiskLevel;
    search?: string;
    businessDate?: string;
  }) {
    setModuleFilter("ALL");
    setRuleCodeFilter("ALL");
    setMinRulesFilter("ALL");
    setChannelFilter("ALL");
    setStatusFilter(filters.status ?? "ALL");
    setRiskFilter(filters.riskLevel ?? "ALL");
    setSearchText(filters.search ?? "");
    if (filters.businessDate !== undefined) {
      setBusinessDate(filters.businessDate);
    }
    setPage(0);
    setActiveTab("QUEUE");
  }

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (moduleFilter !== "ALL") count++;
    if (riskFilter !== "ALL") count++;
    if (ruleCodeFilter !== "ALL") count++;
    if (minRulesFilter !== "ALL") count++;
    if (statusFilter !== "ALL") count++;
    if (channelFilter !== "ALL") count++;
    if (searchText.trim() !== "") count++;
    return count;
  }, [
    moduleFilter,
    riskFilter,
    ruleCodeFilter,
    minRulesFilter,
    statusFilter,
    channelFilter,
    searchText,
  ]);

  function resetFilters() {
    setModuleFilter("ALL");
    setRiskFilter("ALL");
    setRuleCodeFilter("ALL");
    setMinRulesFilter("ALL");
    setStatusFilter("ALL");
    setChannelFilter("ALL");
    setSearchText("");
    setSortBy("timestamp");
    setSortOrder("desc");
  }

  function handleExportCsv() {
    const headers = [
      "AlertID",
      "Date",
      "Timestamp",
      "Module",
      "AccountNo",
      "AccountName",
      "Branch",
      "Direction",
      "AmountTHB",
      "Channel",
      "MatchedRules",
      "RiskScore",
      "RiskLevel",
      "Status",
      "HumanLabel",
      "AnalystNote",
    ];
    const rows = alerts.map((a) => [
      a.id,
      a.businessDate,
      a.timestamp,
      a.detectionModuleLabel || a.detectionModule || "",
      a.accountNo,
      a.accountName,
      a.branch,
      a.direction || "",
      a.amount,
      a.channel,
      a.matchedRuleCodes.join(" "),
      a.riskScore,
      a.riskLevel,
      a.status,
      a.humanLabel || "PENDING",
      a.analystNote || "",
    ]);
    const csv =
      "\uFEFF" +
      [headers, ...rows]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
        .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `baac-fraud-alerts-${businessDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    downloadCsv(`baac-fraud-alerts-${businessDate}.csv`, headers, rows);
    showToast(`ส่งออกไฟล์ CSV จำนวน ${alerts.length} รายการ (ตรงตามตัวกรองปัจจุบัน)`);
  }

  async function handleCaptureScreenshot() {
    setCapturingScreen(true);
    try {
      const result = await captureDashboardScreenshot(`baac-fraud-${activeTab.toLowerCase()}`);
      if (result === "SAVED") {
        showToast("บันทึกภาพหน้าจอเป็นไฟล์ PNG เรียบร้อยแล้ว");
      } else if (result === "UNSUPPORTED") {
        showToast("เบราว์เซอร์นี้ไม่รองรับการจับภาพหน้าจออัตโนมัติ");
      }
    } catch {
      showToast("ไม่สามารถบันทึกภาพหน้าจอได้ กรุณาลองใหม่");
    } finally {
      setCapturingScreen(false);
    }
  }

  async function handleToggleSimulator() {
    setBusyAction(true);
    try {
      const res = await toggleSimulator();
      setSimulatorEnabled(Boolean(res.enabled));
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSimulateCritical() {
    setBusyAction(true);
    try {
      await triggerSimulatedAlert("CRITICAL");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleClaimAlert(id: string) {
    const updated = await claimAlert(id, currentOperator.name);
    setAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    setSelectedAlert((prev) => (prev && prev.id === updated.id ? updated : prev));
    const sum = await fetchSummary(businessDate);
    setSummary(sum);
    showToast(`${currentOperator.name} รับเคส ${id} แล้ว`);
  }

  async function handleUpdateStatus(id: string, status: AlertStatus, analystNote: string) {
    const updated = await updateAlertStatus(id, {
      status,
      analystNote,
      operator: currentOperator.name,
    });
    setAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    setSelectedAlert((prev) => (prev && prev.id === updated.id ? updated : prev));
    const sum = await fetchSummary(businessDate);
    setSummary(sum);
    showToast(
      `อัปเดต ${id} → ${STATUS_META[status].label} (โดย ${currentOperator.name.split(" ")[0]})`
    );
  }

  async function handleBulkAction(ids: string[], action: "CLAIM" | AlertStatus) {
    if (action === "CLAIM") {
      await Promise.all(ids.map((id) => claimAlert(id, currentOperator.name)));
      showToast(`รับเคสแบบกลุ่มจำนวน ${ids.length} รายการเรียบร้อย`);
    } else {
      await Promise.all(
        ids.map((id) =>
          updateAlertStatus(id, {
            status: action,
            analystNote: `Bulk Action (${STATUS_META[action].label}) โดย ${currentOperator.name}`,
            operator: currentOperator.name,
          })
        )
      );
      showToast(`อัปเดตแบบกลุ่ม ${ids.length} รายการ → ${STATUS_META[action].label}`);
    }
    await loadData();
  }

  async function handleInspectAlertById(alertId: string) {
    const local = alerts.find((a) => a.id === alertId);
    if (local) {
      setSelectedAlert(local);
      return;
    }
    try {
      const fetched = await fetchAlertById(alertId);
      setSelectedAlert(fetched);
    } catch {
      showToast("ไม่พบข้อมูลเคสที่เลือก");
    }
  }

  async function handleFreezeCluster(alertIds: string[], clusterId: string) {
    for (const id of alertIds) {
      await updateAlertStatus(id, {
        status: "FROZEN",
        analystNote: `อายัดทั้งเครือข่าย ${clusterId} โดย ${currentOperator.name}`,
        operator: currentOperator.name,
      });
    }
    await loadData();
    showToast(`อายัดทั้งเครือข่าย ${clusterId} จำนวน ${alertIds.length} บัญชีเรียบร้อย`);
  }

  async function handleQuickTriage(
    e: React.MouseEvent,
    alert: FraudAlert,
    nextStatus: AlertStatus,
    defaultNote: string
  ) {
    e.stopPropagation();
    await handleUpdateStatus(alert.id, nextStatus, alert.analystNote || defaultNote);
  }

  return (
    <div className="min-h-screen bg-[#F0F4F2] text-slate-900">
      {/* WCAG 2.2 AA Skip Navigation Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-[#075B3B] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-white focus:shadow-lg"
      >
        ข้ามไปยังเนื้อหาหลัก
      </a>

      <DashboardHeader
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        openCount={summary?.openCount}
        operators={OPERATOR_PROFILES}
        currentOperator={currentOperator}
        onChangeOperator={(op) => {
          setCurrentOperator(op);
          showToast(`เปลี่ยนผู้ปฏิบัติงานเป็น ${op.name} (${op.roleLabel})`);
        }}
        globalSearch={searchText}
        onChangeGlobalSearch={(val) => {
          setSearchText(val);
          if (val.trim() && activeTab === "EXECUTIVE") {
            setActiveTab("QUEUE");
          }
        }}
        searchInputRef={searchInputRef}
        soundEnabled={soundEnabled}
        onToggleSound={() => {
          const next = !soundEnabled;
          setSoundEnabled(next);
          if (next) {
            playCriticalChime();
            showToast("เปิดเสียงแจ้งเตือนเคสวิกฤตแล้ว");
          } else {
            showToast("ปิดเสียงแจ้งเตือนแล้ว");
          }
        }}
        nowText={nowText}
        lastUpdatedText={lastUpdatedText}
        streamConnected={streamConnected}
        autoInsertFeed={autoInsertFeed}
        pendingCount={pendingQueue.length}
        onToggleHoldFeed={() => {
          const next = !autoInsertFeed;
          setAutoInsertFeed(next);
          if (next) flushPendingQueue();
        }}
        simulatorEnabled={simulatorEnabled}
        busyAction={busyAction}
        onToggleSimulator={handleToggleSimulator}
        onSimulateCritical={handleSimulateCritical}
        prefs={prefs}
        onUpdatePrefs={updatePrefs}
        onToggleTheme={handleToggleTheme}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        notifications={notifications}
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        onClickNotification={(n) => {
          setNotifications((prev) =>
            prev.map((x) => (x.id === n.id ? { ...x, read: true } : x))
          );
          handleInspectAlertById(n.alertId);
        }}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onCaptureScreenshot={handleCaptureScreenshot}
        capturingScreen={capturingScreen}
      />

      {/* Toast feedback */}
      {/* Toast feedback with ARIA live region */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          data-screenshot-ignore="true"
          className="fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      <main className="mx-auto max-w-[1640px] space-y-4 px-4 py-4 sm:px-6">
      <main id="main-content" className="mx-auto max-w-[1640px] space-y-4 px-4 py-4 sm:px-6">
        {error && (
          <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <div className="flex items-center gap-2">
              <AlertOctagon className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              onClick={loadData}
              className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              ลองใหม่
            </button>
          </div>
        )}

        {/* Daily Date Selector Bar — hidden on Executive/Reports (own range) & Focus Mode */}
        {activeTab !== "EXECUTIVE" &&
          activeTab !== "REPORTS" &&
          !(prefs.focusMode && activeTab === "QUEUE") && (
          <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Calendar className="h-4 w-4 text-[#075B3B]" />
                <span>เลือกวันที่ (วัน/เดือน/ปี):</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="date"
                  value={businessDate === "ALL" ? "" : businessDate}
                  onChange={(e) => setBusinessDate(e.target.value || "ALL")}
                  aria-label="เลือกวัน เดือน ปี"
                  className="min-w-[175px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-bold text-slate-800 outline-none focus:border-[#075B3B] focus:ring-2 focus:ring-[#075B3B]/15"
                />
                {businessDate !== todayKey && (
                  <button
                    onClick={() => setBusinessDate(todayKey)}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-[#075B3B] transition hover:bg-emerald-100"
                  >
                    วันนี้
                  </button>
                )}
                <button
                  onClick={() => setBusinessDate(businessDate === "ALL" ? todayKey : "ALL")}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                    businessDate === "ALL"
                      ? "border-[#075B3B] bg-[#075B3B] text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  รวมทุกวัน
                </button>
              </div>
            </div>

            {activeTab === "QUEUE" && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={loadData}
                  title="รีเฟรชข้อมูลทันที"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-[#075B3B]" />
                  <span>รีเฟรช</span>
                </button>
                <button
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5 text-[#075B3B]" />
                  <span>Export CSV</span>
                </button>
                <button
                  onClick={() => setShowTrafficPanel((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <span>{showTrafficPanel ? "ซ่อนกราฟ 12M/วัน" : "แสดงกราฟ 12M/วัน"}</span>
                </button>
                <button
                  onClick={() => setShowRuleMatrixBar((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#075B3B]" />
                  <span>
                    {showRuleMatrixBar
                      ? `ซ่อนแถบเงื่อนไข (${summary?.byRule.length ?? allRules.length})`
                      : `แสดงแถบเงื่อนไข (${summary?.byRule.length ?? allRules.length})`}
                  </span>
                </button>
              </div>
            )}
          </section>
        )}

        <div key={activeTab} className="animate-view-enter space-y-4">
        {/* Tab 2: Network / Link Analysis */}
        {activeTab === "NETWORK" && (
          <NetworkAnalysisView
            businessDate={businessDate}
            globalSearch={searchText}
            isDark={prefs.theme === "dark"}
            canFreeze={currentOperator.role === "SENIOR_MANAGER"}
            onInspectAlertId={handleInspectAlertById}
            onFreezeCluster={handleFreezeCluster}
          />
        )}

        {/* Tab 3: Executive KPI */}
        {activeTab === "EXECUTIVE" && (
          <ExecutiveKpiView
            syncVersion={syncVersion}
            onDrillDown={handleExecutiveDrillDown}
            onInspectAlertId={handleInspectAlertById}
          />
        )}

        {/* Tab 4: Rule & Model Management */}
        {activeTab === "RULES" && (
          <RuleManagementView
            businessDate={businessDate}
            globalSearch={searchText}
            currentOperator={currentOperator}
            onRulesChanged={() => {
              fetchMeta()
                .then((m) => setAllRules(m.rules))
                .catch(() => {});
              loadData();
            }}
          />
        )}

        {/* Tab: Transaction Monitoring */}
        {activeTab === "TRANSACTIONS" && (
          <TransactionMonitoringView
            businessDate={businessDate}
            globalSearch={searchText}
            telemetry={telemetry}
            syncVersion={syncVersion}
            onInspectAlert={setSelectedAlert}
          />
        )}

        {/* Tab: Reports */}
        {activeTab === "REPORTS" && <FraudReportsView />}

        {/* Tab 1: Alert Queue */}
        {activeTab === "QUEUE" && (
          <>
            {!prefs.focusMode && showTrafficPanel && <TrafficFunnelPanel telemetry={telemetry} />}

            {!prefs.focusMode && (
              <KpiAndRuleFilterStrip
                summary={summary}
                statusFilter={statusFilter}
                onChangeStatusFilter={setStatusFilter}
                showRuleMatrixBar={showRuleMatrixBar}
                moduleFilter={moduleFilter}
                onChangeModuleFilter={setModuleFilter}
                ruleCodeFilter={ruleCodeFilter}
                onChangeRuleCodeFilter={setRuleCodeFilter}
              />
            )}

            <AlertQueueTable
              alerts={alerts}
              total={total}
              loading={loading}
              summary={summary}
              pendingCount={pendingQueue.length}
              onFlushPending={flushPendingQueue}
              newIds={newIds}
              currentOperator={currentOperator}
              density={prefs.density}
              riskFilter={riskFilter}
              onChangeRiskFilter={setRiskFilter}
              searchText={searchText}
              onChangeSearchText={setSearchText}
              minRulesFilter={minRulesFilter}
              onChangeMinRulesFilter={setMinRulesFilter}
              statusFilter={statusFilter}
              onChangeStatusFilter={setStatusFilter}
              channelFilter={channelFilter}
              onChangeChannelFilter={setChannelFilter}
              sortBy={sortBy}
              onChangeSortBy={setSortBy}
              sortOrder={sortOrder}
              onToggleSortOrder={() => setSortOrder((o) => (o === "desc" ? "asc" : "desc"))}
              activeFilterCount={activeFilterCount}
              onResetFilters={resetFilters}
              onSelectAlert={setSelectedAlert}
              onClaimAlert={handleClaimAlert}
              onQuickTriage={handleQuickTriage}
              onBulkAction={handleBulkAction}
              page={page}
              pageSize={pageSize}
              onChangePage={setPage}
              onChangePageSize={(next) => {
                setPageSize(next);
                setPage(0);
              }}
            />
          </>
        )}
        </div>
      </main>

      {/* Case Investigation Side Panel */}
      <AlertDetailDrawer
        alert={selectedAlert}
        allRules={allRules}
        currentOperator={currentOperator.name}
        canFreeze={currentOperator.role === "SENIOR_MANAGER"}
        onClose={() => setSelectedAlert(null)}
        onClaim={handleClaimAlert}
        onUpdateStatus={handleUpdateStatus}
      />

      {/* Keyboard Shortcuts Modal */}
      <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
