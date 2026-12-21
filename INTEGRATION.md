# คู่มือเชื่อมต่อข้อมูลรายวันเข้าสู่ BAAC Mule Account Dashboard

เอกสารนี้สำหรับทีมข้อมูล / Developer ที่จะดึงข้อมูลรายวันหรือข้อมูล Real-time ส่งเข้ามารวมกับ Node.js API (`http://localhost:4000`) เพื่อให้แสดงผลบนหน้า Dashboard ทันที

---

## 1. ส่งข้อมูลเข้ามาที่ Dashboard (`POST /api/ingest`)

รองรับการส่งได้ทั้ง **1 รายการ (Object)** หรือ **หลายรายการพร้อมกันเป็นชุดรายวัน (Array ใน `records`)** เมื่อส่งเข้ามาแล้ว ข้อมูลจะเด้งขึ้นหน้า Dashboard ของเจ้าหน้าที่ทันทีผ่าน Real-time Stream (SSE)

### ตัวอย่าง Request (ส่งหลายรายการพร้อมกัน)
```http
POST http://localhost:4000/api/ingest
Content-Type: application/json
```

```json
{
  "records": [
    {
      "id": "BAAC-20261221-0001",
      "txId": "TX-8841029",
      "businessDate": "2026-12-21",
      "timestamp": "2026-12-21T09:15:30+07:00",
      "accountNo": "020-3-84921-5",
      "accountName": "สมชาย ใจดี",
      "accountType": "ออมทรัพย์ทวีโชค",
      "accountAgeDays": 420,
      "branch": "สาขาขอนแก่น",
      "province": "ขอนแก่น",
      "counterpartyAccount": "401-2-99102-8",
      "counterpartyBank": "ธนาคารกสิกรไทย (KBANK)",
      "counterpartyName": "วิชัย มั่งมี",
      "amount": 54400,
      "txCountInWindow": 16,
      "remainingBalance": 15,
      "normalBehavior": "ปกติรับโอนครั้งละ 70–90 บ. (ร้านขายข้าวแกง)",
      "todayBehavior": "โอนเข้ากระโดดเป็น ~3,400 บ./ครั้ง ถี่ 16 ครั้ง และโอนออกรัวจนเหลือ 15 บ.",
      "channel": "A-Mobile Plus",
      "deviceInfo": "Android 14 · Samsung Galaxy A55",
      "ipLocation": "ขอนแก่น (Mobile 5G)",
      "matchedRuleCodes": ["#1", "#2", "#3", "#4"]
    }
  ]
}
```

> **หมายเหตุ:** หากต้องการส่งรายละเอียดหลักฐานของแต่ละเงื่อนไขเอง สามารถส่งฟิลด์ `triggeredRules` แทน `matchedRuleCodes` ได้:
```json
"triggeredRules": [
  { "code": "#1", "detail": "ปกติรับโอน 70–90 บ./ครั้ง แต่วันนี้โอนเข้า 3,400 บ./ครั้ง ถี่ 16 ครั้งใน 1 ชม." },
  { "code": "#2", "detail": "โอนออกรัว 18 ครั้งติดกันใน 12 นาที จนเหลือติดบัญชี 15 บาท" }
]
```

---

## 2. รหัสเงื่อนไขตรวจจับบัญชีม้าและพฤติกรรมผิดปกติ (`#1` – `#12`)

| รหัส | ชื่อเงื่อนไข | หมวดหมู่ |
|---|---|---|
| `#1` | Volume: ยอดโอนเข้า/ออกสูงกว่าพฤติกรรมปกติมาก (เช่น ปกติ 70–90 บ. กระโดดเป็น 3,000+ บ. รัวๆ) | Volume |
| `#2` | Velocity: ทำรายการถี่รัวๆ 10–20+ ครั้งติดกันจนเงินหมดบัญชี (Rapid Account Drain) | Velocity |
| `#3` | Pass-through: รับเงินเข้าแล้วโอนออกเกือบทั้งหมด (> 90%) ภายในไม่กี่นาที | พฤติกรรมบัญชีม้า |
| `#4` | Fan-in: รับโอนจากหลายบัญชีต้นทางที่ไม่เคยมีประวัติร่วมกัน | เครือข่ายบัญชีม้า |
| `#5` | Fan-out: โอนกระจายออกหลายบัญชีปลายทางต่างธนาคารต่อเนื่อง | เครือข่ายบัญชีม้า |
| `#6` | Smurfing: แตกยอดโอนต่ำกว่า 50,000 บาทติดกันเพื่อหลบสแกนใบหน้า | รูปแบบการโอน |
| `#7` | New Account: บัญชีเปิดใหม่ (< 30 วัน) แต่มีเงินหมุนเวียนสูงผิดปกติ | ลักษณะบัญชี |
| `#8` | Dormant Wake-up: บัญชีไม่มีความเคลื่อนไหวมานาน อยู่ๆ มีธุรกรรมรัวๆ | ผิดพฤติกรรมเดิม |
| `#9` | Watchlist: เชื่อมโยงบัญชีปลายทางใน Watchlist / กลุ่มบัญชีม้า | เครือข่ายบัญชีม้า |
| `#10` | Device Takeover: เปลี่ยนอุปกรณ์/ซิมใหม่บน Mobile แล้วโอนออกทันที | ความปลอดภัยอุปกรณ์ |
| `#11` | Geo/IP Risk: เข้าใช้งานจาก IP ต่างประเทศหรือพื้นที่เสี่ยงชายแดน | ความปลอดภัยอุปกรณ์ |
| `#12` | Off-Hours: ทำธุรกรรมยอดสูงช่วงเวลา 00:00–04:30 น. ผิดเวลาปกติ | ผิดพฤติกรรมเดิม |

> หากได้เงื่อนไขจริงจากทีมข้อมูลเพิ่มเติม (เช่น `#13`, `#14`...) สามารถเพิ่มหรือแก้ไขใน `api/src/data/baacGenerator.js` (`MULE_RULES`) หรือผ่าน `POST /api/rules` ได้เลย หน้า Dashboard จะดึงรายการเงื่อนไขจาก `GET /api/meta` มาแสดงให้อัตโนมัติ

---

## 3. ปิดโหมดข้อมูลจำลอง (เมื่อเชื่อมต่อข้อมูลจริง)

```http
POST http://localhost:4000/api/simulator/toggle
Content-Type: application/json

{ "enabled": false }
```

---

## 4. สถาปัตยกรรมรองรับข้อมูล ~12 ล้านรายการ/วัน (High-Volume Best Practice)

เนื่องจากธุรกรรมจริงมีปริมาณสูงถึง **~12,000,000 รายการ/วัน** (เฉลี่ย ~140 รายการ/วิ และช่วงพีคเช้า/เย็นอาจถึง 300–600+ รายการ/วิ):

1. **ห้ามส่ง 12 ล้านรายการดิบตรงเข้าหน้า Dashboard** — ให้ฝั่ง Data Pipeline / Rule Engine กรองเฉพาะรายการที่เข้าเงื่อนไข แล้วส่งเฉพาะ **เคสที่ต้องสงสัย** มาที่ `POST /api/ingest`
2. **ระบบรวมเคสตามบัญชีให้อัตโนมัติ (Account Deduplication)** — โดยค่าเริ่มต้น `POST /api/ingest` จะรวมรายการของ `accountNo` เดียวกันในวันเดียวกัน (`businessDate`) ที่มีสถานะ `OPEN` เข้าด้วยกัน (`upsertByAccount: true`) เพื่อไม่ให้บัญชีม้าที่โอนรัว 20 ครั้งสร้างแถวซ้ำ 20 แถวจนล้นหน้าจอเจ้าหน้าที่
3. **ส่งสถิติปริมาณธุรกรรมรายชั่วโมง (`POST /api/telemetry/hourly`)** — เพื่อให้กราฟ 24 ชม. และตัวเลข Funnel (สแกนแล้ว 12M → กรองเข้าเงื่อนไข → เหลือคิวส่งเจ้าหน้าที่) แสดงค่าจริงตามช่วงเวลาสูง-ต่ำ:

```http
POST http://localhost:4000/api/telemetry/hourly
Content-Type: application/json
```

```json
{
  "businessDate": "2026-12-21",
  "hours": [
    { "txCount": 132000, "ruleHits": 240 },
    { "txCount": 84000, "ruleHits": 165 }
  ]
}
```

---

## 5. การต่อยอดรองรับโมเดลหรือประเภทงานตรวจจับอื่นๆ ในอนาคต (Extensible Architecture)

Dashboard นี้ออกแบบให้เป็น **Config-Driven** เพื่อรองรับงานตรวจจับทุจริตและความผิดปกติทุกประเภท (ไม่ใช่แค่บัญชีม้า) โดยไม่ต้องแก้โค้ดฝั่ง Frontend:

1. **เพิ่มโมเดลใหม่ (`detectionModule`)**: เพียงส่ง `detectionModule` และ `detectionModuleLabel` มาใน `POST /api/ingest` (เช่น `"TELLER_INTERNAL"`, `"ATM_SKIMMING"`, `"LOAN_FRAUD"`) ระบบจะสร้างปุ่มกรองโมเดลนั้นบนหน้า Dashboard ให้อัตโนมัติ
2. **เพิ่มกฎ/เงื่อนไขใหม่แบบ Dynamic (`POST /api/rules`)**:
   ```http
   POST http://localhost:4000/api/rules
   Content-Type: application/json

   {
     "code": "#13",
     "shortName": "Teller Override นอกเวลา",
     "name": "Rule #13: พนักงานกดอนุมัติวงเงินเกินสิทธิ์นอกเวลาทำการ",
     "category": "Internal Fraud",
     "weight": 25
   }
   ```
   *(หรือส่งรหัสกฎใหม่มาใน `POST /api/ingest` ได้เลย ระบบจะ auto-register ให้ทันที)*
3. **แนบข้อมูลเฉพาะของแต่ละโมเดล (`metadata`)**: ส่ง Object key-value ใดๆ ในฟิลด์ `metadata` (เช่น `{ "Teller ID": "EMP-4421", "ATM ID": "ATM-091" }`) หน้าต่างรายละเอียดเคสจะเรนเดอร์ให้เจ้าหน้าที่ดูอัตโนมัติ
4. **ดึงผล Human-in-the-Loop กลับไปเทรนโมเดล (`GET /api/feedback`)**: คืนค่า `TRUE_POSITIVE` / `FALSE_POSITIVE` ที่เจ้าหน้าที่คัดกรองแล้ว
5. **ตัวอย่าง Kafka Consumer Adapter**: ดูแนวทางเชื่อมต่อ Kafka Alert Topic ได้ที่ `api/src/adapters/kafkaAdapter.example.js`
