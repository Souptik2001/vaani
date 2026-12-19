import { feeFor } from "./fees.js";
import { randomUUID } from "node:crypto";
import { db, rules, write, log } from "./db.js";
import { merchant } from "./merchant.js";

const buyer = { customer: "DEMO-01", pickup: "Village collection centre" };
const fail = (message) => ({ ok: false, message });
export function saveRules(value) {
  if (
    typeof value.name !== "string" ||
    !value.name.trim() ||
    value.name.length > 52 ||
    typeof value.excluded !== "string" ||
    value.excluded.length > 250 ||
    typeof value.light !== "boolean" ||
    !Number.isInteger(value.limit) ||
    value.limit < 1 ||
    value.limit > 50 ||
    !Number.isInteger(value.free) ||
    value.free < 0 ||
    value.free > 120 ||
    !Number.isFinite(value.fee) ||
    value.fee < 0 ||
    value.fee > 100
  )
    return fail("Check the store name, limits and fee.");
  // Store operators explicitly allow API bases when starting this server.
  const bases = (
    process.env.MERCHANT_BASES ||
    process.env.MERCHANT_API ||
    "http://127.0.0.1:3211/api"
  ).split(",");
  if (!bases.includes(value.base))
    return fail("Add the merchant API to MERCHANT_BASES before connecting.");
  const { name, light, limit, free, fee, excluded, base } = value;
  write("rules", {
    name: name.trim(),
    light,
    limit,
    free,
    fee,
    excluded,
    base,
  });
  log(
    "Console",
    "rules.updated",
    light ? "5 kg pickup filter enabled" : "Store settings saved",
  );
  return { ok: true };
}
export function usage(payload, demo = false) {
  const id = demo ? "sample-" + randomUUID() : payload.id;
  const seconds = Number(payload.conversation_duration ?? payload.duration);
  if (!demo && payload.status !== "completed")
    return { ok: true, ignored: true };
  if (
    !id ||
    typeof id !== "string" ||
    id.length > 120 ||
    !Number.isFinite(seconds) ||
    seconds < 0 ||
    seconds > 86400
  )
    return fail("Expected execution ID and duration in seconds.");
  db.prepare("INSERT OR IGNORE INTO calls VALUES (?,?,?,?,?)").run(
    id,
    Date.now(),
    Math.ceil(seconds),
    feeFor(seconds, rules()),
    demo ? "Simulation" : "Completed",
  );
  return { ok: true };
}
function valid(p) {
  return (
    p &&
    /^[a-z0-9_-]{1,64}$/i.test(p.sku) &&
    typeof p.title === "string" &&
    typeof p.pack === "string" &&
    Number.isFinite(p.price) &&
    p.price > 0 &&
    Number.isInteger(p.stock)
  );
}
async function eligible(items, ctx) {
  const blocked = ctx.rules.excluded
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const safe = items.filter(
    (p) =>
      valid(p) &&
      p.voiceEligible === true &&
      p.stock > 0 &&
      !blocked.includes(String(p.category).toLowerCase()),
  );
  const allowed = await ctx.shop.apply(
    "products.filter",
    structuredClone(safe),
    ctx,
  );
  return safe.filter((p) => allowed.some((a) => a.sku === p.sku));
}
async function describe(p, ctx) {
  const { sku, title, pack, price, category } = p;
  return {
    sku,
    title,
    pack,
    price,
    category,
    description: await ctx.shop.apply("product.describe", { ...p }, ctx),
  };
}
function find(id, channel) {
  return db
    .prepare("SELECT * FROM quotes WHERE id=? AND channel=?")
    .get(String(id), channel);
}
function close(id, status) {
  db.prepare("UPDATE quotes SET status=? WHERE id=?").run(status, id);
}
export async function execute(input, channel = "Console") {
  const policy = rules(),
    shop = merchant(policy.base),
    ctx = { rules: policy, shop, channel };
  const { action, sku, quoteId } = input;
  if (action === "search") {
    const query = String(input.query ?? "")
      .trim()
      .slice(0, 100);
    if (!query) return fail("What product are you looking for?");
    const found = await shop.adapter.search(query);
    const products = (await eligible(found, ctx))
      .filter(
        (p) => !(Number(input.budget) > 0) || p.price <= Number(input.budget),
      )
      .sort((a, b) => a.price - b.price);
    const items = await Promise.all(
      products.slice(0, 2).map((p) => describe(p, ctx)),
    );
    log(
      channel,
      "products.filter",
      query +
        " · " +
        items.length +
        " offered / " +
        found.length +
        " matched" +
        (policy.light ? " · 5 kg cap" : ""),
    );
    return { ok: true, items, filtered: found.length - products.length };
  }
  if (action === "quote") {
    const quantity = Number(input.quantity);
    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      !/^[a-z0-9_-]{1,64}$/i.test(sku || "")
    )
      return fail("Supply a product code and whole pack count.");
    const p = await shop.adapter.get(sku);
    const allowed = await eligible([p], ctx);
    if (!allowed.length || p.sku !== sku || p.stock < quantity)
      return fail("This option is unavailable. Search again.");
    const pass = await shop.apply("checkout.validate", { quantity, sku }, ctx);
    if (pass !== true) {
      log(channel, "checkout.blocked", String(pass));
      return fail(String(pass));
    }
    const id = randomUUID();
    const data = {
      ...(await describe(p, ctx)),
      ...buyer,
      quantity,
      total: Math.round(p.price * quantity * 100) / 100,
      base: policy.base,
    };
    db.prepare("INSERT INTO quotes VALUES (?,?,?,?,'open',NULL)").run(
      id,
      channel,
      Date.now(),
      JSON.stringify(data),
    );
    log(
      channel,
      "checkout.validate",
      p.title + " × " + quantity + " · ₹" + data.total,
    );
    const { base, ...quote } = data;
    return {
      ok: true,
      quote: { ...quote, quoteId: id },
      message: "Read back this quote and wait for explicit confirmation.",
    };
  }
  const row = find(quoteId, channel);
  if (!row) return fail("Unknown quote. Get a new quote first.");
  if (row.status === "done")
    return { ok: true, receipt: JSON.parse(row.receipt) };
  if (row.status === "busy")
    return fail("Order still processing. Check again with the same quote.");
  if (row.status !== "open" || Date.now() - row.created > 600000)
    return fail("Quote is no longer active. Search again.");
  if (action === "cancel") {
    close(quoteId, "cancelled");
    log(channel, "quote.cancelled", "No order placed");
    return { ok: true, message: "Quote discarded" };
  }
  if (action !== "confirm" || input.confirmation !== "YES")
    return fail("Explicit confirmation required.");
  const data = JSON.parse(row.data);
  close(quoteId, "busy");
  try {
    const { base, ...order } = data;
    if (base !== policy.base) {
      close(quoteId, "changed");
      return fail("Merchant changed. Restart checkout.");
    }
    const p = await shop.adapter.get(data.sku);
    const pass = await shop.apply("checkout.validate", order, ctx);
    if (
      pass !== true ||
      !(await eligible([p], ctx)).length ||
      p.sku !== data.sku ||
      p.price !== data.price ||
      p.pack !== data.pack ||
      p.title !== data.title ||
      p.stock < data.quantity
    ) {
      close(quoteId, "changed");
      return fail(
        "Stock, price or policy has changed. Request a fresh quote and confirm again.",
      );
    }
    const saved = await shop.adapter.order({ ...order, requestId: quoteId });
    if (!saved?.id || saved.status !== "confirmed")
      throw new Error("No receipt");
    const receipt = { ...order, id: saved.id, created: Date.now(), channel };
    db.prepare("UPDATE quotes SET status='done',receipt=? WHERE id=?").run(
      JSON.stringify(receipt),
      quoteId,
    );
    log(channel, "order.created", saved.id + " · ₹" + order.total);
    await shop.emit("order.created", receipt);
    return { ok: true, receipt };
  } catch {
    close(quoteId, "open");
    return fail(
      "Could not verify the order. Check the retailer before retrying this same quote.",
    );
  }
}
