"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Eye,
  Lock,
  Move,
  Network,
  RefreshCw,
  RotateCcw,
  Search,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { NetworkAccountNode, NetworkCluster, NetworkResponse } from "@/types/fraud";
import { fetchNetwork } from "@/lib/api";
import { CHANNEL_OPTIONS, formatDateTime, formatTHB, RISK_META, STATUS_META } from "@/lib/format";

interface NetworkAnalysisViewProps {
  businessDate: string;
  globalSearch?: string;
  isDark?: boolean;
  canFreeze?: boolean;
  onInspectAlertId: (alertId: string) => void;
  onFreezeCluster: (alertIds: string[], clusterId: string) => Promise<void>;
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
  onInspectAlertId,
  onFreezeCluster,
}: NetworkAnalysisViewProps) {
  const [data, setData] = useState<NetworkResponse | null>(null);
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
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>("ALL");

  // Zoom & Pan state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const [loading, setLoading] = useState(true);
  const [freezing, setFreezing] = useState(false);
  const [accountPage, setAccountPage] = useState(0);
  const ACCOUNTS_PER_PAGE = 20;

  async function load() {
    setLoading(true);
    try {
      const res = await fetchNetwork(businessDate);
      setData(res);
      if (res.clusters.length > 0) {
        setSelectedId((prev) =>
          prev && res.clusters.some((c) => c.clusterId === prev)
            ? prev
            : res.clusters[0].clusterId
        );
      } else {
        setSelectedId(null);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [businessDate]);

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
          const timeOk = matchesTimeRange(acc.timestamp, timeRange);
          const searchOk =
            hubMatch ||
            acc.accountNo.toLowerCase().includes(q) ||
            acc.accountName.toLowerCase().includes(q) ||
            acc.branch.toLowerCase().includes(q);
          return chOk && timeOk && searchOk;
        });

        return {
          ...cluster,
          accounts,
          linkedAccountCount: accounts.length,
          totalAmount: accounts.reduce((s, a) => s + a.amount, 0),
          frozenCount: accounts.filter((a) => a.status === "FROZEN").length,
          openCount: accounts.filter((a) => a.status === "OPEN").length,
        };
      })
      .filter((c) => c.accounts.length > 0);
  }, [data, networkSearch, channelFilter, timeRange]);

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

  async function handleBulkFreeze() {
    if (!activeCluster) return;
    const openIds = activeCluster.accounts
      .filter((a) => a.status !== "FROZEN" && a.status !== "RESOLVED_SAFE")
      .map((a) => a.alertId);
    if (openIds.length === 0) return;
    setFreezing(true);
    try {
      await onFreezeCluster(openIds, activeCluster.clusterId);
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
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        กำลังวิเคราะห์ความเชื่อมโยงเครือข่ายบัญชี...
      </div>
    );
  }

  const totalLinked = filteredClusters.reduce((s, c) => s + c.linkedAccountCount, 0);
  const totalAmount = filteredClusters.reduce((s, c) => s + c.totalAmount, 0);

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
          <div className="text-xs font-semibold text-slate-500">มูลค่าเงินหมุนเวียนรวมในเครือข่าย</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#075B3B]">
            {formatTHB(totalAmount)}
          </div>
          <div className="text-xs text-slate-500">รวมเฉพาะเครือข่ายที่ตรงตามตัวกรองปัจจุบัน</div>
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
        </div>

        <div className="flex items-center gap-1.5">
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
                    disabled={freezing || !canFreeze}
                    onClick={handleBulkFreeze}
                    title={
                      canFreeze
                        ? "อายัดบัญชีที่เหลือทั้งหมดในเครือข่ายนี้"
                        : "เฉพาะสิทธิ์ Senior Risk Manager / Team Lead เท่านั้น"
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-purple-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    {canFreeze
                      ? "อายัดบัญชีที่เหลือทั้งเครือข่าย"
                      : "อายัดทั้งเครือข่าย (Mgr เท่านั้น)"}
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
                      <div className="mt-0.5 text-slate-500">
                        ช่องทาง: {hoveredEdge.node.channel || "-"} · กฎ:{" "}
                        {hoveredEdge.node.matchedRuleCodes.join(", ")}
                      </div>
                    </div>
                  )}

                  {(() => {
                    const nodes = activeCluster.accounts.slice(0, 10);
                    const W = 760;
                    const H = Math.max(290, nodes.length * 46 + 40);
                    const hubX = 590;
                    const hubY = H / 2;

                    return (
                      <div
                        style={{
                          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                          transformOrigin: "center center",
                        }}
                        className="transition-transform duration-75"
                      >
                        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 380 }}>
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
                          </defs>

                          {/* Directed Money-Flow Edges */}
                          {nodes.map((node, idx) => {
                            const y = ((idx + 1) * H) / (nodes.length + 1);
                            const startX = 235;
                            const endX = hubX - 92;
                            const midX = (startX + endX) / 2;
                            const isDeposit = node.direction === "DEPOSIT";
                            const path = isDeposit
                              ? `M ${endX} ${hubY} C ${midX} ${hubY}, ${midX} ${y}, ${startX} ${y}`
                              : `M ${startX} ${y} C ${midX} ${y}, ${midX} ${hubY}, ${endX} ${hubY}`;
                            const isFrozen = node.status === "FROZEN";
                            const isDimmed =
                              selectedNodeId !== null && selectedNodeId !== node.alertId;
                            const strokeColor = isFrozen
                              ? "#9333ea"
                              : isDeposit
                                ? "#0284c7"
                                : "#dc2626";

                            return (
                              <g
                                key={`edge-${node.alertId}`}
                                opacity={isDimmed ? 0.22 : 1}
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
                                  stroke={isFrozen ? "#e9d5ff" : isDeposit ? "#bae6fd" : "#fecaca"}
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
                                  x={startX + 40}
                                  y={y - 6}
                                  fontSize="11"
                                  fontWeight="700"
                                  fill={strokeColor}
                                >
                                  {isDeposit ? "← " : "→ "}
                                  {formatTHB(node.amount)}
                                </text>
                              </g>
                            );
                          })}

                          {/* Left Nodes: BAAC Accounts */}
                          {nodes.map((node, idx) => {
                            const y = ((idx + 1) * H) / (nodes.length + 1);
                            const isFrozen = node.status === "FROZEN";
                            const isSelected = selectedNodeId === node.alertId;
                            const isDimmed = selectedNodeId !== null && !isSelected;

                            return (
                              <g
                                key={node.alertId}
                                opacity={isDimmed ? 0.35 : 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedNodeId(isSelected ? null : node.alertId);
                                }}
                                onMouseEnter={() => setHoveredEdge({ node, x: 120, y })}
                                onMouseLeave={() => setHoveredEdge(null)}
                                className="cursor-pointer"
                              >
                                <rect
                                  x={16}
                                  y={y - 18}
                                  width={218}
                                  height={36}
                                  rx={10}
                                  fill={
                                    isDark
                                      ? isSelected
                                        ? "#123526"
                                        : isFrozen
                                          ? "#261736"
                                          : "#16241E"
                                      : isSelected
                                        ? "#ecfdf5"
                                        : isFrozen
                                          ? "#faf5ff"
                                          : "#ffffff"
                                  }
                                  stroke={
                                    isSelected ? "#10b981" : isFrozen ? "#a855f7" : "#0D8056"
                                  }
                                  strokeWidth={isSelected ? 2.6 : 1.6}
                                />
                                <text
                                  x={28}
                                  y={y - 2}
                                  fontSize="12"
                                  fontWeight="700"
                                  fill={isDark ? "#f1f5f9" : "#0f172a"}
                                >
                                  {node.accountNo}
                                </text>
                                <text
                                  x={28}
                                  y={y + 12}
                                  fontSize="10"
                                  fill={isDark ? "#94a3b8" : "#475569"}
                                >
                                  {node.accountName} · {node.branch}
                                </text>
                                <circle
                                  cx={222}
                                  cy={y}
                                  r={5}
                                  fill={isFrozen ? "#9333ea" : "#dc2626"}
                                />
                              </g>
                            );
                          })}

                          {/* Right Center Hub */}
                          <g>
                            <rect
                              x={hubX - 90}
                              y={hubY - 42}
                              width={240}
                              height={84}
                              rx={14}
                              fill={isDark ? "#2a1417" : "#fef2f2"}
                              stroke={isDark ? "#ef4444" : "#dc2626"}
                              strokeWidth={2.2}
                            />
                            <text
                              x={hubX - 76}
                              y={hubY - 18}
                              fontSize="11"
                              fontWeight="700"
                              fill={isDark ? "#fca5a5" : "#b91c1c"}
                            >
                              บัญชีปลายทางรวม (Fraud Hub)
                            </text>
                            <text
                              x={hubX - 76}
                              y={hubY + 1}
                              fontSize="13"
                              fontWeight="700"
                              fill={isDark ? "#f8fafc" : "#0f172a"}
                            >
                              {activeCluster.hubAccount}
                            </text>
                            <text
                              x={hubX - 76}
                              y={hubY + 17}
                              fontSize="11"
                              fill={isDark ? "#cbd5e1" : "#334155"}
                            >
                              {activeCluster.hubName}
                            </text>
                            <text
                              x={hubX - 76}
                              y={hubY + 32}
                              fontSize="10"
                              fill={isDark ? "#94a3b8" : "#64748b"}
                            >
                              {activeCluster.hubBank}
                            </text>
                          </g>
                        </svg>
                      </div>
                    );
                  })()}
                </div>

                {/* Inline Account Detail Panel when a node is selected */}
                {selectedNode && (
                  <div className="flex flex-col justify-between rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 xl:col-span-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-bold text-[#075B3B]">
                            บัญชีที่เลือกในเครือข่าย
                          </div>
                          <div className="font-mono text-sm font-bold text-slate-900">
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
                      เปิดตรวจสอบเคสฉบับเต็ม (KYC &amp; Audit)
                    </button>
                  </div>
                )}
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
    </div>
  );
}
