"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Eye,
  GitBranch,
  Lock,
  Move,
  Network,
  RefreshCw,
  RotateCcw,
  Search,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { NetworkAccountNode, NetworkCluster, RiskLevel } from "@/types/fraud";
import { useNetworkAnalysis } from "@/hooks/useNetworkAnalysis";
import { CHANNEL_OPTIONS, formatDateTime, formatTHB, formatTimeOnly, RISK_META, STATUS_META } from "@/lib/format";
import { FreezeConfirmModal } from "@/components/FreezeConfirmModal";

const NODE_RISK_COLORS: Record<
  RiskLevel,
  { stroke: string; dot: string; fillLight: string; fillDark: string; label: string }
> = {
  CRITICAL: {
    stroke: "#DC2626",
    dot: "#DC2626",
    fillLight: "#FEF2F2",
    fillDark: "#2A1417",
    label: "วิกฤต (Critical)",
  },
  HIGH: {
    stroke: "#EA580C",
    dot: "#EA580C",
    fillLight: "#FFF7ED",
    fillDark: "#2A1C12",
    label: "สูง (High)",
  },
  MEDIUM: {
    stroke: "#D97706",
    dot: "#D97706",
    fillLight: "#FFFBEB",
    fillDark: "#262112",
    label: "ปานกลาง (Medium)",
  },
  LOW: {
    stroke: "#0284C7",
    dot: "#0284C7",
    fillLight: "#F0F9FF",
    fillDark: "#10222E",
    label: "ต่ำ (Low)",
  },
};

interface NetworkAnalysisViewProps {
  businessDate: string;
  globalSearch?: string;
  isDark?: boolean;
  canFreeze?: boolean;
  operatorName?: string;
  onInspectAlertId: (alertId: string) => void;
  onFreezeCluster: (alertIds: string[], clusterId: string, reason: string) => Promise<void>;
}

type TimeRangeFilter = "ALL" | "MORNING" | "AFTERNOON" | "NIGHT";

function matchesTimeRange(ts: string | undefined, range: TimeRangeFilter): boolean {
  if (range === "ALL" || !ts) return true;
  const h = new Date(ts).getHours();
  if (range === "MORNING") return h >= 6 && h < 12;
  if (range === "AFTERNOON") return h >= 12 && h < 18;
  return h >= 18 || h < 6;
}

export function NetworkAnalysisView({
  businessDate,
  globalSearch = "",
  isDark = false,
  canFreeze = true,
  operatorName = "ผู้ปฏิบัติงาน",
  onInspectAlertId,
  onFreezeCluster,
}: NetworkAnalysisViewProps) {
  const { data, loading, reload: load } = useNetworkAnalysis(businessDate);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredEdge, setHoveredEdge] = useState<{
    node: NetworkAccountNode;
    x: number;
    y: number;
  } | null>(null);

  // Filters
  const [networkSearch, setNetworkSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState("ALL");
  const [riskFilter, setRiskFilter] = useState<"ALL" | RiskLevel>("ALL");
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>("ALL");
  const [hopDepth, setHopDepth] = useState<1 | 2 | 3>(1);

  // Zoom & Pan state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const [freezing, setFreezing] = useState(false);
  const [freezeModalOpen, setFreezeModalOpen] = useState(false);
  const [accountPage, setAccountPage] = useState(0);
  const ACCOUNTS_PER_PAGE = 20;

  useEffect(() => {
    if (data && data.clusters.length > 0) {
      setSelectedId((prev) =>
        prev && data.clusters.some((c) => c.clusterId === prev)
          ? prev
          : data.clusters[0].clusterId
      );
    } else if (data) {
      setSelectedId(null);
    }
  }, [data]);

  // Apply Channel, Time Range, and Network/Global Search filters faithfully on returned clusters
  const filteredClusters: NetworkCluster[] = useMemo(() => {
    if (!data) return [];
    const q = (networkSearch || globalSearch).trim().toLowerCase();
    return data.clusters
      .map((cluster) => {
        const hubMatch =
          !q ||
          cluster.clusterId.toLowerCase().includes(q) ||
          cluster.hubAccount.toLowerCase().includes(q) ||
          cluster.hubName.toLowerCase().includes(q) ||
          cluster.hubBank.toLowerCase().includes(q);

        const accounts = cluster.accounts.filter((acc) => {
          const chOk = channelFilter === "ALL" || acc.channel === channelFilter;
          const riskOk = riskFilter === "ALL" || acc.riskLevel === riskFilter;
          const timeOk = matchesTimeRange(acc.timestamp, timeRange);
          const searchOk =
            hubMatch ||
            acc.accountNo.toLowerCase().includes(q) ||
            acc.accountName.toLowerCase().includes(q) ||
            acc.branch.toLowerCase().includes(q);
          return chOk && riskOk && timeOk && searchOk;
        });

        return {
          ...cluster,
          accounts,
          linkedAccountCount: accounts.length,
          totalAmount: accounts.reduce((s, a) => s + a.amount, 0),
          atRiskAmount: accounts
            .filter((a) => a.status !== "RESOLVED_SAFE")
            .reduce((s, a) => s + a.amount, 0),
          frozenCount: accounts.filter((a) => a.status === "FROZEN").length,
          openCount: accounts.filter((a) => a.status === "OPEN").length,
        };
      })
      .filter((c) => c.accounts.length > 0);
  }, [data, networkSearch, globalSearch, channelFilter, riskFilter, timeRange]);

  const activeCluster: NetworkCluster | null =
    filteredClusters.find((c) => c.clusterId === selectedId) || filteredClusters[0] || null;

  const selectedNode: NetworkAccountNode | null =
    activeCluster?.accounts.find((a) => a.alertId === selectedNodeId) || null;

  useEffect(() => {
    setSelectedNodeId(null);
    setAccountPage(0);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [activeCluster?.clusterId, networkSearch, globalSearch, channelFilter, timeRange]);

  const openClusterAlertIds = useMemo(
    () =>
      activeCluster
        ? activeCluster.accounts
            .filter((a) => a.status !== "FROZEN" && a.status !== "RESOLVED_SAFE")
            .map((a) => a.alertId)
        : [],
    [activeCluster]
  );

  async function handleConfirmBulkFreeze(reason: string) {
    if (!activeCluster || openClusterAlertIds.length === 0) return;
    setFreezing(true);
    try {
      await onFreezeCluster(openClusterAlertIds, activeCluster.clusterId, reason);
      setFreezeModalOpen(false);
      await load();
    } finally {
      setFreezing(false);
    }
  }

  function handleExportNetworkReport() {
    if (!filteredClusters.length) return;
    const headers = [
      "ClusterID",
      "HubAccount",
      "HubName",
      "HubBank",
      "AlertID",
      "BAACAccount",
      "AccountName",
      "Branch",
      "Channel",
      "Direction",
      "AmountTHB",
      "RiskScore",
      "Status",
      "MatchedRules",
    ];
    const rows = filteredClusters.flatMap((c) =>
      c.accounts.map((a) => [
        c.clusterId,
        c.hubAccount,
        c.hubName,
        c.hubBank,
        a.alertId,
        a.accountNo,
        a.accountName,
        a.branch,
        a.channel || "-",
        a.direction || "WITHDRAW",
        a.amount,
        a.riskScore,
        a.status,
        a.matchedRuleCodes.join(" "),
      ])
    );
    const csv =
      "\uFEFF" +
      [headers, ...rows]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
        .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `baac-network-report-${businessDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleMouseDown(e: React.MouseEvent) {
    setDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  }

  function handleMouseMove(e: React.MouseEvent) {
    if (!dragging) return;
    setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
  }

  function handleMouseUp() {
    setDragging(false);
  }

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    );
  }

  const totalLinked = filteredClusters.reduce((s, c) => s + c.linkedAccountCount, 0);
  const totalAtRiskAmount = filteredClusters.reduce(
    (s, c) => s + (c.atRiskAmount ?? c.totalAmount),
    0
  );

  return (
    <div className="space-y-4">
      {/* Top Network Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">เครือข่ายบัญชีม้าที่ตรวจพบ</div>
          <div className="mt-1 font-mono text-2xl font-bold text-red-700">
            {filteredClusters.length} กลุ่มเครือข่าย
          </div>
          <div className="text-xs text-slate-500">
            กลุ่มบัญชี ธ.ก.ส. ที่เชื่อมโยงปลายทางเดียวกัน (≥ 2 บัญชี)
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">จำนวนบัญชี ธ.ก.ส. ที่เชื่อมโยง</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
            {totalLinked} บัญชี
          </div>
          <div className="text-xs text-slate-500">คลิกเลือกโหนดเพื่อไฮไลต์เส้นทางหรือเปิดดูเคส</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">
            มูลค่าความเสี่ยงรวมในเครือข่าย (At-Risk)
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#075B3B]">
            {formatTHB(totalAtRiskAmount)}
          </div>
          <div className="text-xs text-slate-500">
            นิยามเดียวกับทุกหน้า (ไม่รวมเคสที่ยืนยันปกติ)
          </div>
        </div>
      </div>

      {/* Network Filter & Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={networkSearch}
              onChange={(e) => setNetworkSearch(e.target.value)}
              placeholder="ค้นหาบัญชี, ชื่อ, สาขา หรือ Hub..."
              className="w-56 rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs outline-none focus:border-[#075B3B]"
            />
          </div>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            aria-label="กรองตามช่องทาง"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#075B3B]"
          >
            <option value="ALL">ช่องทาง: ทั้งหมด</option>
            {CHANNEL_OPTIONS.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>

          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as "ALL" | RiskLevel)}
            aria-label="กรองตามระดับความเสี่ยง"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#075B3B]"
          >
            <option value="ALL">ความเสี่ยง: ทุกระดับ</option>
            <option value="CRITICAL">วิกฤต (Critical)</option>
            <option value="HIGH">สูง (High)</option>
            <option value="MEDIUM">ปานกลาง (Medium)</option>
            <option value="LOW">ต่ำ (Low)</option>
          </select>

          <select
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value as TimeRangeFilter)}
            aria-label="กรองตามช่วงเวลา"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#075B3B]"
          >
            <option value="ALL">ช่วงเวลา: ทั้งวัน (00–24 น.)</option>
            <option value="MORNING">ช่วงเช้า (06:00–12:00 น.)</option>
            <option value="AFTERNOON">ช่วงบ่าย (12:00–18:00 น.)</option>
            <option value="NIGHT">ช่วงค่ำ/วิกาล (18:00–06:00 น.)</option>
          </select>

          {/* Hop Depth Selector (1 Hop / 2 Hops / 3 Hops) */}
          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 p-0.5 text-xs">
            <span className="inline-flex items-center gap-1 px-2 text-[11px] font-bold text-slate-600">
              <GitBranch className="h-3.5 w-3.5 text-[#075B3B]" />
              ระดับเครือข่าย:
            </span>
            {([1, 2, 3] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHopDepth(h)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                  hopDepth === h
                    ? "bg-[#075B3B] text-white shadow-xs"
                    : "text-slate-600 hover:bg-white hover:text-slate-900"
                }`}
              >
                {h} {h === 1 ? "Hop" : "Hops"}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {(networkSearch || channelFilter !== "ALL" || riskFilter !== "ALL" || timeRange !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setNetworkSearch("");
                setChannelFilter("ALL");
                setRiskFilter("ALL");
                setTimeRange("ALL");
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              ล้างตัวกรอง
            </button>
          )}
          <button
            onClick={load}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            รีเฟรช
          </button>
          <button
            disabled={filteredClusters.length === 0}
            onClick={handleExportNetworkReport}
            className="inline-flex items-center gap-1 rounded-lg bg-[#075B3B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0D8056] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Export Network Report
          </button>
        </div>
      </div>

      {!activeCluster ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
          ไม่พบกลุ่มบัญชีที่เชื่อมโยงกันตามเงื่อนไขที่เลือก (ลองล้างตัวกรองหรือเลือก &quot;รวมทุกวัน&quot;)
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left: Cluster List */}
          <div className="space-y-2 lg:col-span-3">
            <h3 className="px-1 text-xs font-bold uppercase tracking-wide text-slate-500">
              กลุ่มเครือข่ายต้องสงสัย ({filteredClusters.length})
            </h3>
            <div className="space-y-2">
              {filteredClusters.map((cluster) => {
                const isSelected = cluster.clusterId === activeCluster.clusterId;
                return (
                  <button
                    key={cluster.clusterId}
                    onClick={() => setSelectedId(cluster.clusterId)}
                    className={`w-full rounded-xl border p-3.5 text-left transition ${
                      isSelected
                        ? "border-[#075B3B] bg-emerald-50/60 ring-2 ring-[#075B3B]/20"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-red-600 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                        {cluster.clusterId}
                      </span>
                      <span className="font-mono text-xs font-bold text-red-700">
                        เชื่อม {cluster.linkedAccountCount} บัญชี
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs font-bold text-slate-900">
                      {cluster.hubName}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {cluster.hubAccount} · {cluster.hubBank}
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                      <span className="font-mono font-bold text-slate-900">
                        {formatTHB(cluster.totalAmount)}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        อายัด {cluster.frozenCount}/{cluster.linkedAccountCount}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Interactive Node-Link Graph + Selected Account Panel + Table */}
          <div className="space-y-4 lg:col-span-9">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Network className="h-4 w-4 text-[#075B3B]" />
                    <h3 className="text-sm font-bold text-slate-900">
                      แผนผังเส้นทางเงินเครือข่าย {activeCluster.clusterId}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500">
                    ลากเพื่อเลื่อน (Pan) · ซูมเข้า/ออก · คลิกโหนดเพื่อไฮไลต์และดูรายละเอียดบัญชี
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    <button
                      onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                      title="ซูมออก (Zoom Out)"
                      className="rounded p-1.5 text-slate-700 hover:bg-white"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-1.5 font-mono text-[11px] font-bold text-slate-600">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
                      title="ซูมเข้า (Zoom In)"
                      className="rounded p-1.5 text-slate-700 hover:bg-white"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        setZoom(1);
                        setPan({ x: 0, y: 0 });
                        setSelectedNodeId(null);
                      }}
                      title="รีเซ็ตมุมมอง"
                      className="rounded p-1.5 text-slate-700 hover:bg-white"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    disabled={freezing || openClusterAlertIds.length === 0}
                    onClick={() => setFreezeModalOpen(true)}
                    title={
                      openClusterAlertIds.length === 0
                        ? "ไม่มีบัญชีที่รอการจำลองอายัดในเครือข่ายนี้"
                        : "จำลองอายัดบัญชีที่เหลือทั้งหมดในเครือข่ายนี้ (Demo Simulation)"
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-rose-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    จำลองอายัดทั้งเครือข่าย ({openClusterAlertIds.length})
                  </button>
                </div>
              </div>

              {/* Graph + Side Account Detail Panel */}
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
                <div
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={() => {
                    handleMouseUp();
                    setHoveredEdge(null);
                  }}
                  className={`relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50/80 p-3 select-none ${
                    selectedNode ? "xl:col-span-8" : "xl:col-span-12"
                  } ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
                >
                  {activeCluster.accounts.length > 10 && (
                    <div className="mb-2 flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-900">
                      <span className="inline-flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                        แผนผังแสดง 10 บัญชีแรกจากทั้งหมด {activeCluster.accounts.length} บัญชี
                      </span>
                      <span className="text-amber-700">ดูครบทุกบัญชีในตารางด้านล่าง</span>
                    </div>
                  )}

                  <div className="pointer-events-none absolute right-3 bottom-2 z-10 inline-flex items-center gap-1 rounded bg-white/80 px-2 py-0.5 text-[10px] text-slate-500">
                    <Move className="h-3 w-3" />
                    ลากเพื่อเลื่อนแผนผัง
                  </div>

                  {/* Interactive Hover Tooltip */}
                  {hoveredEdge && (
                    <div className="pointer-events-none absolute top-3 right-3 z-20 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-[11px] shadow-md">
                      <div className="font-bold text-slate-900">
                        {hoveredEdge.node.accountNo} ({hoveredEdge.node.accountName})
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 font-mono font-bold text-[#075B3B]">
                        {hoveredEdge.node.direction === "DEPOSIT" ? (
                          <ArrowDownLeft className="h-3.5 w-3.5 text-sky-600" />
                        ) : (
                          <ArrowUpRight className="h-3.5 w-3.5 text-red-600" />
                        )}
                        <span>
                          {hoveredEdge.node.direction === "DEPOSIT" ? "รับโอนเข้า +" : "โอนออก -"}
                          {formatTHB(hoveredEdge.node.amount)}
                        </span>
                      </div>
                    <div className="text-slate-500">
                        ช่องทาง: {hoveredEdge.node.channel || "-"} · กฎ:{" "}
                        {hoveredEdge.node.matchedRuleCodes.join(", ")}
                      </div>
                      {hoveredEdge.node.timestamp && (
                        <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                          วัน-เวลาโอน: {formatDateTime(hoveredEdge.node.timestamp)}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Risk Level & Hop Legend Bar */}
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white/90 px-3 py-1.5 text-[10px] font-semibold text-slate-600">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-bold text-slate-700">สีบัญชีตามระดับความเสี่ยง:</span>
                      {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map((lvl) => (
                        <span key={lvl} className="inline-flex items-center gap-1">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: NODE_RISK_COLORS[lvl].dot }}
                          />
                          {NODE_RISK_COLORS[lvl].label}
                        </span>
                      ))}
                    </div>
                    <span className="font-mono text-[#075B3B]">
                      {hopDepth === 1
                        ? "1 Hop: บัญชี ธ.ก.ส. ↔ Fraud Hub (ข้อมูลจำลอง)"
                        : hopDepth === 2
                          ? "2 Hops: ต้นทาง (จำลอง) → บัญชี ธ.ก.ส. → Fraud Hub"
                          : "3 Hops: ต้นทาง (จำลอง) → บัญชี ธ.ก.ส. → Fraud Hub → ปลายทางถอนเงิน (จำลอง)"}
                    </span>
                  </div>

                  {(() => {
                    const nodes = activeCluster.accounts.slice(0, 10);
                    const cashouts = activeCluster.cashoutDestinations || [];
                    const showUpstream = hopDepth >= 2;
                    const showDownstream = hopDepth >= 3 && cashouts.length > 0;
                    const W = showDownstream ? 1120 : showUpstream ? 960 : 760;
                    const H = Math.max(300, nodes.length * 52 + 44);
                    const originX = 16;
                    const baacX = showUpstream ? 240 : 16;
                    const hubX = showUpstream ? 690 : 530;
                    const hubY = H / 2;
                    const cashoutX = 910;

                    return (
                      <div
                        style={{
                          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                          transformOrigin: "center center",
                        }}
                        className="transition-transform duration-75"
                      >
                        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 400 }}>
                          <defs>
                            <marker
                              id="arrowOut"
                              viewBox="0 0 10 10"
                              refX="8"
                              refY="5"
                              markerWidth="6"
                              markerHeight="6"
                              orient="auto-start-reverse"
                            >
                              <path d="M 0 1 L 10 5 L 0 9 z" fill="#dc2626" />
                            </marker>
                            <marker
                              id="arrowIn"
                              viewBox="0 0 10 10"
                              refX="8"
                              refY="5"
                              markerWidth="6"
                              markerHeight="6"
                              orient="auto-start-reverse"
                            >
                              <path d="M 0 1 L 10 5 L 0 9 z" fill="#0284c7" />
                            </marker>
                            <marker
                              id="arrowAmber"
                              viewBox="0 0 10 10"
                              refX="8"
                              refY="5"
                              markerWidth="6"
                              markerHeight="6"
                              orient="auto-start-reverse"
                            >
                              <path d="M 0 1 L 10 5 L 0 9 z" fill="#d97706" />
                            </marker>
                          </defs>

                          {/* Hop 2: Upstream Originators -> BAAC Accounts */}
                          {showUpstream &&
                            nodes.map((node, idx) => {
                              if (!node.upstreamSource) return null;
                              const y = ((idx + 1) * H) / (nodes.length + 1);
                              const isDimmed =
                                selectedNodeId !== null && selectedNodeId !== node.alertId;
                              return (
                                <g key={`up-${node.alertId}`} opacity={isDimmed ? 0.2 : 0.9}>
                                  <line
                                    x1={originX + 168}
                                    y1={y}
                                    x2={baacX - 4}
                                    y2={y}
                                    stroke="#d97706"
                                    strokeWidth={1.6}
                                    strokeDasharray="4 3"
                                    markerEnd="url(#arrowAmber)"
                                  />
                                  <rect
                                    x={originX}
                                    y={y - 17}
                                    width={168}
                                    height={34}
                                    rx={8}
                                    fill={isDark ? "#231e14" : "#fffbeb"}
                                    stroke="#d97706"
                                    strokeWidth={1.2}
                                  />
                                  <text
                                    x={originX + 8}
                                    y={y - 2}
                                    fontSize="10"
                                    fontWeight="700"
                                    fill={isDark ? "#fde68a" : "#92400e"}
                                  >
                                    {node.upstreamSource.accountNo}
                                  </text>
                                  <text
                                    x={originX + 8}
                                    y={y + 11}
                                    fontSize="9"
                                    fill={isDark ? "#fcd34d" : "#78350f"}
                                  >
                                    ต้นทาง (จำลอง) · {node.upstreamSource.bank.split(" ")[0]}
                                  </text>
                                </g>
                              );
                            })}

                          {/* Hop 1: Directed Money-Flow Edges (BAAC Accounts <-> Fraud Hub) */}
                          {nodes.map((node, idx) => {
                            const y = ((idx + 1) * H) / (nodes.length + 1);
                            const startX = baacX + 218;
                            const endX = hubX - 6;
                            const midX = (startX + endX) / 2;
                            const isDeposit = node.direction === "DEPOSIT";
                            const path = isDeposit
                              ? `M ${endX} ${hubY} C ${midX} ${hubY}, ${midX} ${y}, ${startX} ${y}`
                              : `M ${startX} ${y} C ${midX} ${y}, ${midX} ${hubY}, ${endX} ${hubY}`;
                            const isFrozen = node.status === "FROZEN";
                            const isDimmed =
                              selectedNodeId !== null && selectedNodeId !== node.alertId;
                            const strokeColor = isFrozen
                              ? "#B45309"
                              : isDeposit
                                ? "#0284c7"
                                : "#dc2626";
                            const timeLabel = node.timestamp ? formatTimeOnly(node.timestamp) : "";

                            return (
                              <g
                                key={`edge-${node.alertId}`}
                                opacity={isDimmed ? 0.22 : 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedNodeId(
                                    selectedNodeId === node.alertId ? null : node.alertId
                                  );
                                }}
                                onMouseEnter={() => setHoveredEdge({ node, x: midX, y })}
                                onMouseLeave={() => setHoveredEdge(null)}
                                className="cursor-pointer"
                              >
                                <path
                                  d={path}
                                  fill="none"
                                  stroke="transparent"
                                  strokeWidth={14}
                                />
                                <path
                                  d={path}
                                  fill="none"
                                  stroke={isFrozen ? "#fde68a" : isDeposit ? "#bae6fd" : "#fecaca"}
                                  strokeWidth={selectedNodeId === node.alertId ? 5 : 3}
                                />
                                <path
                                  d={path}
                                  fill="none"
                                  stroke={strokeColor}
                                  strokeWidth={selectedNodeId === node.alertId ? 2.5 : 1.8}
                                  className={isFrozen ? undefined : "animate-money-flow"}
                                  strokeDasharray={isFrozen ? "4 4" : undefined}
                                  markerEnd={isDeposit ? "url(#arrowIn)" : "url(#arrowOut)"}
                                />
                                <text
                                  x={startX + 18}
                                  y={y - 6}
                                  fontSize="10.5"
                                  fontWeight="700"
                                  fill={strokeColor}
                                >
                                  {isDeposit ? "← " : "→ "}
                                  {formatTHB(node.amount)}
                                  {timeLabel ? ` · ${timeLabel}` : ""}
                                </text>
                              </g>
                            );
                          })}

                          {/* BAAC Account Nodes (Colored by Risk Level) */}
                          {nodes.map((node, idx) => {
                            const y = ((idx + 1) * H) / (nodes.length + 1);
                            const isFrozen = node.status === "FROZEN";
                            const isSelected = selectedNodeId === node.alertId;
                            const isDimmed = selectedNodeId !== null && !isSelected;
                            const riskStyle =
                              NODE_RISK_COLORS[node.riskLevel] || NODE_RISK_COLORS.HIGH;

                            return (
                              <g
                                key={node.alertId}
                                opacity={isDimmed ? 0.35 : 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedNodeId(isSelected ? null : node.alertId);
                                }}
                                onMouseEnter={() => setHoveredEdge({ node, x: baacX + 100, y })}
                                onMouseLeave={() => setHoveredEdge(null)}
                                className="cursor-pointer"
                              >
                                <rect
                                  x={baacX}
                                  y={y - 19}
                                  width={218}
                                  height={38}
                                  rx={10}
                                  fill={
                                    isDark
                                      ? isSelected
                                        ? "#123526"
                                        : riskStyle.fillDark
                                      : isSelected
                                        ? "#ecfdf5"
                                        : riskStyle.fillLight
                                  }
                                  stroke={isSelected ? "#075B3B" : riskStyle.stroke}
                                  strokeWidth={isSelected ? 2.8 : 1.8}
                                />
                                <text
                                  x={baacX + 12}
                                  y={y - 2}
                                  fontSize="11.5"
                                  fontWeight="700"
                                  fill={isDark ? "#f1f5f9" : "#0f172a"}
                                >
                                  {node.accountNo}
                                </text>
                                <text
                                  x={baacX + 12}
                                  y={y + 12}
                                  fontSize="9.5"
                                  fill={isDark ? "#94a3b8" : "#475569"}
                                >
                                  {node.accountName} · คะแนน {node.riskScore}
                                  {isFrozen ? " · อายัดแล้ว" : ""}
                                </text>
                                <circle
                                  cx={baacX + 204}
                                  cy={y}
                                  r={5.5}
                                  fill={riskStyle.dot}
                                />
                              </g>
                            );
                          })}

                          {/* Center Hub: Fraud Destination Hub */}
                          <g>
                            <rect
                              x={hubX}
                              y={hubY - 44}
                              width={205}
                              height={88}
                              rx={14}
                              fill={isDark ? "#2a1417" : "#fef2f2"}
                              stroke={isDark ? "#ef4444" : "#dc2626"}
                              strokeWidth={2.2}
                            />
                            <text
                              x={hubX + 12}
                              y={hubY - 20}
                              fontSize="10.5"
                              fontWeight="700"
                              fill={isDark ? "#fca5a5" : "#b91c1c"}
                            >
                              บัญชีปลายทางรวม (Fraud Hub)
                            </text>
                            <text
                              x={hubX + 12}
                              y={hubY - 1}
                              fontSize="12.5"
                              fontWeight="700"
                              fill={isDark ? "#f8fafc" : "#0f172a"}
                            >
                              {activeCluster.hubAccount}
                            </text>
                            <text
                              x={hubX + 12}
                              y={hubY + 15}
                              fontSize="10.5"
                              fill={isDark ? "#cbd5e1" : "#334155"}
                            >
                              {activeCluster.hubName}
                            </text>
                            <text
                              x={hubX + 12}
                              y={hubY + 30}
                              fontSize="9.5"
                              fill={isDark ? "#94a3b8" : "#64748b"}
                            >
                              {activeCluster.hubBank}
                            </text>
                          </g>

                          {/* Hop 3: Downstream Tier-2 Mule / Cash-out Destinations */}
                          {showDownstream &&
                            cashouts.map((dest, dIdx) => {
                              const destY =
                                ((dIdx + 1) * H) / (cashouts.length + 1);
                              const fromX = hubX + 205;
                              const midX = (fromX + cashoutX) / 2;
                              const path = `M ${fromX} ${hubY} C ${midX} ${hubY}, ${midX} ${destY}, ${cashoutX - 4} ${destY}`;
                              return (
                                <g key={dest.id}>
                                  <path
                                    d={path}
                                    fill="none"
                                    stroke="#0F766E"
                                    strokeWidth={2}
                                    strokeDasharray="5 3"
                                    markerEnd="url(#arrowOut)"
                                  />
                                  <rect
                                    x={cashoutX}
                                    y={destY - 28}
                                    width={196}
                                    height={56}
                                    rx={10}
                                    fill={isDark ? "#112927" : "#f0fdfa"}
                                    stroke="#0F766E"
                                    strokeWidth={1.6}
                                  />
                                  <text
                                    x={cashoutX + 10}
                                    y={destY - 10}
                                    fontSize="9.5"
                                    fontWeight="700"
                                    fill={isDark ? "#5eead4" : "#0F766E"}
                                  >
                                    3-Hop Cash-out (จำลอง)
                                  </text>
                                  <text
                                    x={cashoutX + 10}
                                    y={destY + 5}
                                    fontSize="10.5"
                                    fontWeight="700"
                                    fill={isDark ? "#f8fafc" : "#0f172a"}
                                  >
                                    {dest.accountNo}
                                  </text>
                                  <text
                                    x={cashoutX + 10}
                                    y={destY + 19}
                                    fontSize="9.5"
                                    fill={isDark ? "#cbd5e1" : "#475569"}
                                  >
                                    {formatTHB(dest.amount)} · {dest.bank}
                                  </text>
                                </g>
                              );
                            })}
                        </svg>
                      </div>
                    );
                  })()}
                </div>

                {/* Inline Account Investigation Panel */}
                {selectedNode ? (
                  <div className="flex flex-col justify-between rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 xl:col-span-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-bold tracking-wide text-[#075B3B] uppercase">
                            Account Investigation (สอบสวนบัญชี)
                          </div>
                          <div className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                            {selectedNode.accountNo}
                          </div>
                          <div className="text-xs font-semibold text-slate-700">
                            {selectedNode.accountName} · {selectedNode.branch}
                          </div>
                        </div>
                        <button
                          onClick={() => setSelectedNodeId(null)}
                          className="rounded px-1.5 py-0.5 text-xs text-slate-500 hover:bg-white"
                        >
                          ปิด
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${RISK_META[selectedNode.riskLevel].badgeClass}`}
                        >
                          {RISK_META[selectedNode.riskLevel].label} ({selectedNode.riskScore}/100)
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${STATUS_META[selectedNode.status].badgeClass}`}
                        >
                          {STATUS_META[selectedNode.status].shortLabel}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                          <div className="text-[10px] text-slate-500">ยอดเงิน</div>
                          <div className="font-mono font-bold text-slate-900">
                            {formatTHB(selectedNode.amount)}
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                          <div className="text-[10px] text-slate-500">ทิศทาง / ช่องทาง</div>
                          <div className="font-bold text-slate-800">
                            {selectedNode.direction === "DEPOSIT" ? "รับเข้า +" : "โอนออก -"} ·{" "}
                            {selectedNode.channel || "-"}
                          </div>
                        </div>
                      </div>

                      {selectedNode.upstreamSource && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-[11px]">
                          <div className="font-bold text-amber-900">เส้นทางต้นทาง (Hop 2)</div>
                          <div className="mt-0.5 font-mono text-slate-800">
                            {selectedNode.upstreamSource.accountNo} ({selectedNode.upstreamSource.bank})
                          </div>
                        </div>
                      )}

                      {selectedNode.timestamp && (
                        <div className="text-[11px] text-slate-500">
                          เวลาเกิดรายการ: {formatDateTime(selectedNode.timestamp)}
                        </div>
                      )}

                      <div>
                        <div className="mb-1 text-[11px] font-bold text-slate-600">
                          กฎที่ตรวจพบ ({selectedNode.matchedRuleCodes.length} กฎ)
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {selectedNode.matchedRuleCodes.map((c) => (
                            <span
                              key={c}
                              className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-800"
                            >
                              {c}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => onInspectAlertId(selectedNode.alertId)}
                      className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#075B3B] px-3 py-2 text-xs font-bold text-white hover:bg-[#0D8056]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      เปิดตรวจสอบเคสฉบับเต็ม (KYC &amp; Timeline)
                    </button>
                  </div>
                ) : null}
              </div>

              {/* Linked Accounts Table (20 per page with pagination) */}
              {(() => {
                const totalAccounts = activeCluster.accounts.length;
                const totalPages = Math.max(1, Math.ceil(totalAccounts / ACCOUNTS_PER_PAGE));
                const safePage = Math.min(accountPage, totalPages - 1);
                const pageAccounts = activeCluster.accounts.slice(
                  safePage * ACCOUNTS_PER_PAGE,
                  (safePage + 1) * ACCOUNTS_PER_PAGE
                );
                return (
                  <div className="mt-4">
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500">
                            <th className="px-3 py-2">บัญชี ธ.ก.ส.</th>
                            <th className="px-3 py-2">ชื่อบัญชี / สาขา</th>
                            <th className="px-3 py-2">ช่องทาง</th>
                            <th className="px-3 py-2">กฎที่เข้าข่าย</th>
                            <th className="px-3 py-2 text-right">ยอดเงิน</th>
                            <th className="px-3 py-2">ความเสี่ยง</th>
                            <th className="px-3 py-2">สถานะ</th>
                            <th className="px-3 py-2 text-right">ดูเคส</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {pageAccounts.map((acc) => {
                            const risk = RISK_META[acc.riskLevel];
                            const st = STATUS_META[acc.status];
                            const isRowSelected = selectedNodeId === acc.alertId;
                            return (
                              <tr
                                key={acc.alertId}
                                onClick={() => setSelectedNodeId(isRowSelected ? null : acc.alertId)}
                                className={`cursor-pointer transition hover:bg-emerald-50/40 ${
                                  isRowSelected ? "bg-emerald-50/70" : ""
                                }`}
                              >
                                <td className="whitespace-nowrap px-3 py-2 font-mono font-bold text-slate-900">
                                  {acc.accountNo}
                                </td>
                                <td className="px-3 py-2">
                                  <div className="font-semibold text-slate-800">{acc.accountName}</div>
                                  <div className="text-[11px] text-slate-500">{acc.branch}</div>
                                </td>
                                <td className="whitespace-nowrap px-3 py-2 text-[11px] text-slate-600">
                                  {acc.channel || "-"}
                                </td>
                                <td className="px-3 py-2">
                                  <div className="flex flex-wrap gap-1">
                                    {acc.matchedRuleCodes.map((c) => (
                                      <span
                                        key={c}
                                        className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.2 font-mono text-[10px] font-bold text-slate-700"
                                      >
                                        {c}
                                      </span>
                                    ))}
                                  </div>
                                </td>
                                <td className="whitespace-nowrap px-3 py-2 text-right font-mono font-bold text-slate-900">
                                  {formatTHB(acc.amount)}
                                </td>
                                <td className="whitespace-nowrap px-3 py-2">
                                  <span
                                    className={`rounded-full border px-2 py-0.2 font-mono text-[10px] font-bold ${risk.badgeClass}`}
                                  >
                                    {risk.label} ({acc.riskScore})
                                  </span>
                                </td>
                                <td className="whitespace-nowrap px-3 py-2">
                                  <span
                                    className={`rounded-full border px-2 py-0.2 text-[10px] font-bold ${st.badgeClass}`}
                                  >
                                    {st.shortLabel}
                                  </span>
                                </td>
                                <td className="whitespace-nowrap px-3 py-2 text-right">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onInspectAlertId(acc.alertId);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:border-[#075B3B] hover:text-[#075B3B]"
                                  >
                                    <Eye className="h-3 w-3" />
                                    ตรวจ
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {totalPages > 1 && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs text-slate-600">
                        <span className="font-mono">
                          แสดง {safePage * ACCOUNTS_PER_PAGE + 1}–
                          {Math.min((safePage + 1) * ACCOUNTS_PER_PAGE, totalAccounts)} จาก{" "}
                          <strong>{totalAccounts}</strong> บัญชี (หน้า {safePage + 1}/{totalPages})
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            disabled={safePage === 0}
                            onClick={() => setAccountPage(Math.max(0, safePage - 1))}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                          >
                            ก่อนหน้า
                          </button>
                          {Array.from({ length: totalPages }, (_, idx) => (
                            <button
                              key={idx}
                              onClick={() => setAccountPage(idx)}
                              className={`min-w-[28px] rounded-lg border px-2 py-1 font-mono font-bold transition ${
                                idx === safePage
                                  ? "border-[#075B3B] bg-[#075B3B] text-white"
                                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                              }`}
                            >
                              {idx + 1}
                            </button>
                          ))}
                          <button
                            disabled={safePage + 1 >= totalPages}
                            onClick={() => setAccountPage(Math.min(totalPages - 1, safePage + 1))}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                          >
                            ถัดไป
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      <FreezeConfirmModal
        open={freezeModalOpen}
        title={
          activeCluster
            ? `ยืนยันการอายัดทั้งเครือข่าย ${activeCluster.clusterId} (${openClusterAlertIds.length} บัญชี)`
            : "ยืนยันการอายัดทั้งเครือข่าย"
        }
        description={
          activeCluster
            ? `ปลายทางรวม ${activeCluster.hubAccount} (${activeCluster.hubName}) · ยอดรวม ${formatTHB(activeCluster.atRiskAmount ?? activeCluster.totalAmount)}`
            : ""
        }
        operatorName={operatorName}
        confirmLabel={`ยืนยันอายัด ${openClusterAlertIds.length} บัญชี`}
        busy={freezing}
        onCancel={() => setFreezeModalOpen(false)}
        onConfirm={handleConfirmBulkFreeze}
      />
    </div>
  );
}
