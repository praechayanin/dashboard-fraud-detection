"use client";

import { useEffect, useState } from "react";
import { KeyRound, LogIn, ShieldCheck, UserCheck, X } from "lucide-react";
import type { OperatorProfile } from "@/types/ui";

const DEMO_ACCOUNTS = [
  { username: "op101", label: "OP-101 พิมพ์ชนก", role: "Senior Risk Manager" },
  { username: "op102", label: "OP-102 ธนวัฒน์", role: "Fraud Analyst" },
  { username: "op103", label: "OP-103 กมลชนก", role: "Fraud Analyst" },
  { username: "op104", label: "OP-104 ศิริศักดิ์", role: "Team Lead" },
];

interface LoginModalProps {
  open: boolean;
  currentUser: OperatorProfile | null;
  onClose: () => void;
  onLogin: (username: string, password: string) => Promise<void>;
  onLogout?: () => void;
}

export function LoginModal({
  open,
  currentUser,
  onClose,
  onLogin,
  onLogout,
}: LoginModalProps) {
  const [username, setUsername] = useState("op101");
  const [password, setPassword] = useState("baac1234");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onLogin(username.trim(), password);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "เข้าสู่ระบบไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      onClick={() => {
        if (!submitting) onClose();
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-emerald-900/20 bg-[#075B3B] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15">
              <ShieldCheck className="h-4 w-4 text-amber-300" />
            </div>
            <div>
              <h3 className="text-sm font-bold">เข้าสู่ระบบศูนย์เฝ้าระวัง (Server RBAC)</h3>
              <p className="text-[11px] text-emerald-100">
                ยืนยันตัวตนฝั่ง Server เพื่อรับ Token และตรวจสอบสิทธิ์ดำเนินการ
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="ปิดหน้าต่างเข้าสู่ระบบ"
            className="rounded-lg p-1 text-emerald-100 hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {currentUser && (
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[#075B3B]" />
                <div>
                  <div className="font-bold text-slate-900">{currentUser.name}</div>
                  <div className="text-[10px] text-slate-600">{currentUser.roleLabel}</div>
                </div>
              </div>
              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    onClose();
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                >
                  ออกจากระบบ
                </button>
              )}
            </div>
          )}

          <div>
            <div className="mb-1.5 text-[11px] font-bold text-slate-500">
              บัญชีสาธิต (รหัสผ่าน: <code className="font-mono text-slate-700">baac1234</code>)
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.username}
                  type="button"
                  onClick={() => {
                    setUsername(acc.username);
                    setPassword("baac1234");
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition ${
                    username === acc.username
                      ? "border-[#075B3B] bg-emerald-50 text-[#075B3B]"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <div className="font-bold">{acc.label}</div>
                  <div className="text-[10px] opacity-80">{acc.role}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <label htmlFor="login-username" className="block text-xs font-bold text-slate-700">
                ชื่อผู้ใช้ (Username)
              </label>
              <input
                id="login-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-[#075B3B] focus:ring-2 focus:ring-[#075B3B]/15"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-bold text-slate-700">
                รหัสผ่าน (Password)
              </label>
              <div className="relative mt-1">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-8 font-mono text-xs text-slate-900 outline-none focus:border-[#075B3B] focus:ring-2 focus:ring-[#075B3B]/15"
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#075B3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#0D8056] disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5" />
              {submitting ? "กำลังตรวจสอบ..." : "เข้าสู่ระบบ"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
