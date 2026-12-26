import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB_PATH = path.resolve(__dirname, "../../data/fraud-dashboard.sqlite");

export class FraudDatabase {
  constructor(dbPath = process.env.SQLITE_PATH || DEFAULT_DB_PATH) {
    this.dbPath = dbPath;
    if (dbPath !== ":memory:") {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    if (dbPath !== ":memory:") {
      this.db.exec("PRAGMA journal_mode = WAL;");
    }
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS alerts (
        id TEXT PRIMARY KEY,
        business_date TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        status TEXT NOT NULL,
        risk_score INTEGER NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rules (
        code TEXT PRIMARY KEY,
        sort_order INTEGER NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rule_history (
        id TEXT PRIMARY KEY,
        modified_at TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS raw_transactions (
        tx_id TEXT PRIMARY KEY,
        account_no TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_raw_tx_account_ts
        ON raw_transactions (account_no, timestamp);

      CREATE TABLE IF NOT EXISTS seen_tx_ids (
        tx_id TEXT PRIMARY KEY,
        seen_at TEXT NOT NULL
      );
    `);

    this.stmts = {
      upsertAlert: this.db.prepare(`
        INSERT INTO alerts (id, business_date, timestamp, status, risk_score, data)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          business_date = excluded.business_date,
          timestamp = excluded.timestamp,
          status = excluded.status,
          risk_score = excluded.risk_score,
          data = excluded.data
      `),
      deleteExcessAlerts: this.db.prepare(`
        DELETE FROM alerts WHERE id NOT IN (
          SELECT id FROM alerts ORDER BY timestamp DESC LIMIT ?
        )
      `),
      loadAlerts: this.db.prepare(`SELECT data FROM alerts ORDER BY timestamp DESC`),

      upsertRule: this.db.prepare(`
        INSERT INTO rules (code, sort_order, data)
        VALUES (?, ?, ?)
        ON CONFLICT(code) DO UPDATE SET
          sort_order = excluded.sort_order,
          data = excluded.data
      `),
      loadRules: this.db.prepare(`SELECT data FROM rules ORDER BY sort_order ASC`),

      insertHistory: this.db.prepare(`
        INSERT OR REPLACE INTO rule_history (id, modified_at, data)
        VALUES (?, ?, ?)
      `),
      loadHistory: this.db.prepare(
        `SELECT data FROM rule_history ORDER BY modified_at DESC LIMIT 100`
      ),

      insertRawTx: this.db.prepare(`
        INSERT OR IGNORE INTO raw_transactions (tx_id, account_no, timestamp, data)
        VALUES (?, ?, ?, ?)
      `),
      loadRawTxs: this.db.prepare(
        `SELECT data FROM raw_transactions ORDER BY timestamp DESC LIMIT 5000`
      ),

      insertSeenTx: this.db.prepare(`
        INSERT OR IGNORE INTO seen_tx_ids (tx_id, seen_at)
        VALUES (?, ?)
      `),
      loadSeenTxs: this.db.prepare(
        `SELECT tx_id FROM seen_tx_ids ORDER BY seen_at DESC LIMIT 20000`
      ),
    };
  }

  saveAlert(alert) {
    this.stmts.upsertAlert.run(
      alert.id,
      alert.businessDate,
      alert.timestamp,
      alert.status,
      Number(alert.riskScore) || 0,
      JSON.stringify(alert)
    );
  }

  saveAlertsBatch(alerts) {
    this.db.exec("BEGIN");
    try {
      for (const alert of alerts) {
        this.saveAlert(alert);
      }
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  pruneAlerts(maxCount) {
    this.stmts.deleteExcessAlerts.run(maxCount);
  }

  loadAlerts() {
    return this.stmts.loadAlerts.all().map((row) => JSON.parse(row.data));
  }

  saveRule(rule, sortOrder = rule.id || 99) {
    this.stmts.upsertRule.run(rule.code, sortOrder, JSON.stringify(rule));
  }

  saveRulesBatch(rules) {
    this.db.exec("BEGIN");
    try {
      rules.forEach((rule, idx) => this.saveRule(rule, rule.id ?? idx + 1));
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  loadRules() {
    return this.stmts.loadRules.all().map((row) => JSON.parse(row.data));
  }

  saveRuleHistory(entry) {
    this.stmts.insertHistory.run(entry.id, entry.modifiedAt, JSON.stringify(entry));
  }

  loadRuleHistory() {
    return this.stmts.loadHistory.all().map((row) => JSON.parse(row.data));
  }

  saveRawTransaction(tx) {
    this.stmts.insertRawTx.run(tx.txId, tx.accountNo, tx.timestamp, JSON.stringify(tx));
  }

  loadRawTransactions() {
    return this.stmts.loadRawTxs.all().map((row) => JSON.parse(row.data));
  }

  saveSeenTxId(txId) {
    if (!txId) return;
    this.stmts.insertSeenTx.run(txId, new Date().toISOString());
  }

  loadSeenTxIds() {
    return new Set(this.stmts.loadSeenTxs.all().map((row) => row.tx_id));
  }

  close() {
    this.db.close();
  }
}
