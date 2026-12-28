import type { AlertStatus, RiskLevel } from "@/types/fraud";

export function formatTHB(amount: number): string {
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency: "THB",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatTimeOnly(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("th-TH", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
}

export function formatThaiDateLabel(dateKey: string): string {
  if (dateKey === "ALL") return "ทุกวัน";
  const today = getLocalDateKey(new Date());
  const yestDate = new Date();
  yestDate.setDate(yestDate.getDate() - 1);
  const yesterday = getLocalDateKey(yestDate);

  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const formatted = new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
  }).format(dt);

  if (dateKey === today) return `วันนี้ (${formatted})`;
  if (dateKey === yesterday) return `เมื่อวาน (${formatted})`;
  return formatted;
}

export function getLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatTimeAgo(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 10) return "เมื่อสักครู่";
  if (diffSec < 60) return `${diffSec} วิที่แล้ว`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} นาทีที่แล้ว`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} ชม.ที่แล้ว`;
  return `${Math.floor(diffHr / 24)} วันที่แล้ว`;
}

export const RISK_META: Record<
  RiskLevel,
  { label: string; badgeClass: string; dotClass: string; barClass: string }
> = {
  CRITICAL: {
    label: "วิกฤต",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
    dotClass: "bg-red-600",
    barClass: "bg-red-600",
  },
  HIGH: {
    label: "สูง",
    badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
    dotClass: "bg-orange-500",
    barClass: "bg-orange-500",
  },
  MEDIUM: {
    label: "ปานกลาง",
    badgeClass: "border-transparent bg-transparent px-0 font-semibold text-slate-700",
    dotClass: "bg-amber-500",
    barClass: "bg-amber-500",
  },
  LOW: {
    label: "ต่ำ",
    badgeClass: "border-transparent bg-transparent px-0 font-semibold text-slate-700",
    dotClass: "bg-sky-500",
    barClass: "bg-sky-500",
  },
};

export const STATUS_META: Record<
  AlertStatus,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  OPEN: {
    label: "รอตรวจสอบ",
    shortLabel: "รอตรวจสอบ",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
  INVESTIGATING: {
    label: "กำลังตรวจสอบ",
    shortLabel: "กำลังตรวจสอบ",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  FROZEN: {
    label: "อายัดชั่วคราว",
    shortLabel: "อายัดชั่วคราว",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
  },
  CONFIRMED_FRAUD: {
    label: "ยืนยันทุจริต",
    shortLabel: "ยืนยันทุจริต",
    badgeClass: "bg-red-100 text-red-800 border-red-300",
  },
  RESOLVED_SAFE: {
    label: "ปกติ",
    shortLabel: "ปกติ",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};

export const CHANNEL_OPTIONS = [
  "Mobile PromptPay",
  "ATM Pool",
  "Teller (CBS)",
  "A-Mobile Plus",
  "Internet Banking",
];
