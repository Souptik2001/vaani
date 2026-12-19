import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "vaani-"));
// Unit tests start after the merchant has approved this synthetic buyer.
const execute = (input, channel = "Console") => checkout(input, channel, { customer: "TEST1" });
const { checkout, usage, saveRules } = await import("../lib/engine.js");
const { rules, snapshot } = await import("../lib/db.js");
const { feeFor } = await import("../lib/fees.js");
const { Commerce } = await import("../lib/sdk.js");
const product = {
  sku: "TEST",
  title: "Example",
  price: 200,
  pack: "6 kg",
  stock: 7,
  grams: 6000,
  voiceEligible: true,
  category: "grain",
};
const stock = [
  product,
  { ...product, sku: "HIDDEN", voiceEligible: false },
  { ...product, sku: "SOLD", stock: 0 },
];
let writes = 0;
global.fetch = async (url, init) => {
  if (init.method === "POST") {
    writes++;
    return Response.json({ status: "confirmed", id: "ORDER-1" });
  }
  return Response.json(url.includes("?") ? stock : product);
};
const quote = async (quantity = 1) =>
  (await execute({ action: "quote", sku: "TEST", quantity })).quote;
const confirm = (q) =>
  execute({ action: "confirm", quoteId: q.quoteId, confirmation: "YES" });
test("speech safety, price and pickup filters apply to both search and checkout", async () => {
  const query = { action: "search", query: "test" };
  assert.equal((await execute(query)).items.length, 1);
  assert.equal((await execute({ ...query, budget: 100 })).items.length, 0);
  saveRules({ ...rules(), light: true });
  assert.equal((await execute(query)).items.length, 0);
  assert.equal(await quote(), undefined);
  saveRules({ ...rules(), light: false });
  assert.equal(await quote(4), undefined);
});
test("cancel, missing consent and changed prices never place an order", async () => {
  const q = await quote();
  assert.equal(
    (await execute({ action: "confirm", quoteId: q.quoteId })).ok,
    false,
  );
  await execute({ action: "cancel", quoteId: q.quoteId });
  assert.equal((await confirm(q)).ok, false);
  const second = await quote();
  product.price = 233;
  assert.equal((await confirm(second)).ok, false);
  assert.equal(writes, 0);
});
test("cross-channel quotes fail, double clicks create exactly one receipt", async () => {
  const q = await quote();
  assert.equal(
    (
      await execute(
        { action: "confirm", quoteId: q.quoteId, confirmation: "YES" },
        "Bolna",
      )
    ).ok,
    false,
  );
  await Promise.all([confirm(q), confirm(q)]);
  assert.equal((await confirm(q)).receipt.total, 233);
  assert.equal(writes, 1);
  assert.equal(snapshot().orders.length, 1);
});
test("fee boundaries and repeat webhooks", () => {
  const r = { free: 5, fee: 2 };
  assert.deepEqual(
    [299, 300, 301, 360, 361].map((s) => feeFor(s, r)),
    [0, 0, 2, 2, 4],
  );
  const event = {
    id: "sample",
    status: "completed",
    conversation_duration: 330,
  };
  usage(event);
  usage(event);
  assert.equal(snapshot().calls.length, 1);
});
test("custom SDK filters compose in registration order", async () => {
  const shop = new Commerce({});
  shop
    .addFilter("example", (x) => x + 1)
    .addFilter("example", async (x) => x * 3);
  assert.equal(await shop.apply("example", 1), 6);
});
