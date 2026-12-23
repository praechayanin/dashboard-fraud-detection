# COMPREHENSIVE FRONTEND AUDIT — BAAC Fraud & Anomaly Operations Center

**Audit Date:** 2026-12-23  
**Project Root:** `d:\dashboard fraud detection`  
**Target Application:** BAAC Fraud & Anomaly Operations Center (Mock / Interactive Banking Operations Prototype)  
**Audit Mode:** Read-only (zero application source files modified during audit)

---

## 1. Executive Summary

The **BAAC Fraud & Anomaly Operations Center** is a well-crafted, domain-authentic **Mock / Interactive Prototype** built with Next.js 15, React 19, TypeScript, and Tailwind CSS v4 backed by an Express 5 in-memory mock API with real-time Server-Sent Events (SSE). It covers 6 operational views (`Executive KPI`, `Alert Queue`, `Transaction Monitoring`, `Link Analysis`, `Detection Rules & Model`, `Reports`) plus a 4-tab `AlertDetailDrawer` investigation panel.

All 6 SSR routes and 9 API endpoints respond `200 OK` (11–106 ms locally) and `tsc --noEmit` passes with **0 errors**. Visually, the BAAC Emerald & Gold identity, Thai Sarabun typography, tabular numerals, and Light/Dark modes (with Liquid Blob View Transition) are strong.

However, before graduating from a **Mock Prototype** to a **Production Banking Release**, the audit identified **critical accessibility gaps (WCAG 2.2 AA)**, **high CSS specificity fragility (87 `!important` overrides)**, **missing React error boundaries & fetch cancellation**, **oversized monolithic view components (689–1,187 lines each)**, and **zero automated tests**.

- **Evaluated Weighted Score:** **72.0 / 90.0** (10 points in Web Performance lab metrics marked **Not Evaluated** due to lack of Lighthouse/browser profiler automation)
- **Evaluated Coverage:** **90% of weighted rubric** (Source, SSR/API runtime, TypeScript, static a11y/CSS/security, and user-provided desktop screenshots/videos reviewed; automated multi-viewport Playwright/Lighthouse/cross-browser runs were not executed)
- **Verdict:** **Ready for Internal Demo / Stakeholder Presentation (Mock Prototype)** · **Not Ready for Production Release** until P0/P1 accessibility, resilience, and architecture findings are resolved.

---

## 2. Project Overview

| Dimension | Finding (Verified from Repository) |
|---|---|
| **Framework & Runtime** | Next.js `15.3.3` (App Router), React `19.1.0`, TypeScript `5.8.3` (`web/package.json`) |
| **Styling Strategy** | Tailwind CSS v4 (`@tailwindcss/postcss ^4.1.8`) + custom aesthetic & dark-mode layer in `web/src/app/globals.css` (561 lines) |
| **Icons & Utilities** | `lucide-react ^0.511.0`, `html-to-image` (full-page PNG capture), Web Audio API chime (`web/src/lib/sound.ts`) |
| **Mock Backend** | Express `5.1.0` + `cors` (`api/src/server.js`), in-memory `AlertStore` (`MAX_STORED_ALERTS = 500`), `TelemetryStore`, SSE `/api/alerts/stream` |
| **Typography** | Google Font `Sarabun` (`web/src/app/layout.tsx`) across Thai, English, and `tabular-nums` financial data |
| **Target Audience** | BAAC Fraud Analysts, Senior Risk Managers / Team Leads, Network Investigators, Data/Model Engineers, Executives |
| **Business Objective** | Real-time triage of suspicious mule/anomaly accounts (12 rules `#1`–`#12`), link analysis, rule governance/HITL feedback, and executive KPI reporting |
| **Project Constraints** | Explicitly a **Mock / Interactive Prototype** (in-memory 500-alert cap, no production CBS/DB, Thai Sarabun required everywhere, 12 core rules `#1`–`#12` preserved) |

### Component & Route Inventory
- **Routes:** Single App Router route `/` (`web/src/app/page.tsx`) with SSR-aware `?tab=EXECUTIVE|QUEUE|TRANSACTIONS|NETWORK|RULES|REPORTS` query persistence.
- **Core Components (13):** `FraudDashboard.tsx` (1,168 L), `NetworkAnalysisView.tsx` (1,187 L), `ExecutiveKpiView.tsx` (976 L), `RuleManagementView.tsx` (895 L), `AlertQueueTable.tsx` (847 L), `AlertDetailDrawer.tsx` (689 L), `DashboardHeader.tsx` (596 L), `TransactionMonitoringView.tsx` (511 L), `TrafficFunnelPanel.tsx` (461 L), `FraudReportsView.tsx` (383 L), `KpiAndRuleFilterStrip.tsx` (204 L), `SegmentedControl.tsx` (100 L), `KeyboardShortcutsModal.tsx` (58 L).
- **Missing Next.js Special Files:** `error.tsx` (False), `loading.tsx` (False), `not-found.tsx` (False).
- **Automated Tests:** None (`web/package.json` and `api/package.json` have no test runner or test files).

---

## 3. Audit Scope

- Full static source audit across `web/src/**`, `web/next.config.ts`, `api/src/**`, and `INTEGRATION.md`.
- Live HTTP verification of all 6 SSR tab URLs on `http://localhost:3000` and all 9 REST API endpoints on `http://localhost:4000`.
- TypeScript compiler verification (`npx tsc --noEmit`).
- Visual & interaction review based on captured session screenshots and screen recordings across Light Mode, Dark Mode, Focus Mode, Alert Queue, Link Analysis, Executive KPI, Rules, and Transaction Monitoring.

---

## 4. Testing Environment

- **OS:** Windows (PowerShell 5.1)
- **Node.js / Next.js:** Next.js 15.5.31 dev server on `http://localhost:3000`, Express 5 API on `http://localhost:4000`
- **Browser Automation Status:** Chrome Remote Debugging (`DevToolsActivePort`) was unavailable, and `chrome.exe --headless=new --screenshot` timed out because the persistent SSE (`EventSource`) stream prevented network idle.

---

## 5. Tested Pages and Routes

| Route / Endpoint | HTTP Status | Measured Response Time | Notes |
|---|---:|---:|---|
| `GET http://localhost:3000` | `200 OK` | `106 ms` | Default tab (`QUEUE`) |
| `GET http://localhost:3000/?tab=EXECUTIVE` | `200 OK` | `63 ms` | SSR `initialTab="EXECUTIVE"` |
| `GET http://localhost:3000/?tab=TRANSACTIONS` | `200 OK` | `61 ms` | SSR `initialTab="TRANSACTIONS"` |
| `GET http://localhost:3000/?tab=NETWORK` | `200 OK` | `47 ms` | SSR `initialTab="NETWORK"` |
| `GET http://localhost:3000/?tab=RULES` | `200 OK` | `50 ms` | SSR `initialTab="RULES"` |
| `GET http://localhost:3000/?tab=REPORTS` | `200 OK` | `49 ms` | SSR `initialTab="REPORTS"` |
| `GET /api/health`, `/meta`, `/summary`, `/telemetry`, `/alerts`, `/network`, `/executive`, `/rules`, `/feedback` | `200 OK` (9/9) | `11–94 ms` | All live JSON contracts healthy |

---

## 6. Tested Viewports

| Viewport | Status | Evidence Source |
|---|---|---|
| `1920 × 1080` / `1440 × 900` Desktop | **Verified** | Live desktop screenshots & recordings reviewed |
| `1024 × 768` / `1280 × 800` Laptop | **Partially Verified** | Static responsive breakpoint audit (`sm:`/`md:`/`lg:`/`xl:`) |
| `320 × 568`, `375 × 812`, `390 × 844`, `430 × 932`, `768 × 1024`, `2560 × 1440` | **Not Verified in Live Browser** | Headless Chrome blocked by open SSE connection; code-only responsive review performed |
| 200% Zoom, Touch Emulation, Slow 3G, Firefox/WebKit | **Not Evaluated** | Requires Playwright / real multi-browser harness |

---

## 7. Audit Coverage

- **Evaluated (90% of rubric weight):** Visual Design, Typography & Spacing, UX & Navigation, Responsive Design (code + desktop visual), Accessibility (static WCAG 2.2 AA audit), Functional Correctness, Code Quality & Architecture, Design System Consistency, Motion & Interaction, SEO & Reliability.
- **Not Evaluated (10% of rubric weight):** Web Performance lab metrics (LCP, INP, CLS, FCP, TBT, Lighthouse trace, heap profiling).

---

## 8. Overall Quality Score

**Evaluated Score: `72.0 / 90.0` (80.0% across evaluated categories)**  
*(Performance 10 pts marked **Not Evaluated** — not fabricated or assumed)*

---

## 9. Category Score Breakdown

| Category | Max | Score | Summary of Deductions |
|---|---:|---:|---|
| Visual Design | 15 | **13.5** | Strong BAAC identity, 3D cards & dark mode; minor visual density on header bar at laptop widths. |
| Typography and Spacing | 10 | **8.5** | Crisp Sarabun + `tabular-nums`; some `text-[10px]`/`text-[9px]` micro-labels reduce Thai tone-mark legibility. |
| UX and Navigation | 10 | **8.5** | Smooth 6-tab flow, SSR `?tab=` persistence, sliding `SegmentedControl`, 12/30/All pagination; no breadcrumbs or skip-link. |
| Responsive Design | 10 | **7.5** | Tables use `overflow-x-auto` and grids collapse cleanly; mobile `< 430px` not verified in live browser and `min-w-[1020px]` tables require heavy horizontal scrolling on phones. |
| Accessibility (WCAG 2.2 AA) | 10 | **4.5** | Missing `role="dialog"`/`aria-modal`/focus-trap on modals/drawer, missing `aria-live` on toasts/SSE, 21 `outline-none` usages without consistent `focus-visible`, no skip link. |
| Functional Correctness | 10 | **9.0** | All buttons wired to real state/API; minor fetch race-condition risk on rapid filter changes without `AbortController`. |
| Performance | 10 | **Not Evaluated** | Lab CWV (LCP/INP/CLS/TBT) & bundle profiler not run in browser. |
| Code Quality & Architecture | 10 | **6.5** | `tsc` 0 errors, clean types; 6 components exceed 680–1,187 lines, dead `showMockBanner` state, zero automated tests, no `error.tsx`. |
| Design System Consistency | 5 | **3.0** | 87 `!important` overrides in `globals.css` instead of semantic CSS variables / Tailwind `dark:` tokens. |
| Motion and Interaction | 5 | **4.5** | Silky `SegmentedControl`, Liquid Blob View Transition, `prefers-reduced-motion` + manual toggle; `button:active` global scale may affect non-button-like controls. |
| SEO and Reliability | 5 | **3.5** | Appropriate internal app metadata; lacks React Error Boundary (`error.tsx`), request timeouts, and SSE disconnect resync. |
| **Total (Evaluated)** | **90** | **72.0** | **Performance (10 pts) excluded as Not Evaluated** |

---

## 10. Critical Findings (P0)

*No P0 production blockers observed for the current Mock Prototype scope (all 6 tabs and 9 API endpoints load `200 OK` with 0 TypeScript errors).*

---

## 11. High-Priority Findings (P1)

### [P1] FE-001 — Missing Dialog Semantics, Focus Trap, and Focus Restoration on Drawer & Modals

- **Category:** Accessibility (WCAG 2.2 AA — 2.1.2, 2.4.3, 4.1.2)
- **Location:** Case Investigation Drawer & Keyboard Shortcuts Modal
- **Viewport:** All viewports
- **File:** `web/src/components/AlertDetailDrawer.tsx:88`, `web/src/components/KeyboardShortcutsModal.tsx:26`
- **Evidence:** Static search for `role="dialog"` and `aria-modal` returned **0 matches** across `web/src/**/*.tsx`.
- **Observed behavior:** Both overlays render plain `<div>` backdrops with `Escape` listeners, without `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trapping, or returning focus to the triggering row/button on close.
- **Expected behavior:** Screen readers announce a modal dialog; `Tab` cycles inside the dialog; closing restores focus to the opener.
- **Steps to reproduce:** Open any alert row to launch `AlertDetailDrawer` or press `?` for `KeyboardShortcutsModal`, then press `Tab` repeatedly.
- **User impact:** Keyboard and screen-reader operators can tab behind the backdrop into obscured table rows.
- **Root cause:** Overlays were implemented with raw `<div>` elements instead of accessible dialog primitives.
- **Recommended fix:** Add `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trap, and previous-element focus restoration.
- **Estimated effort:** 2–4 hours
- **Acceptance criteria:** `Tab`/`Shift+Tab` stays inside open drawer/modal; `Esc` closes and restores focus; automated axe check reports 0 dialog violations.
- **Confidence:** High (verified directly in source)

### [P1] FE-002 — Missing Live Region Announcements (`aria-live`) & Widespread `outline-none` Without `focus-visible`

- **Category:** Accessibility (WCAG 2.2 AA — 2.4.7, 4.1.3)
- **Location:** Global Toast Notifications, SSE Feed, Inputs/Selects
- **Viewport:** All viewports
- **File:** `web/src/components/FraudDashboard.tsx:936-945`, `web/src/components/AlertQueueTable.tsx`, `web/src/components/DashboardHeader.tsx`
- **Evidence:** Static scan found **0** `aria-live` / `focus-visible` usages and **21** `outline-none` usages across 8 components.
- **Observed behavior:** Toast feedback (`toastMsg`) is rendered in a plain `<div>` without `role="status"` or `aria-live="polite"`. Several `<select>` and `<input>` elements strip focus outlines via `outline-none` without a high-contrast `focus-visible` ring.
- **Expected behavior:** Status toasts are announced politely to assistive tech; every interactive element has a clear ≥ 3:1 `focus-visible` indicator.
- **Steps to reproduce:** Trigger any toast (e.g., claim alert) with a screen reader, or press `Tab` across filter dropdowns.
- **User impact:** Keyboard-only operators lose track of focus; screen-reader users miss triage confirmation messages.
- **Root cause:** Focus styling relied on `focus:border-*` rather than `focus-visible:ring-2`, and toast lacked ARIA live attributes.
- **Recommended fix:** Add `role="status" aria-live="polite"` on toast container, add a global `:focus-visible` ring in `globals.css`, and add a "Skip to main content" link.
- **Estimated effort:** 2 hours
- **Acceptance criteria:** Every focusable control displays a visible ring on keyboard navigation; toasts carry `role="status" aria-live="polite"`.
- **Confidence:** High

### [P1] FE-003 — Missing React Error Boundary (`error.tsx`) and Fetch Cancellation (`AbortController`)

- **Category:** Frontend Reliability & Functional Correctness
- **Location:** App Router Root & API Data Fetchers
- **Viewport:** All viewports
- **File:** `web/src/app/` (missing `error.tsx`), `web/src/lib/api.ts`, `web/src/components/ExecutiveKpiView.tsx`, `web/src/components/TransactionMonitoringView.tsx`
- **Evidence:** `Test-Path web/src/app/error.tsx` returned `False`. `web/src/lib/api.ts` contains no `AbortSignal` / timeout support.
- **Observed behavior:** Any uncaught render exception crashes the entire dashboard to Next.js's default error screen; rapid date/filter switching can allow slower earlier fetches to resolve after newer ones and overwrite state.
- **Expected behavior:** Graceful Thai recovery UI with a "ลองใหม่" button on crash; stale in-flight requests aborted on dependency change.
- **Steps to reproduce:** Rapidly toggle date filters under throttled network conditions, or throw an error inside a child tab.
- **User impact:** Operators may see stale numbers after rapid filtering or lose their active workspace on an unexpected data shape.
- **Root cause:** No Next.js App Router `error.tsx` boundary and no `signal` parameter passed to `fetch()`.
- **Recommended fix:** Add `web/src/app/error.tsx` and pass `AbortController` signals + request timeout in `web/src/lib/api.ts`.
- **Estimated effort:** 3 hours
- **Acceptance criteria:** Uncaught errors render branded Thai fallback with reset; aborting stale requests prevents out-of-order state updates.
- **Confidence:** High

---

## 12. Medium-Priority Findings (P2)

### [P2] FE-004 — 87 `!important` Overrides in `globals.css` Create Fragile Theme Architecture

- **Category:** Design System & CSS Maintainability
- **Location:** Global Stylesheet (Light Isomorphic 3D & Dark Mode Layers)
- **Viewport:** All viewports
- **File:** `web/src/app/globals.css:54-428`
- **Evidence:** Automated count found **87** `!important` declarations in `web/src/app/globals.css`.
- **Observed behavior:** Dark mode and 3D glass surfaces override Tailwind utility classes (`.bg-white`, `.bg-slate-50`, `.text-slate-900`) globally with `!important`.
- **Expected behavior:** Components consume semantic CSS custom properties (`--surface`, `--surface-muted`, `--text-primary`, `--border-subtle`) so Light/Dark themes require zero `!important` hacks.
- **Steps to reproduce:** Add a new Tailwind color class (e.g., `bg-cyan-50`) to any component and toggle Dark Mode — it will appear bright white until manually patched in `globals.css`.
- **User impact:** Future UI additions risk broken Dark Mode contrast and unexpected visual regressions.
- **Root cause:** Rapid iterative styling applied at the global CSS layer to avoid refactoring JSX across 13 components.
- **Recommended fix:** Gradually migrate components to semantic CSS variable utility classes (`bg-[var(--baac-surface)]`) and remove `!important` overrides.
- **Estimated effort:** 1–2 days
- **Acceptance criteria:** `!important` count in `globals.css` reduced below 5; new components automatically adapt to Light and Dark themes.
- **Confidence:** High

### [P2] FE-005 — Oversized Monolithic View Components (689–1,187 Lines) & Zero Automated Tests

- **Category:** Code Quality & Component Architecture
- **Location:** Main Dashboard Views
- **Viewport:** N/A (Engineering)
- **File:** `web/src/components/NetworkAnalysisView.tsx` (1,187 L), `web/src/components/FraudDashboard.tsx` (1,168 L), `web/src/components/ExecutiveKpiView.tsx` (976 L), `web/src/components/RuleManagementView.tsx` (895 L), `web/src/components/AlertQueueTable.tsx` (847 L), `web/src/components/AlertDetailDrawer.tsx` (689 L)
- **Evidence:** Line count audit across `web/src/components/`; no test script in `web/package.json`.
- **Observed behavior:** State orchestration, SSE handling, CSV export, chart rendering, and table rendering are tightly coupled in large files; regressions rely entirely on manual visual testing.
- **Expected behavior:** View components stay under ~350–400 lines with extracted chart/export hooks (`useAlertStream`, `exportToCsv`) and core unit/E2E tests.
- **Steps to reproduce:** Inspect file line counts in `web/src/components/`.
- **User impact:** Higher bug risk during future production integration (e.g., swapping Mock API for Kafka/CBS APIs).
- **Root cause:** Rapid prototype iteration adding features directly into existing views.
- **Recommended fix:** Extract shared `exportToCsv()` helper (currently duplicated across 4 components), extract `useAlertStream()` hook, and add Vitest + Playwright smoke tests.
- **Estimated effort:** 2–3 days
- **Acceptance criteria:** CSV export unified in 1 utility; core components < 450 lines; CI runs `tsc` + smoke tests.
- **Confidence:** High

### [P2] FE-006 — Sub-11px Thai Micro-Typography (`text-[9px]` / `text-[10px]`) Risks Tone-Mark Clipping

- **Category:** Typography (Thai Script Legibility)
- **Location:** Badges, Chart Axis Labels, SLA Pills, Table Sub-labels
- **Viewport:** 1366×768 and smaller
- **File:** `web/src/components/AlertQueueTable.tsx`, `web/src/components/TrafficFunnelPanel.tsx`, `web/src/components/ExecutiveKpiView.tsx`, `web/src/components/RuleManagementView.tsx`
- **Evidence:** Multiple badges use `text-[9px]` and `text-[10px]` with `py-0.2` / `leading-none`.
- **Observed behavior:** Thai upper vowels and tone marks (ไม้เอก/ไม้โท + สระอี/อือ) sit very close to badge top borders at 9–10px.
- **Expected behavior:** Minimum `11px` (`text-[11px]`) with `leading-snug` for Thai badges and labels so diacritics never clip.
- **Steps to reproduce:** Inspect Thai badges with stacked tone marks (e.g., `จุดสูงสุด`, `วันนี้`, `เกิน SLA`) at 100% and 200% zoom.
- **User impact:** Reduced scannability during 8-hour monitoring shifts.
- **Root cause:** Compact density styling used aggressive sub-11px sizes.
- **Recommended fix:** Establish `11px` floor for Thai UI text and `line-height: 1.35` on badges.
- **Estimated effort:** 2 hours
- **Acceptance criteria:** Zero `text-[9px]` Thai labels; no clipped Thai diacritics at 100% or 200% zoom.
- **Confidence:** Medium-High (code + desktop screenshot verified; 200% zoom not tested)

---

## 13. Low-Priority Findings (P3)

### [P3] FE-007 — Unused Dead Code Remaining After Removing Prototype Banner

- **Category:** Code Hygiene
- **Location:** `FraudDashboard.tsx`
- **Viewport:** N/A
- **File:** `web/src/components/FraudDashboard.tsx:118` (and unused icon imports `FlaskConical`, `Info`, `X`)
- **Evidence:** `Select-String` confirmed `const [showMockBanner, setShowMockBanner] = useState(true);` on line 118 with zero JSX references.
- **Observed behavior:** Unused state variable remains in component memory.
- **Expected behavior:** Dead state and unused imports removed.
- **Recommended fix:** Delete `showMockBanner` state and unused icon imports.
- **Estimated effort:** 5 minutes
- **Acceptance criteria:** Zero unused state/imports in `FraudDashboard.tsx`.
- **Confidence:** High

### [P3] FE-008 — Duplicated CSV Export Logic Across 4 Components

- **Category:** Maintainability
- **Location:** `FraudDashboard.tsx`, `NetworkAnalysisView.tsx`, `ExecutiveKpiView.tsx`, `TransactionMonitoringView.tsx`, `FraudReportsView.tsx`
- **Viewport:** N/A
- **File:** 5 components implement identical `\uFEFF` + Blob + `URL.createObjectURL` download code.
- **Recommended fix:** Extract `downloadCsv(filename, headers, rows)` into `web/src/lib/export.ts`.
- **Estimated effort:** 30 minutes
- **Confidence:** High

---

## 14. Visual Design Review

- **Strengths:** Strong BAAC brand personality (`#075B3B` Emerald + Gold accents), cohesive BAAC Isomorphic 3D Light Mode and Deep Emerald Dark Mode, crisp tabular financial numbers, clear visual hierarchy with Alert Queue as the centerpiece, and clean SVG charts with explicit X/Y axes.
- **Subjective Director Notes (Optional):**
  - On 1366px laptop screens, Row 1 of `DashboardHeader` holds 8–9 controls; grouping `พักฟีด` and `บันทึกหน้าจอ` visually or collapsing secondary labels earlier (`2xl:inline`) would give the search bar more breathing room.
  - Table `min-w-[1020px]` works well on desktop/landscape tablets, but mobile (< 640px) would benefit from a stacked card view if mobile usage is ever required.

---

## 15. UX Review

- **Strengths:** Thoughtful operator ergonomics — Pause Feed (`P`) + pending banner prevents table-jump misclicks; 12/30/All pagination with numbered pages across Queue & Transaction Monitoring; silky sliding `SegmentedControl`; SSR `?tab=` persistence eliminates F5 tab jump; pre-paint script eliminates Dark Mode F5 flash; Role-based freeze/rule guards (`Senior Risk Manager` vs `Analyst`).
- **Friction Points:** No undo toast after 1-click triage in Alert Queue (operator must open Drawer or click another status button to revert); `FraudReportsView` date filter updates `kpi` but still calls `fetchRulesWithStats("ALL")` instead of filtering rules by date range (`web/src/components/FraudReportsView.tsx:48`).

---

## 16. Accessibility Review

- **Passed / Present:** `<html lang="th">`, `<header>`, `<nav aria-label="เมนูหลัก">`, `<main>`, `aria-label` on icon buttons and date inputs, `prefers-reduced-motion` + manual Reduce Motion toggle.
- **Gaps (WCAG 2.2 AA):** No `role="dialog"` / `aria-modal` / focus trap (FE-001), no `aria-live` on toasts/SSE updates (FE-002), no Skip Navigation link, 21 `outline-none` usages needing `focus-visible` rings, and color contrast in Dark Mode translucent badges should be verified with an automated contrast checker.

---

## 17. Performance Measurements

- **Measured (Server/API Local TTFB):** Next.js SSR pages `47–106 ms`; Express Mock API `11–94 ms`.
- **Not Evaluated:** Lighthouse LCP, INP, CLS, FCP, TBT, JS/CSS bundle treemap, and memory leak profiling over multi-hour SSE sessions (requires browser performance trace).
- **Code-Level Observation:** `FraudDashboard.tsx` fires `fetchSummary` + `fetchAlerts` on every SSE `alert:new` event (every 5 seconds). At production alert volumes (> 5 alerts/sec), this would cause request storms — debouncing/throttling summary refreshes (e.g., max once per 2–3s) is recommended before production.

---

## 18. Engineering Review

- **TypeScript:** `npx tsc --noEmit` exits `0` (strictly typed across `fraud.ts` and `ui.ts`).
- **Security & Reliability:** Zero `eval()` or untrusted HTML rendering (`dangerouslySetInnerHTML` is used only once in `layout.tsx` for a static hardcoded theme-init string with zero user input). No secrets exposed in frontend code. Missing `error.tsx`, `AbortController`, and SSE reconnect catch-up.
- **SEO:** Internal banking operations tool — private pages should **not** be indexed publicly (`robots: { index: false, follow: false }` can be added in `layout.tsx` metadata before production deployment).

---

## 19. Edge Case Results

- **Verified:** Empty states exist in all 6 tabs and Drawer; F5 refresh preserves both active tab (SSR `?tab=`) and Dark Mode (pre-paint `<script>`); rapid theme toggle clicks handled cleanly via `skipTransition()` + click pass-through; pagination resets on filter change.
- **Not Verified in Browser:** 200% zoom reflow, offline/network-drop recovery UI, ultra-long Thai account names (> 80 chars), multi-tab `localStorage` sync.

---

## 20. Screenshot Evidence

- Directory created: `frontend-audit/screenshots/`
- **Limitation:** Headless Chrome `--screenshot` hung due to the persistent SSE (`EventSource`) stream keeping network connections open. Visual review incorporated the live desktop Light Mode, Dark Mode, Focus Mode, Link Analysis, Rules, Transaction Monitoring, and Executive KPI screenshots/videos captured during this session.

---

## 21. Recommended Improvements

1. Add accessible dialog semantics + focus trapping to `AlertDetailDrawer` and `KeyboardShortcutsModal` (FE-001).
2. Add `role="status" aria-live="polite"` to toasts, global `:focus-visible` ring, and Skip-to-Main link (FE-002).
3. Add `web/src/app/error.tsx` Error Boundary and `AbortController` timeouts in `web/src/lib/api.ts` (FE-003).
4. Debounce SSE summary refreshes in `FraudDashboard.tsx` to prepare for high-volume production streams.
5. Refactor `globals.css` away from 87 `!important` rules toward semantic CSS variables (FE-004).

---

## 22. Quick Wins (< 30 Minutes Each)

- Remove dead `showMockBanner` state and unused icon imports in `FraudDashboard.tsx` (FE-007).
- Add `role="status" aria-live="polite"` to the toast notification div in `FraudDashboard.tsx`.
- Add `web/src/app/error.tsx` with a clean Thai retry UI.
- Add `robots: { index: false, follow: false }` to `web/src/app/layout.tsx` metadata.
- Extract shared `downloadCsv()` utility (FE-008).

---

## 23. Prioritized Remediation Roadmap

- **Immediate Fixes (Before Next Demo / Pilot):** FE-001 (Accessible Dialogs), FE-002 (`aria-live` + `focus-visible`), FE-003 (`error.tsx` + `AbortController`), FE-007 (Dead code cleanup).
- **Short-Term Improvements (1–2 Weeks):** FE-004 (Replace 87 `!important` overrides with semantic theme tokens), FE-006 (Thai 11px typography floor), SSE refresh throttling, `FraudReportsView` date-filtered rules query.
- **Long-Term Improvements (Before Production Release):** FE-005 (Decompose 900+ line components + Vitest/Playwright E2E suite), mobile card layouts for `< 640px`, real Lighthouse/CWV & cross-browser QA (Chromium, Firefox, WebKit).
- **Optional Creative Enhancements:** Keyboard navigation (`J`/`K` next/prev alert row in Queue), optional 1-click Undo button inside triage toast.

---

## 24. Untested Areas and Limitations

- **Headless Browser / Playwright Automation:** Blocked by missing Chrome Remote Debugging port and open SSE connection preventing Chrome `--screenshot` network idle.
- **Untested Viewports in Live Browser:** `320×568`, `375×812`, `390×844`, `430×932`, `768×1024`, `2560×1440`.
- **Untested Checks:** Lighthouse Core Web Vitals (LCP/INP/CLS/FCP/TBT), Firefox & Safari/WebKit rendering, 200% zoom reflow, screen reader (NVDA/VoiceOver) walkthrough, and slow 3G / offline simulation.

---

## 25. Production Readiness Verdict

| Environment | Verdict | Rationale |
|---|---|---|
| **Mock Prototype / Executive Demo** | **READY** | Complete 6-tab banking workflow, strong BAAC identity, 0 TS errors, all 15 local routes/APIs healthy. |
| **Production Banking Release** | **NOT READY (Conditional)** | Requires resolving P1 accessibility (FE-001, FE-002), reliability (`error.tsx`, `AbortController`, SSE throttling — FE-003), automated test coverage (FE-005), and live multi-viewport / Lighthouse QA. |
