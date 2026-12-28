"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertOctagon,
  Calendar,
  CheckCircle2,
  Download,
  RefreshCw,
  SlidersHorizontal,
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
  claimAlert,
  DATA_SOURCE,
  fetchAlertById,
  fetchAlerts,
  fetchAllFilteredAlerts,
  fetchMeta,
  fetchSummary,
  fetchTelemetry,
  subscribeAlertStream,
  toggleSimulator,
  triggerSimulatedAlert,
  updateAlertStatus,
} from "@/services/fraudApi";
import { playCriticalChime } from "@/lib/sound";
import { captureDashboardScreenshot } from "@/lib/screenshot";
import { downloadCsv } from "@/lib/export";
import { formatTHB, formatTimeOnly, getLocalDateKey, STATUS_META } from "@/lib/format";
import { AlertDetailDrawer } from "./AlertDetailDrawer";
import { type ActiveTab, DashboardHeader } from "./DashboardHeader";
import { KeyboardShortcutsModal } from "./KeyboardShortcutsModal";
import { ThaiDatePicker } from "./ThaiDatePicker";
import { AlertQueueView } from "@/views/AlertQueueView";
import { ExecutiveKpiView } from "@/views/ExecutiveKpiView";
import { FraudReportsView } from "@/views/FraudReportsView";
import { NetworkAnalysisView } from "@/views/NetworkAnalysisView";
import { RuleManagementView } from "@/views/RuleManagementView";
import { TransactionMonitoringView } from "@/views/TransactionMonitoringView";

const PAGE_SIZE = 12;

export function FraudDashboard({ initialTab = "EXECUTIVE" }: { initialTab?: ActiveTab }) {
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
  const [businessDate, setBusinessDate] = useState<string>("ALL");
  const [moduleFilter, setModuleFilter] = useState<string>("ALL");
  const [riskFilter, setRiskFilter] = useState<"ALL" | RiskLevel>("ALL");
  const [ruleCodeFilter, setRuleCodeFilter] = useState<string>("ALL");
  const [minRulesFilter, setMinRulesFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [channelFilter, setChannelFilter] = useState<string>("ALL");
  const [searchText, setSearchText] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState<
    "priority" | "timestamp" | "matchedRuleCount" | "riskScore" | "amount"
  >("priority");
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [showRuleMatrixBar, setShowRuleMatrixBar] = useState(false);
  const [showTrafficPanel, setShowTrafficPanel] = useState(false);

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
  const [wallboardMode, setWallboardMode] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [notifications, setNotifications] = useState<SmartNotification[]>([]);

  const DISMISSED_NOTIF_KEY = "baac-fraud-dismissed-notifs";
  function readDismissedNotifIds(): Set<string> {
    try {
      const raw = window.localStorage.getItem(DISMISSED_NOTIF_KEY);
      if (!raw) return new Set();
      return new Set(JSON.parse(raw) as string[]);
    } catch {
      return new Set();
    }
  }
  function addDismissedNotifIds(alertIds: string[]) {
    try {
      const set = readDismissedNotifIds();
      alertIds.forEach((id) => set.add(id));
      window.localStorage.setItem(DISMISSED_NOTIF_KEY, JSON.stringify(Array.from(set)));
    } catch {
      // ignore storage errors
    }
  }

  // Live-feed & action controls
  const [streamConnected, setStreamConnected] = useState(false);
  const [simulatorEnabled, setSimulatorEnabled] = useState(true);
  const [autoInsertFeed, setAutoInsertFeed] = useState(true);
  const [pendingQueue, setPendingQueue] = useState<FraudAlert[]>([]);
  const [newIds, setNewIds] = useState<Record<string, boolean>>({});
  const [selectedAlert, setSelectedAlert] = useState<FraudAlert | null>(null);
  const [drawerList, setDrawerList] = useState<FraudAlert[] | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [capturingScreen, setCapturingScreen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [nowText, setNowText] = useState<string>("");
  const [lastUpdatedText, setLastUpdatedText] = useState<string>("");
  const [, setTimeTick] = useState(0);
  const [syncVersion, setSyncVersion] = useState(0);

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

    // Seed initial Notification Center with existing OPEN CRITICAL alerts
    fetchAlerts({
      businessDate: "ALL",
      status: "OPEN",
      riskLevel: "CRITICAL",
      sortBy: "riskScore",
      sortOrder: "desc",
      limit: 15,
      offset: 0,
    })
      .then((res) => {
        if (res.items.length === 0) return;
        const dismissedIds = readDismissedNotifIds();
        setNotifications((prev) => {
          const existingAlertIds = new Set(prev.map((n) => n.alertId));
          const seeded: SmartNotification[] = res.items
            .filter((a) => !existingAlertIds.has(a.id) && !dismissedIds.has(a.id))
            .map((a) => ({
              id: `init-${a.id}`,
              alertId: a.id,
              title: `${a.accountNo} · ${formatTHB(a.amount)}`,
              detail: `${a.accountName} (${a.branch}) — ${a.todayBehavior}`,
              riskLevel: a.riskLevel,
              timestamp: a.timestamp,
              read: false,
            }));
          return [...prev, ...seeded].slice(0, 20);
        });
      })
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
        setWallboardMode(false);
      } else if (e.key.toLowerCase() === "w") {
        setWallboardMode((v) => !v);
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

  // Real-time SSE connection via fraudApi service
  useEffect(() => {
    return subscribeAlertStream({
      onConnected: (simEnabled) => {
        setStreamConnected(true);
        setSimulatorEnabled(simEnabled);
      },
      onSimulatorStatus: (enabled) => {
        setSimulatorEnabled(enabled);
      },
      onAlertNew: (incoming) => {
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

        // Always sync exact total & summary from server (Single Source of Truth)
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
      },
      onAlertUpdated: (updated) => {
        setAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
        setSelectedAlert((prev) => (prev && prev.id === updated.id ? updated : prev));
        setDrawerList((prev) =>
          prev ? prev.map((a) => (a.id === updated.id ? updated : a)) : prev
        );
        setSyncVersion((v) => v + 1);
        fetchSummary(stateRef.current.businessDate)
          .then((sum) => setSummary(sum))
          .catch(() => {});
      },
      onError: () => setStreamConnected(false),
    });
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
    setSortBy("priority");
    setSortOrder("desc");
  }

  async function handleExportCsv() {
    try {
      const res = await fetchAllFilteredAlerts({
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
      });
      const exportItems = res.items;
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
      const rows = exportItems.map((a) => [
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
      downloadCsv(`baac-fraud-alerts-${businessDate}.csv`, headers, rows);
      showToast(
        res.complete
          ? `ส่งออกไฟล์ CSV ทั้งหมด ${exportItems.length} รายการ (ครบทุกหน้าที่ตรงตามตัวกรองปัจจุบัน)`
          : `ส่งออกไฟล์ CSV ${exportItems.length} จาก ${res.total} รายการที่ตรงตามตัวกรอง`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "ไม่สามารถส่งออกไฟล์ CSV ได้");
    }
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
      const nextEnabled = !simulatorEnabled;
      const res = await toggleSimulator(nextEnabled);
      const finalEnabled = Boolean(res.enabled);
      setSimulatorEnabled(finalEnabled);
      showToast(
        finalEnabled
          ? "เปิดสถานะตัวจำลองเคสแล้ว (Mock Simulation)"
          : "ปิดสถานะตัวจำลองเคสแล้ว (Mock Simulation)"
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "ไม่สามารถเปลี่ยนสถานะตัวจำลองได้");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSimulateCritical() {
    setBusyAction(true);
    try {
      const created = await triggerSimulatedAlert("CRITICAL");
      if (DATA_SOURCE === "mock") {
        if (soundEnabled) {
          playCriticalChime();
        }
        setNotifications((prev) =>
          [
            {
              id: `${created.id}-${Date.now()}`,
              alertId: created.id,
              title: `${created.accountNo} · ${formatTHB(created.amount)}`,
              detail: `${created.accountName} (${created.branch}) — ${created.todayBehavior}`,
              riskLevel: created.riskLevel,
              timestamp: created.timestamp,
              read: false,
            },
            ...prev.filter((n) => n.alertId !== created.id),
          ].slice(0, 20)
        );
        setNewIds((prev) => ({ ...prev, [created.id]: true }));
        setTimeout(() => {
          setNewIds((prev) => {
            const copy = { ...prev };
            delete copy[created.id];
            return copy;
          });
        }, 4000);
        setSyncVersion((v) => v + 1);
        await loadData();
        showToast(`จำลองเคสวิกฤตใหม่ ${created.id} เข้าคิวเรียบร้อยแล้ว (Mock)`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "ไม่สามารถจำลองเคสได้");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleClaimAlert(id: string, operatorOverride?: string) {
    const targetOp = operatorOverride || currentOperator.name;
    try {
      const updated = await claimAlert(id, targetOp);
      setAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setSelectedAlert((prev) => (prev && prev.id === updated.id ? updated : prev));
      setDrawerList((prev) =>
        prev ? prev.map((a) => (a.id === updated.id ? updated : a)) : prev
      );
      if (updated.status !== "OPEN") {
        setNotifications((prev) =>
          prev.map((n) => (n.alertId === updated.id ? { ...n, read: true } : n))
        );
      }
      setSyncVersion((v) => v + 1);
      const sum = await fetchSummary(businessDate);
      setSummary(sum);
      showToast(`จำลองมอบหมายเคส ${id} ให้ ${targetOp} แล้ว`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "ไม่สามารถรับเคสได้");
    }
  }

  async function handleUpdateStatus(id: string, status: AlertStatus, analystNote: string) {
    try {
      const updated = await updateAlertStatus(id, {
        status,
        analystNote,
        operator: currentOperator.name,
      });
      setAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setSelectedAlert((prev) => (prev && prev.id === updated.id ? updated : prev));
      setDrawerList((prev) =>
        prev ? prev.map((a) => (a.id === updated.id ? updated : a)) : prev
      );
      if (updated.status !== "OPEN") {
        setNotifications((prev) =>
          prev.map((n) => (n.alertId === updated.id ? { ...n, read: true } : n))
        );
      }
      setSyncVersion((v) => v + 1);
      const sum = await fetchSummary(businessDate);
      setSummary(sum);
      showToast(
        `อัปเดต ${id} → ${STATUS_META[status].label} (จำลองเท่านั้น)`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "ไม่สามารถอัปเดตสถานะเคสได้");
    }
  }

  async function handleBulkAction(
    ids: string[],
    action: "CLAIM" | AlertStatus,
    customReason?: string
  ) {
    try {
      if (action === "CLAIM") {
        await Promise.all(ids.map((id) => claimAlert(id, currentOperator.name)));
        showToast(`รับเคสแบบกลุ่มจำนวน ${ids.length} รายการเรียบร้อย`);
      } else {
        await Promise.all(
          ids.map((id) =>
            updateAlertStatus(id, {
              status: action,
              analystNote:
                customReason ||
                `Bulk Action (${STATUS_META[action].label}) โดย ${currentOperator.name}`,
              operator: currentOperator.name,
            })
          )
        );
        showToast(`อัปเดตแบบกลุ่ม ${ids.length} รายการ → ${STATUS_META[action].label}`);
      }
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "ไม่สามารถดำเนินการแบบกลุ่มได้");
    }
  }

  function openAlertFromQueue(alert: FraudAlert, customList?: FraudAlert[]) {
    setSelectedAlert(alert);
    if (customList) {
      setDrawerList(customList);
      return;
    }
    setDrawerList(alerts);
    if (total > alerts.length) {
      fetchAllFilteredAlerts({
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
      })
        .then((res) => {
          if (res.items.length > 0) {
            setDrawerList(res.items);
          }
        })
        .catch(() => {});
    }
  }

  function openAlertFromList(alert: FraudAlert, list?: FraudAlert[]) {
    setSelectedAlert(alert);
    setDrawerList(list && list.length > 0 ? list : null);
  }

  async function handleInspectAlertById(alertId: string) {
    setDrawerList(null);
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

  async function handleFreezeCluster(alertIds: string[], clusterId: string, reason: string) {
    try {
      for (const id of alertIds) {
        await updateAlertStatus(id, {
          status: "FROZEN",
          analystNote: `[เครือข่าย ${clusterId}] ${reason}`,
          operator: currentOperator.name,
        });
      }
      await loadData();
      showToast(`อายัดทั้งเครือข่าย ${clusterId} จำนวน ${alertIds.length} บัญชีเรียบร้อย`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "ไม่สามารถอายัดทั้งเครือข่ายได้");
    }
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
    <div className="min-h-screen overflow-x-hidden bg-[#F0F4F2] text-slate-900">
      {/* WCAG 2.2 AA Skip Navigation Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-[#075B3B] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-white focus:shadow-lg"
      >
        ข้ามไปยังเนื้อหาหลัก
      </a>

      {!wallboardMode && (
      <DashboardHeader
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        openCount={summary?.openCount}
        dataPeriodLabel={businessDate === "ALL" ? "7 วันล่าสุด (Mock)" : businessDate}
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
        wallboardMode={wallboardMode}
        onToggleWallboard={() => {
          setWallboardMode((prev) => {
            const next = !prev;
            if (next && typeof document !== "undefined" && !document.fullscreenElement) {
              document.documentElement.requestFullscreen?.().catch(() => {});
            } else if (!next && typeof document !== "undefined" && document.fullscreenElement) {
              document.exitFullscreen?.().catch(() => {});
            }
            return next;
          });
        }}
        notifications={notifications}
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        onDismissNotification={(id) => {
          const target = notifications.find((n) => n.id === id);
          if (target) addDismissedNotifIds([target.alertId]);
          setNotifications((prev) => prev.filter((n) => n.id !== id));
        }}
        onClearAllNotifications={() => {
          addDismissedNotifIds(notifications.map((n) => n.alertId));
          setNotifications([]);
        }}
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
      )}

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
        {/* Big-Screen Wallboard Mode (hides filters & tables, shows large key numbers & rice progress) */}
        {wallboardMode ? (
          <section className="space-y-6 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">
                  สรุปสถานการณ์เฝ้าระวังทุจริตประจำวัน
                </h2>
                <p className="text-sm text-slate-500">
                  โหมดจอใหญ่ · ข้อมูลจำลองเพื่อการนำเสนอ · อัปเดตล่าสุด {lastUpdatedText || "—"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setWallboardMode(false);
                  if (typeof document !== "undefined" && document.fullscreenElement) {
                    document.exitFullscreen?.().catch(() => {});
                  }
                }}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 shadow-xs hover:border-[#075B3B] hover:text-[#075B3B]"
              >
                ออกจากโหมดจอใหญ่ (Esc)
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-emerald-800/30 bg-gradient-to-br from-[#075B3B] to-[#0D8056] p-7 text-white shadow-md">
                <div className="text-sm font-semibold text-emerald-100">มูลค่าความเสี่ยงรวม</div>
                <div className="mt-3 font-mono text-4xl font-bold xl:text-5xl">
                  {summary ? formatTHB(summary.totalAtRiskAmount) : "—"}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
                <div className="text-sm font-semibold text-slate-500">เคสทั้งหมด</div>
                <div className="mt-3 font-mono text-5xl font-bold text-slate-900 xl:text-6xl">
                  {summary ? summary.totalAlerts : "—"}
                </div>
              </div>
              <div className="rounded-2xl border border-rose-200 bg-white p-7 shadow-xs">
                <div className="text-sm font-semibold text-rose-700">เคสรอตรวจสอบ</div>
                <div className="mt-3 font-mono text-5xl font-bold text-rose-700 xl:text-6xl">
                  {summary ? summary.openCount : "—"}
                </div>
              </div>
              <div className="rounded-2xl border border-red-200 bg-white p-7 shadow-xs">
                <div className="text-sm font-semibold text-red-700">เคสระดับวิกฤต</div>
                <div className="mt-3 font-mono text-5xl font-bold text-red-700 xl:text-6xl">
                  {summary ? summary.riskBreakdown.CRITICAL : "—"}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="mb-3 text-base font-bold text-slate-900">
                เคสด่วนที่ต้องตรวจสอบก่อน
              </h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {alerts
                  .filter((a) => a.status === "OPEN")
                  .slice(0, 3)
                  .map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedAlert(a)}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left transition hover:border-[#075B3B] hover:bg-emerald-50/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900">
                          {a.accountNo}
                        </span>
                        <span className="rounded-full bg-red-100 px-2.5 py-0.5 font-mono text-xs font-bold text-red-700">
                          คะแนน {a.riskScore}
                        </span>
                      </div>
                      <div className="mt-1 text-sm font-semibold text-slate-700">
                        {a.accountName} · {a.branch}
                      </div>
                      <div className="mt-2 font-mono text-xl font-bold text-[#075B3B]">
                        {formatTHB(a.amount)}
                      </div>
                      <div className="mt-1 truncate text-xs text-slate-600">{a.todayBehavior}</div>
                    </button>
                  ))}
              </div>
            </div>

            {/* น้องฮูก ธ.ก.ส. — Calm Situational Status Summary for Big-Screen Mode */}
            {summary && (
              <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-emerald-200/80 bg-white px-6 py-4 shadow-xs">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 ring-1 ring-emerald-200">
                  <svg viewBox="0 0 64 64" className="h-14 w-14" aria-hidden="true">
                    <ellipse cx="32" cy="36" rx="20" ry="22" fill="#075B3B" />
                    <ellipse cx="32" cy="43" rx="12" ry="12" fill="#ECFDF5" />
                    <path d="M16 19 L22 12 L25 20 Z" fill="#05472E" />
                    <path d="M48 19 L42 12 L39 20 Z" fill="#05472E" />
                    <circle cx="24" cy="27" r="7" fill="#FFFFFF" />
                    <circle cx="40" cy="27" r="7" fill="#FFFFFF" />
                    <circle cx="25" cy="27" r="3.5" fill="#0F172A" />
                    <circle cx="39" cy="27" r="3.5" fill="#0F172A" />
                    <circle cx="26" cy="25.5" r="1.2" fill="#FFFFFF" />
                    <circle cx="40" cy="25.5" r="1.2" fill="#FFFFFF" />
                    <path d="M29 33 L35 33 L32 38 Z" fill="#F59E0B" />
                  </svg>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-[#075B3B]">
                      น้องฮูกรายงานสถานการณ์
                    </span>
                    <span className="font-mono text-xs text-slate-500">
                      ปิดเคสแล้ว {summary.totalAlerts - summary.openCount}/{summary.totalAlerts} เคส (
                      {summary.totalAlerts > 0
                        ? Math.round(((summary.totalAlerts - summary.openCount) / summary.totalAlerts) * 100)
                        : 0}
                      %)
                    </span>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900">
                    {summary.riskBreakdown.CRITICAL > 0
                      ? `เฝ้าระวังเข้มข้น: พบเคสระดับวิกฤต ${summary.riskBreakdown.CRITICAL} เคส และรอตรวจสอบทั้งหมด ${summary.openCount} เคส`
                      : summary.openCount > 0
                        ? `สถานการณ์ควบคุมได้: มีเคสรอตรวจสอบ ${summary.openCount} เคส ไม่มีเคสวิกฤตค้าง`
                        : "สถานการณ์ปกติ: ตรวจสอบครบทุกเคสในคิวเรียบร้อยแล้ว"}
                  </p>
                </div>
              </div>
            )}
          </section>
        ) : (
        <>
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
                <ThaiDatePicker
                  value={businessDate === "ALL" ? "" : businessDate}
                  onChange={(val) => setBusinessDate(val || "ALL")}
                  placeholder="รวมทุกวัน"
                  ariaLabel="เลือกวัน เดือน ปี"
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
                      ? "border-[#075B3B] bg-emerald-50 text-[#075B3B]"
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
                  <span>ส่งออก CSV</span>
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
            operatorName={currentOperator.name}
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
            onInspectAlert={openAlertFromList}
          />
        )}

        {/* Tab: Reports */}
        {activeTab === "REPORTS" && <FraudReportsView />}

        {/* Tab 1: Alert Queue */}
        {activeTab === "QUEUE" && (
          <AlertQueueView
            focusMode={prefs.focusMode}
            showTrafficPanel={showTrafficPanel}
            showRuleMatrixBar={showRuleMatrixBar}
            telemetry={telemetry}
            summary={summary}
            alerts={alerts}
            total={total}
            loading={loading}
            pendingCount={pendingQueue.length}
            onFlushPending={flushPendingQueue}
            newIds={newIds}
            currentOperator={currentOperator}
            density={prefs.density}
            moduleFilter={moduleFilter}
            onChangeModuleFilter={setModuleFilter}
            ruleCodeFilter={ruleCodeFilter}
            onChangeRuleCodeFilter={setRuleCodeFilter}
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
            onSelectAlert={openAlertFromQueue}
            onClaimAlert={handleClaimAlert}
            onQuickTriage={handleQuickTriage}
            onBulkAction={handleBulkAction}
            page={page}
            pageSize={pageSize}
            onChangePage={setPage}
            onChangePageSize={setPageSize}
          />
        )}
        </div>
        </>
        )}
      </main>

      {/* Case Investigation Side Panel */}
      {(() => {
        const navList = drawerList && drawerList.length > 1 ? drawerList : null;
        const selectedIdx =
          selectedAlert && navList
            ? navList.findIndex((a) => a.id === selectedAlert.id)
            : -1;
        const hasPrev = selectedIdx > 0;
        const hasNext = Boolean(navList && selectedIdx >= 0 && selectedIdx < navList.length - 1);
        return (
          <AlertDetailDrawer
            alert={selectedAlert}
            allRules={allRules}
            currentOperator={currentOperator.name}
            canFreeze={currentOperator.role === "SENIOR_MANAGER"}
            positionLabel={
              navList && selectedIdx >= 0 ? `${selectedIdx + 1} / ${navList.length}` : null
            }
            hasPrev={hasPrev}
            hasNext={hasNext}
            onPrev={
              hasPrev && navList ? () => setSelectedAlert(navList[selectedIdx - 1]) : undefined
            }
            onNext={
              hasNext && navList ? () => setSelectedAlert(navList[selectedIdx + 1]) : undefined
            }
            onClose={() => {
              setSelectedAlert(null);
              setDrawerList(null);
            }}
            onClaim={handleClaimAlert}
            onUpdateStatus={handleUpdateStatus}
          />
        );
      })()}

      {/* Keyboard Shortcuts Modal */}
      <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
