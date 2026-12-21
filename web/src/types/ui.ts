export type ThemeMode = "light" | "dark";
export type TableDensity = "compact" | "comfortable" | "spacious";
export type OperatorRole = "ANALYST" | "SENIOR_MANAGER";

export interface OperatorProfile {
  name: string;
  role: OperatorRole;
  roleLabel: string;
}

export const OPERATOR_PROFILES: OperatorProfile[] = [
  { name: "OP-101 พิมพ์ชนก", role: "SENIOR_MANAGER", roleLabel: "Senior Risk Manager" },
  { name: "OP-102 ธนวัฒน์", role: "ANALYST", roleLabel: "Fraud Analyst" },
  { name: "OP-103 กมลชนก", role: "ANALYST", roleLabel: "Fraud Analyst" },
  { name: "OP-104 ศิริศักดิ์", role: "SENIOR_MANAGER", roleLabel: "Team Lead" },
];

export interface UiPreferences {
  theme: ThemeMode;
  density: TableDensity;
  focusMode: boolean;
  reduceMotion: boolean;
  refreshIntervalSec: number; // 0 = manual/off, 8, 15, 30
}

export interface SmartNotification {
  id: string;
  alertId: string;
  title: string;
  detail: string;
  riskLevel: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  timestamp: string;
  read: boolean;
}
