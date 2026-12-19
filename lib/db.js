import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const directory = process.env.DATA_DIR || join(process.cwd(), ".data");
mkdirSync(directory, { recursive: true, mode: 0o700 });
export const db = new DatabaseSync(join(directory, "commerce.sqlite"));
db.exec(`PRAGMA busy_timeout=3000;
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS quotes (id TEXT PRIMARY KEY, channel TEXT, created INTEGER, data TEXT, status TEXT, receipt TEXT);
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, created INTEGER, channel TEXT, name TEXT, note TEXT);
CREATE TABLE IF NOT EXISTS active_calls (id TEXT PRIMARY KEY, started INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS calls (id TEXT PRIMARY KEY, created INTEGER, seconds INTEGER, fee REAL, outcome TEXT);`);
export function read(key) {
  return JSON.parse(
    db.prepare("SELECT v FROM kv WHERE k=?").get(key)?.v ?? "null",
  );
}
export function write(key, value) {
  db.prepare("INSERT OR REPLACE INTO kv VALUES (?,?)").run(
    key,
    JSON.stringify(value),
  );
}
if (!read("key")) write("key", randomBytes(32).toString("hex"));
export const rules = () => ({
  name: "My store",
  customer: "SAMPLE-01",
  pickup: "Store counter",
  light: false,
  limit: 3,
  free: 5,
  fee: 0,
  excluded: "",
  base: process.env.MERCHANT_API || "http://127.0.0.1:3211/api",
  ...read("rules"),
});
export function log(channel, name, note) {
  db.prepare(
    "INSERT INTO events (created,channel,name,note) VALUES (?,?,?,?)",
  ).run(Date.now(), channel, name, note);
}
export function snapshot() {
  return {
    rules: rules(),
    relay: read("relay") || "",
    events: db.prepare("SELECT * FROM events ORDER BY id DESC LIMIT 60").all(),
    orders: db
      .prepare(
        "SELECT receipt FROM quotes WHERE status='done' ORDER BY created DESC LIMIT 100",
      )
      .all()
      .map((r) => JSON.parse(r.receipt)),
    calls: db
      .prepare("SELECT * FROM calls ORDER BY created DESC LIMIT 100")
      .all(),
  };
}
