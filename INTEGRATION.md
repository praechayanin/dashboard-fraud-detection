# คู่มือเชื่อมต่อข้อมูลและส่งมอบระบบ — BAAC Fraud & Anomaly Operations Center

เอกสารฉบับนี้อ้างอิงจาก Source Code จริงของทั้ง Frontend (`web/`) และ Prototype Backend API (`api/`) เพื่อให้ทีมเชื่อมฐานข้อมูล / ทีม Backend สามารถนำ Dashboard ไปต่อกับฐานข้อมูลจริงของธนาคารได้อย่างแม่นยำ

---

## 1. ขั้นตอนสลับ Frontend จากโหมดจำลอง (Mock) เป็น API จริง

โดยค่าเริ่มต้น Frontend ทำงานใน **Mock Mode** (`DATA_SOURCE = "mock"`) เพื่อนำเสนอได้ทันทีโดยไม่ต้องเปิด Backend

### ฝั่ง Frontend (`web/`)
1. คัดลอกไฟล์ `web/.env.example` เป็น `web/.env.local`
2. แก้ค่าเป็นโหมด API จริง:
   ```env
   NEXT_PUBLIC_DATA_SOURCE=api
   NEXT_PUBLIC_API_URL=http://localhost:4000
   ```
3. รีสตาร์ต Next.js (`npm --prefix web run dev` หรือ `npm --prefix web run build && npm --prefix web run start`)

> **หมายเหตุ:** หากไม่ตั้ง `NEXT_PUBLIC_DATA_SOURCE=api` หน้าเว็บจะแสดงข้อมูลจำลอง (Mock Dataset) ต่อไป เมื่อตั้งเป็น `api` แล้ว ป้ายบน Header จะเปลี่ยนเป็น `API Connected` / `API Offline` และทั้ง 6 หน้า (รวม Reports & Audit) จะดึงข้อมูลผ่าน `web/src/services/fraudApi.ts` จาก API จริงทั้งหมด

### ฝั่ง Backend (`api/`) — แยกโหมดใช้งานจริงออกจากโหมดสาธิต
- **โหมดใช้งานจริง (ค่าเริ่มต้น):** รัน `npm --prefix api run dev` หรือ `npm --prefix api run start`
  - **Simulator ถูกปิดไว้เป็นค่าเริ่มต้น** (`simulatorEnabled = false`)
  - **ไม่สร้าง Seed Alerts อัตโนมัติ** และกรองข้อมูลที่มี `isDemo: true` หรือ `metadata.dataOrigin = "DEMO_SEED" | "DEMO_SIMULATOR"` ออกเพื่อไม่ให้ปะปนกับข้อมูลจริง
  - การเรียก `POST /api/simulator/toggle` (เปิด) หรือ `POST /api/simulator/trigger` จะถูกปฏิเสธด้วย **HTTP 403**
- **โหมดสาธิต (Demo Only):** ตั้ง Environment Variable `DEMO_MODE=true` (หรือแยกตั้ง `ENABLE_DEMO_SEED=true` / `ENABLE_DEMO_SIMULATOR=true`) เฉพาะสภาพแวดล้อมสำหรับนำเสนอเท่านั้น

---

## 2. รายการ API Endpoint ทั้งหมด (ตรงกับ `api/src/server.js`)

Base URL เริ่มต้น: `http://localhost:4000` · Content-Type: `application/json`

| Method | Path | หน้าที่ | สถานะ Auth ปัจจุบัน | สิทธิ์ที่ต้องบังคับก่อน Production |
|---|---|---|---|---|
| `GET` | `/api/health` | ตรวจสถานะ Service, จำนวนกฎ, จำนวนเคส, โหมด Demo | ไม่บังคับ | Public / Internal Healthcheck |
| `GET` | `/api/meta` | รายการกฎ (`#1`–`#12`), Modules, Channels, Risk Levels, Statuses | ⚠️ ยังไม่บังคับ | `ANALYST` + `SENIOR_MANAGER` |
| `GET` | `/api/summary` | สรุป KPI ภาพรวม (`?businessDate=YYYY-MM-DD\|ALL`) | ⚠️ ยังไม่บังคับ | `ANALYST` + `SENIOR_MANAGER` |
| `GET` | `/api/telemetry` | ปริมาณธุรกรรมรายชั่วโมงและ Funnel (`?businessDate=`) | ⚠️ ยังไม่บังคับ | `ANALYST` + `SENIOR_MANAGER` |
| `POST` | `/api/telemetry/hourly` | รับสถิติปริมาณธุรกรรม 24 ชม. จาก Data Pipeline | ⚠️ ยังไม่บังคับ | **API Key (`X-API-Key`) / mTLS** |
| `GET` | `/api/alerts` | ดึงคิวแจ้งเตือน (Filter, Search, Sort, Pagination `limit <= 200`) | ⚠️ ยังไม่บังคับ | `ANALYST` + `SENIOR_MANAGER` |
| `GET` | `/api/alerts/:id` | รายละเอียดเคสเดี่ยว, KYC, ประวัติ 30 วัน, Audit Log | ⚠️ ยังไม่บังคับ | `ANALYST` + `SENIOR_MANAGER` |
| `GET` | `/api/alerts/stream` | Real-time Stream (Server-Sent Events: `connected`, `alert:new`, `alert:updated`, `simulator:status`) | ⚠️ ยังไม่บังคับ | `ANALYST` + `SENIOR_MANAGER` |
| `POST` | `/api/alerts/:id/claim` | รับเคส / มอบหมายผู้รับผิดชอบ | ⚠️ ยังไม่บังคับ | `ANALYST` + `SENIOR_MANAGER` |
| `PATCH` | `/api/alerts/:id/status` | เปลี่ยนสถานะเคส + บันทึก Analyst Note + Audit Trail | ⚠️ ยังไม่บังคับ | `ANALYST` (ตรวจ/ปกติ/ยืนยันทุจริต) · **`SENIOR_MANAGER` เท่านั้นสำหรับ `FROZEN`** |
| `GET` | `/api/executive` | KPI ผู้บริหาร, แนวโน้มรายวัน, อันดับสาขา, ผลงานเจ้าหน้าที่ (`?startDate=&endDate=`) | ⚠️ ยังไม่บังคับ | `ANALYST` + `SENIOR_MANAGER` |
| `GET` | `/api/network` | วิเคราะห์เครือข่ายบัญชีม้า (Fraud Hub Clusters) (`?businessDate=`) | ⚠️ ยังไม่บังคับ | `ANALYST` + `SENIOR_MANAGER` |
| `GET` | `/api/rules` | รายการกฎพร้อมสถิติ TP/FP, `modelMeta`, และประวัติการแก้ไข (`?businessDate=`) | ⚠️ ยังไม่บังคับ | `ANALYST` + `SENIOR_MANAGER` |
| `POST` | `/api/rules` | เพิ่มหรือลงทะเบียนกฎตรวจจับใหม่ | ⚠️ ยังไม่บังคับ | **`SENIOR_MANAGER` เท่านั้น** |
| `PATCH` | `/api/rules/:code` | เปิด/ปิดกฎ หรือปรับค่า `thresholdValue` / `weight` | ⚠️ ยังไม่บังคับ | **`SENIOR_MANAGER` เท่านั้น** |
| `POST` | `/api/rules/:code/backtest` | ทดสอบผลกระทบ Before/After ของการปรับกฎ | ⚠️ ยังไม่บังคับ | **`SENIOR_MANAGER` เท่านั้น** |
| `POST` | `/api/rules/history/:historyId/restore` | ย้อนเวอร์ชันกฎกลับไปค่าก่อนหน้า | ⚠️ ยังไม่บังคับ | **`SENIOR_MANAGER` เท่านั้น** |
| `GET` | `/api/feedback` | ส่งออกผลคัดกรอง Human-in-the-Loop (TP/FP) สำหรับเทรนโมเดล | ⚠️ ยังไม่บังคับ | `SENIOR_MANAGER` / ML Pipeline |
| `POST` | `/api/ingest` | นำเข้าเคสแจ้งเตือนที่คัดกรองแล้ว (1 รายการ หรือ `records[]`) | ⚠️ ยังไม่บังคับ | **API Key (`X-API-Key`) / mTLS** |
| `POST` | `/api/transactions/evaluate` | ส่งธุรกรรมดิบให้ Rule Engine ประมวลผล (`transactions[]`) | ⚠️ ยังไม่บังคับ | **API Key (`X-API-Key`) / mTLS** |
| `GET` | `/api/simulator/status` | ดูสถานะตัวจำลอง (`enabled`, `allowed`, `demoSeedEnabled`) | ⚠️ ยังไม่บังคับ | ปิดใน Production |
| `POST` | `/api/simulator/toggle` | เปิด/ปิดตัวจำลอง (คืน 403 หากไม่เปิด `DEMO_MODE=true`) | ⚠️ ยังไม่บังคับ | ปิดใน Production (`DEMO_MODE=false`) |
| `POST` | `/api/simulator/trigger` | จำลองเคสใหม่ 1 รายการ (คืน 403 หากไม่เปิด `DEMO_MODE=true`) | ⚠️ ยังไม่บังคับ | ปิดใน Production (`DEMO_MODE=false`) |

---

## 3. โครงสร้างข้อมูล (Data Contract) และตัวอย่าง Request / Response

อ้างอิง TypeScript Interface ใน `web/src/types/fraud.ts`:
- `AlertStatus`: `"OPEN" | "INVESTIGATING" | "FROZEN" | "RESOLVED_SAFE" | "CONFIRMED_FRAUD"`
- `RiskLevel`: `"CRITICAL" | "HIGH" | "MEDIUM" | "LOW"`
- `Direction`: `"DEPOSIT" | "WITHDRAW"`
- `HumanLabel`: `"PENDING" | "TRUE_POSITIVE" | "FALSE_POSITIVE"`
- `businessDate`: `string` รูปแบบ `YYYY-MM-DD` · `timestamp` / `updatedAt`: ISO-8601 string

### 3.1 นำเข้าเคสแจ้งเตือน (`POST /api/ingest`)
**Request:**
```json
{
  "records": [
    {
      "id": "BAAC-20261226-0001",
      "txId": "TX-8841029",
      "businessDate": "2026-12-26",
      "timestamp": "2026-12-26T09:15:30+07:00",
      "accountNo": "020-3-84921-5",
      "accountName": "สมชาย ใจดี",
      "accountType": "ออมทรัพย์ทวีโชค",
      "accountAgeDays": 420,
      "branch": "สาขาขอนแก่น",
      "province": "ขอนแก่น",
      "counterpartyAccount": "401-2-99102-8",
      "counterpartyBank": "ธนาคารกสิกรไทย (KBANK)",
      "counterpartyName": "วิชัย มั่งมี",
      "direction": "WITHDRAW",
      "amount": 54400,
      "txCountInWindow": 16,
      "remainingBalance": 15,
      "normalBehavior": "ปกติรับโอนครั้งละ 70–90 บ.",
      "todayBehavior": "โอนออกรัว 16 ครั้ง รวม 54,400 บ. เหลือติดบัญชี 15 บ.",
      "channel": "A-Mobile Plus",
      "deviceInfo": "Android 14 · Samsung Galaxy A55",
      "ipLocation": "ขอนแก่น (Mobile 5G)",
      "matchedRuleCodes": ["#1", "#2", "#3"]
    }
  ]
}
```
**Response (`201 Created`):**
```json
{
  "ingested": 1,
  "skippedDuplicates": 0,
  "items": [ { "id": "BAAC-20261226-0001", "txId": "TX-8841029", "riskScore": 65, "riskLevel": "HIGH", "status": "OPEN" } ]
}
```

### 3.2 ส่งธุรกรรมดิบให้ Rule Engine (`POST /api/transactions/evaluate`)
**Request:**
```json
{
  "transactions": [
    {
      "txId": "TX-10001",
      "accountNo": "020-1-55555-9",
      "accountName": "สมหญิง ทองคำ",
      "branch": "สาขาเชียงใหม่",
      "province": "เชียงใหม่",
      "direction": "DEPOSIT",
      "amount": 100000,
      "avgTicketAmount": 1200,
      "channel": "Mobile PromptPay",
      "timestamp": "2026-12-26T10:00:00+07:00"
    }
  ]
}
```
**Response (`201 Created`):**
```json
{
  "evaluated": 1,
  "skippedDuplicates": 0,
  "alertsGenerated": 1,
  "items": [ { "id": "ALR-20261226-9002", "matchedRuleCodes": ["#1"], "riskScore": 20, "riskLevel": "LOW" } ]
}
```

### 3.3 อัปเดตสถานะเคส (`PATCH /api/alerts/:id/status`)
**Request:**
```json
{
  "status": "FROZEN",
  "analystNote": "ยืนยันบัญชีม้า แจ้งสาขาอายัดชั่วคราวแล้ว",
  "operator": "OP-101 พิมพ์ชนก"
}
```
**Response (`200 OK`):** คืน Object `FraudAlert` ที่อัปเดต `status`, `humanLabel`, `updatedAt`, และเพิ่มรายการใหม่ใน `auditLog[]` พร้อม broadcast ผ่าน SSE `alert:updated`

### 3.4 ปรับเกณฑ์กฎ (`PATCH /api/rules/:code`)
**Request:** (หมายเหตุ: encode `#1` เป็น `%231` ใน URL เช่น `PATCH /api/rules/%231`)
```json
{
  "enabled": true,
  "thresholdValue": 6,
  "weight": 22,
  "modifiedBy": "OP-101 พิมพ์ชนก"
}
```

### 3.5 Query Parameters ของ `GET /api/alerts`
- `businessDate` (`YYYY-MM-DD` หรือ `ALL`), `detectionModule`, `riskLevel` (`CRITICAL,HIGH`), `ruleCode` (`#1`), `minRules`, `status`, `channel`, `search`
- `sortBy`: `"priority" | "timestamp" | "riskScore" | "amount" | "matchedRuleCount"` · `sortOrder`: `"asc" | "desc"`
- `limit` (`1`–`200`, ค่าเริ่มต้น `20`) · `offset` (`>= 0`) — สำหรับ Export CSV ฝั่ง Frontend (`fetchAllFilteredAlerts`) จะดึงเป็น Batch ทีละ 200 จนครบทุกหน้าโดยอัตโนมัติ

---

## 4. ขอบเขตและข้อจำกัดของ Rule Engine (`api/src/engine/ruleEngine.js`)

| รหัส | ชื่อกฎ | ประมวลผลจริงบนธุรกรรมดิบ (`/api/transactions/evaluate`) | หมายเหตุสำหรับทีมเชื่อมฐานข้อมูล |
|---|---|---|---|
| `#1` | Volume (ยอดเงินผิดปกติ) | ✅ **ทำได้จริง** | ต้องส่ง `avgTicketAmount` (ค่าเฉลี่ยเดิมของบัญชี) มาด้วย |
| `#2` | Velocity (โอนถี่ผิดปกติใน 30 นาที) | ✅ **ทำได้จริง** | นับจากประวัติธุรกรรมดิบในหน้าต่าง 30 นาที |
| `#3` | Pass-through (รับแล้วโอนออก >= N% ใน 15 นาที) | ✅ **ทำได้จริง** | เทียบยอด `WITHDRAW / DEPOSIT` ในหน้าต่าง 15 นาที |
| `#6` | Smurfing (แตกยอด 80%–99.9% ของเกณฑ์ >= 3 ครั้งใน 60 นาที) | ✅ **ทำได้จริง** | นับธุรกรรมใกล้เกณฑ์ (ค่าเริ่มต้น < 50,000 บ.) ใน 60 นาที |
| `#4` | Fan-in (รับโอนจากหลายบัญชีต้นทาง) | ⏳ **รอข้อมูลจาก DB/Pipeline** | ส่งผลผ่าน `POST /api/ingest` (`matchedRuleCodes`) |
| `#5` | Fan-out (โอนกระจายหลายปลายทาง) | ⏳ **รอข้อมูลจาก DB/Pipeline** | ส่งผลผ่าน `POST /api/ingest` |
| `#7` | New Account (บัญชีเปิดใหม่ < 30 วัน) | ⏳ **รอตาราง Account Master** | ต้องเชื่อมวันเปิดบัญชีจาก Core Banking |
| `#8` | Dormant Wake-up (บัญชีนิ่งกลับมามีรายการ) | ⏳ **รอประวัติย้อนหลัง > 90 วัน** | ต้องเชื่อมประวัติธุรกรรมระยะยาว |
| `#9` | Watchlist (เชื่อมบัญชีเฝ้าระวัง) | ⏳ **รอตาราง Watchlist/ปปง.** | ต้องเชื่อมฐานข้อมูล Watchlist ของธนาคาร |
| `#10` | Device Takeover (เปลี่ยนเครื่อง/ซิม) | ⏳ **รอ Mobile Banking Log** | ต้องเชื่อม Device Fingerprint / Session Log |
| `#11` | Geo/IP Risk (พิกัด/IP เสี่ยง) | ⏳ **รอ IP Geo-location Feed** | ต้องเชื่อม GeoIP / VPN Detection |
| `#12` | Off-Hours (ทำรายการยามวิกาล) | ⏳ **รอโปรไฟล์เวลาปกติของลูกค้า** | ต้องเทียบกับช่วงเวลาใช้งานปกติรายบัญชี |

---

## 5. ข้อจำกัดของ SQLite และการจัดเก็บข้อมูล (`api/src/db/database.js`)

Prototype Backend ใช้ **Node.js Built-in SQLite (`node:sqlite`)** เก็บไฟล์ไว้ที่ `api/data/fraud-dashboard.sqlite` ซึ่งมีข้อจำกัดสำคัญก่อนขึ้น Production:
1. **Retention Cap:** เก็บ Alert ในหน่วยความจำและฐานข้อมูลสูงสุด `MAX_STORED_ALERTS = 500` รายการ และ `MAX_SEEN_TX_IDS = 20,000` รายการ (รายการเก่ากว่าจะถูก prune)
2. **Concurrency:** SQLite เป็น Single-file database เหมาะกับ Prototype/Single-node เท่านั้น ไม่รองรับการเขียนพร้อมกันระดับ ~12 ล้านธุรกรรม/วัน หรือ Multi-instance Horizontal Scaling
3. **Backup & Compliance:** ยังไม่มี Point-in-Time Recovery, Encryption-at-Rest หรือ Audit Log Retention ตามเกณฑ์ ธปท.
4. **แนวทาง Production:** ทีม Backend ควรแทนที่ `FraudDatabase` ด้วยฐานข้อมูลองค์กรของธนาคาร (Oracle / PostgreSQL / SQL Server) และใช้ Kafka / Streaming Pipeline กรองธุรกรรมดิบ 12M/วัน ก่อนส่งเฉพาะเคสต้องสงสัยเข้า Dashboard (ดูตัวอย่างใน `api/src/adapters/kafkaAdapter.example.js`)

---

## 6. ระบบ Authentication, RBAC และ API Security

ไฟล์ต้นแบบ `api/src/auth/authService.js` เตรียม Middleware ไว้พร้อมแล้ว (`requireAuth`, `requireManager`, `requireAuthOrApiKey`) แต่ **ยังไม่ได้ผูกกับ Route ใน `api/src/server.js`** เพื่อความสะดวกในรอบนำเสนอ

### สิ่งที่ทีม Backend ต้องดำเนินการก่อน Production
1. **เชื่อม BAAC SSO (ไม่สร้างระบบ Login เองในโปรเจกต์นี้):** เปลี่ยนจาก Token ตัวอย่างใน `authService.js` ไปตรวจสอบ Token จาก **BAAC SSO / Corporate AD (OAuth2 / OIDC / SAML)** และดึงรายชื่อ/รหัสเจ้าหน้าที่จริงจาก Token ลงใน `auditLog` แทนค่าจาก `req.body.operator`
2. **บังคับใช้สิทธิ์ 2 ระดับ (RBAC):**
   - **`ANALYST` (Fraud Analyst):** ดูข้อมูลทั้ง 6 หน้า, รับเคส (`POST /api/alerts/:id/claim`), เปลี่ยนสถานะเป็น `INVESTIGATING` / `RESOLVED_SAFE` / `CONFIRMED_FRAUD`, ส่งออกรายงาน
   - **`SENIOR_MANAGER` (Risk Manager / Team Lead):** ทำได้ทุกอย่างของ Analyst **บวก** สั่งอายัดชั่วคราว (`status: "FROZEN"`), เพิ่ม/แก้ไข/เปิด-ปิด/Backtest/กู้คืนกฎตรวจจับ (`/api/rules*`), และดึงข้อมูล HITL Feedback (`/api/feedback`)
3. **API Key สำหรับ Data Pipeline:** บังคับส่ง Header `X-API-Key: <INGEST_API_KEY>` (ตั้งค่าผ่าน Environment Variable `INGEST_API_KEY` หรือใช้ mTLS) สำหรับ `POST /api/ingest`, `POST /api/transactions/evaluate` และ `POST /api/telemetry/hourly`
4. **ปิด Simulator ใน Production:** ห้ามตั้ง `DEMO_MODE=true` หรือ `ENABLE_DEMO_SIMULATOR=true` บน Production Server

---

## 7. สรุปการแบ่งขอบเขตงานส่งมอบ (Handoff Matrix)

| ขอบเขตงาน | ทีมของเรา (ทำเสร็จแล้ว) | ทีมเชื่อมฐานข้อมูล / Backend (ทำต่อ) |
|---|---|---|
| **Frontend Dashboard 6 หน้า + Responsive + Dark Mode + Wallboard** | ✅ เสร็จสมบูรณ์ ใช้งานได้ครบทุกปุ่ม | ไม่ต้องแก้ไข UI (แค่ตั้ง `web/.env.local`) |
| **Service Layer (`fraudApi.ts`) & Data Types (`fraud.ts`)** | ✅ แยกชั้นข้อมูลพร้อมสลับ Mock ↔ API | คืน JSON ให้ตรงตาม Contract ในข้อ 2–3 |
| **Prototype API + SQLite + SSE + 4-Rule Engine** | ✅ ทำต้นแบบพร้อมทดสอบครบ | เปลี่ยน Storage เป็น DB จริง + เพิ่มกฎ `#4,#5,#7–#12` |
| **แยก Simulator / Demo Seed ออกจากโหมดจริง** | ✅ ปิดเป็นค่าเริ่มต้น + บล็อก 403 ในโหมดจริง | คงค่า `DEMO_MODE=false` บน Production |
| **Authentication / BAAC SSO / RBAC / API Key** | ✅ เตรียม Middleware ต้นแบบ + เอกสารขอบเขต | เชื่อม BAAC SSO + ผูก Middleware กับทุก Endpoint |
| **เชื่อมต่อ Core Banking Freeze API & Production ML Model** | ✅ ทำ Demo Simulation + HITL Export JSON | เชื่อมระบบอายัดจริง + ML Scoring Pipeline |
