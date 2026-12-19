import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "vaani-fees-"));
// Unit tests start after the merchant has approved this synthetic buyer.
const execute = (input, channel = "Console") => checkout(input, channel, { customer: "TEST1" });
const { checkout, usage, saveRules } = await import("../lib/engine.js");
const { rules, db, snapshot } = await import("../lib/db.js");
const { tool } = await import("../lib/bolna.js");
const product = {
  sku: "R05",
  title: "Rice",
  category: "Grains",
  pack: "5 kg",
  price: 325,
  stock: 10,
  voiceEligible: true,
};
const order = { action: "quote", sku: "R05", quantity: 1 };
let posted = [],
  accept = true;
global.fetch = async (_, init) => {
  if (init.method !== "POST") return Response.json(product);
  const body = JSON.parse(init.body);
  posted.push(body);
  const reply = { status: "confirmed", id: "R-" + posted.length };
  if (accept)
    Object.assign(reply, {
      total: body.total + body.vaaniFee,
      vaaniFee: body.vaaniFee,
    });
  return Response.json(reply);
};
const setRate = (fee) => saveRules({ ...rules(), free: 5, fee });
const confirmFee = (q, extra = {}) =>
  execute(
    { action: "confirm", quoteId: q.quoteId, confirmation: "YES", ...extra },
    extra.execution_id ? "Bolna" : "Console",
  );
test("the server prices the quantity, adds the fee once, and locks the quote", async () => {
  setRate(2);
  for (const [callSeconds, fee] of [
    [0, 0],
    [300, 0],
    [301, 2],
    [330, 2],
    [360, 2],
    [361, 4],
  ]) {
    const { quote } = await execute({
      ...order,
      quantity: 2,
      callSeconds,
      vaaniFee: 999,
    });
    assert.deepEqual(
      [quote.subtotal, quote.vaaniFee, quote.total],
      [650, fee, 650 + fee],
    );
  }
  for (const callSeconds of [-1, 0.9, 86401, "330"])
    assert.equal((await execute({ ...order, callSeconds })).ok, false);
  const { quote } = await execute({ ...order, callSeconds: 330 });
  setRate(10);
  const { receipt } = await confirmFee(quote, {
    callSeconds: 900,
    vaaniFee: 7,
  });
  assert.deepEqual(
    [receipt.subtotal, receipt.vaaniFee, receipt.total],
    [325, 2, 327],
  );
  assert.equal(posted[0].total, 325);
  assert.equal(posted[0].vaaniFee, 2);
  assert.equal("callSeconds" in posted[0], false);
  assert.deepEqual((await confirmFee(quote)).receipt, receipt);
  assert.equal(posted.length, 1);
  assert.equal(snapshot().orders[0].total, 327);
});
test("retailers may ignore the optional fee and rates may be zero", async () => {
  setRate(2);
  accept = false;
  const { quote } = await execute({ ...order, callSeconds: 330 });
  const { receipt } = await confirmFee(quote);
  assert.equal(receipt.total, 325);
  assert.equal(receipt.vaaniFee, 0);
  assert.equal(posted.at(-1).vaaniFee, 2);
  accept = true;
  setRate(0);
  assert.equal(
    (await execute({ ...order, callSeconds: 700 })).quote.total,
    325,
  );
});
test("live timing uses only the first in-progress webhook for this execution", async () => {
  setRate(2);
  const id = "demo-1",
    input = { ...order, execution_id: id, callSeconds: 900 };
  assert.equal(
    tool("https://example.org", "test").value.param.execution_id,
    "%(execution_id)s",
  );
  assert.equal((await execute(input, "Bolna")).quote.vaaniFee, 0);
  usage({ id, status: "in-progress" });
  db.prepare("UPDATE active_calls SET started=? WHERE id=?").run(
    Date.now() - 330000,
    id,
  );
  usage({ id, status: "in-progress" });
  assert.equal(
    (await execute({ ...input, execution_id: "other" }, "Bolna")).quote
      .vaaniFee,
    0,
  );
  const { quote } = await execute(input, "Bolna");
  assert.equal(quote.total, 327);
  assert.equal((await confirmFee(quote, { execution_id: "other" })).ok, false);
  const { receipt } = await confirmFee(quote, { execution_id: id });
  assert.equal(receipt.total, 327);
  assert.equal("callId" in posted.at(-1), false);
  usage({ id, status: "completed", conversation_duration: 390 });
  usage({ id, status: "in-progress" });
  assert.equal(db.prepare("SELECT count(*) AS n FROM active_calls").get().n, 0);
  assert.equal(snapshot().calls[0].fee, 4);
  assert.equal(snapshot().orders.find((o) => o.id === receipt.id).total, 327);
});
