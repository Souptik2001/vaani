import { createHmac, randomUUID } from "node:crypto";
import { db, read, rules } from "./db.js";
import { merchant } from "./merchant.js";

db.exec(`
  CREATE TABLE IF NOT EXISTS signins (
    id TEXT PRIMARY KEY, channel TEXT, base TEXT, started INTEGER,
    fingerprint TEXT, phone TEXT, request TEXT, customer TEXT, ended INTEGER
  );
  CREATE INDEX IF NOT EXISTS caller_usage ON signins (channel, fingerprint, started);
`);
const fail = message => ({ ok: false, message });
const minute = 60000;
const ttl = 10 * minute;
const phonePattern = /^\+[1-9]\d{7,14}$/;
const validId = id => typeof id === "string" && /^[a-zA-Z0-9_-]{1,120}$/.test(id);
const find = (id, channel) => validId(id) &&
  db.prepare("SELECT * FROM signins WHERE id=? AND channel=?").get(id, channel);

export function finishCall(id, channel = "Bolna") {
  if (!validId(id)) return;
  db.prepare("UPDATE signins SET ended=?, phone=NULL, customer=NULL WHERE id=? AND channel=? AND ended IS NULL")
    .run(Date.now(), id, channel);
}

function current(row, base) {
  return row && !row.ended && row.base === base &&
    Date.now() - row.started < (row.customer ? ttl : 2 * minute);
}

// The relay gets the phone only from authenticated provider metadata.
// Playground sessions occupy a separate namespace and cannot be used on calls.
function admit(id, phone, channel) {
  if (!validId(id) || typeof phone !== "string" || !phonePattern.test(phone)) return false;
  const now = Date.now(), policy = rules();
  const hash = createHmac("sha256", read("key")).update(phone).digest("hex");
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("DELETE FROM signins WHERE started < ?").run(now - 86400000);
    db.prepare("UPDATE signins SET ended=?, phone=NULL, customer=NULL WHERE ended IS NULL AND (started < ? OR (customer IS NULL AND started < ?))")
      .run(now, now - ttl, now - 2 * minute);
    const prior = find(id, channel);
    if (prior) return current(prior, policy.base) && prior.fingerprint === hash;
    if (channel === "Bolna") {
      if (db.prepare("SELECT 1 FROM calls WHERE id=?").get(id)) return false;
      const usage = db.prepare("SELECT count(*) AS n FROM signins WHERE fingerprint=? AND channel='Bolna'").get(hash);
      if (usage.n >= policy.callLimit) return false;
    }
    return db.prepare("INSERT OR IGNORE INTO signins VALUES (?,?,?,?,?,?,?,NULL,NULL)")
      .run(id, channel, policy.base, now, hash, phone, randomUUID()).changes === 1;
  } finally {
    db.exec("COMMIT");
  }
}

export function screenCaller(id, phone) {
  return admit(id, phone, "Bolna") ? { eligible: true } : {};
}

export function providerEvent(payload) {
  const { id, status, telephony_data: tel } = payload;
  if (["completed", "failed", "canceled", "cancelled", "busy", "no-answer", "error"].includes(status)) {
    finishCall(id);
    return;
  }
  if (status !== "in-progress") return;
  const phone = payload.user_number || (tel?.call_type === "inbound" ? tel.from_number :
    tel?.call_type === "outbound" ? tel.to_number : null);
  if (phonePattern.test(phone || "") && !admit(id, phone, "Bolna")) finishCall(id);
}

export async function startPlayground(phone) {
  const id = "play-" + randomUUID();
  if (!admit(id, phone, "Console")) return fail("Enter a test number with its country code.");
  return { ...await checkAccount(id, "Console"), execution_id: id };
}

export function buyerFor(id, channel, policy) {
  const row = find(id, channel);
  if (!current(row, policy.base) || !row.customer) return null;
  return { customer: row.customer, pickup: policy.pickup, request: row.request };
}

export async function checkAccount(id, channel) {
  const policy = rules();
  const row = find(id, channel);
  if (!current(row, policy.base))
    return fail("No active caller session. Check the call connection or call limit and start again.");
  if (!row.customer) {
    const auth = await merchant(policy.base).adapter.account({
      phone: row.phone, requestId: row.request,
    });
    if (auth?.state === "pending")
      return { ok: true, state: "pending", message: "Approve the sign-in request at the store, then say ready. New customers can create an account there." };
    if (auth?.state !== "approved" || typeof auth.customer !== "string" ||
        !/^[a-zA-Z0-9_-]{1,64}$/.test(auth.customer)) {
      finishCall(id, channel);
      return fail("Sign-in declined or expired. End this call.");
    }
    db.prepare("UPDATE signins SET customer=?, phone=NULL WHERE id=? AND request=? AND ended IS NULL AND started>? AND customer IS NULL")
      .run(auth.customer, id, row.request, Date.now() - 2 * minute);
  }
  const buyer = buyerFor(id, channel, rules());
  if (!buyer) return fail("Sign-in expired. Start again.");
  return { ok: true, state: "approved", message: "Signed in. You can now shop.",
    ...(channel === "Console" ? { customer: buyer.customer } : {}) };
}
