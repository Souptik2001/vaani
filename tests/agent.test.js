import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildAgent, defaultProfile, profileFrom, tool } from "../lib/bolna.js";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "vaani-agent-"));
delete process.env.BOLNA_API_KEY;
const { read, write, rules, db } = await import("../lib/db.js");
// Unit tests start after the merchant has approved this synthetic buyer.
const execute = (input, channel = "Console") => checkout(input, channel, { customer: "TEST1" });
const { checkout, saveRules } = await import("../lib/engine.js");
const { deployAgent, agentState, downloadAgent, saveProfile } = await import("../lib/deploy.js");
const base = "https://retail.example.org";
const store = "Neighbourhood \"A\" & Co.";
const settings = { ...rules(), name: store, pickup: "North gate" };
const agent = () => ({ revision: agentState().revision, apiKey: "sample-input" });

test("all greetings, shop schemas and safety rules come from the portable template", () => {
  const body = buildAgent(store, defaultProfile, base);
  const config = body.agent_config;
  assert.equal(config.agent_name, "Vaani Agent");
  assert.equal(config.webhook_url, base + "/webhook");
  const tools = config.tasks[0].tools_config;
  const multi = tools.multilingual_config;
  assert.equal(multi.active_language, "en");
  assert.equal(multi.language_switch_trigger, "requested_or_auto_detected");
  assert.equal(Object.keys(multi.languages).length, 6);
  for (const [code, entry] of Object.entries(multi.languages)) {
    assert.ok(entry.welcome_message.includes(store));
    assert.equal(entry.synthesizer.provider_config.language, code);
    assert.equal(entry.transcriber.language, code);
    assert.match(entry.system_prompt, /\{execution_id\}/);
    assert.match(entry.system_prompt, /confirmation YES/);
  }
  assert.equal(config.agent_welcome_message, multi.languages.en.welcome_message);
  const { value, ...definition } = tool(base, "{{relay_key}}");
  assert.deepEqual(tools.api_tools.tools, [definition]);
  assert.deepEqual(tools.api_tools.tools_params.shop, value);
  assert.doesNotMatch(JSON.stringify(body), /Village Market|DEMO-01|Village collection/);
});

test("settings reject invalid languages and template fields, and one language works", () => {
  for (const bad of [{ languages: [] }, { primary: "xy" },
    { languages: ["en", "constructor"] }, { assistant: " " }, { assistant: "{{relay_key}}" }])
    assert.equal(profileFrom({ ...defaultProfile, ...bad }), null);
  assert.equal(saveRules({ ...settings, name: "{execution_id}" }).ok, false);
  assert.equal(saveRules({ ...settings, pickup: "" }).ok, false);
  assert.ok(saveRules(settings).ok);
  assert.ok(saveProfile({ assistant: "Mira", languages: ["bn"], primary: "bn" }).ok);
  const { agent_config: config } = downloadAgent().value;
  assert.match(config.agent_welcome_message, /নমস্কার, আমি Mira/);
  assert.equal(config.tasks[0].tools_config.transcriber.language, "bn");
  assert.equal(config.tasks[0].tools_config.multilingual_config, undefined);
  assert.equal(config.webhook_url, "https://relay.example.invalid/webhook");
});

test("only server-selected buyer details go to checkout and changes invalidate quotes", async t => {
  let order;
  t.mock.method(globalThis, "fetch", async (_, options) => {
    if (options.method === "POST") {
      order = JSON.parse(options.body);
      return Response.json({ id: "SANDBOX", status: "confirmed" });
    }
    return Response.json({ sku: "A", title: "Soap", pack: "1", price: 20, stock: 5, voiceEligible: true });
  });
  const quote = async () => (await execute({ action: "quote", sku: "A", quantity: 1,
    customer: "ignored", pickup: "ignored" })).quote;
  const confirm = q => execute({ action: "confirm", quoteId: q.quoteId, confirmation: "YES" });
  saveRules(settings);
  const q = await quote();
  assert.equal(q.customer, "TEST1");
  saveRules({ ...settings, pickup: "West gate" });
  assert.equal((await confirm(q)).ok, false);
  assert.equal(order, undefined);
  assert.ok((await confirm(await quote())).ok);
  assert.equal(order.pickup, "West gate");
  assert.equal(order.customer, "TEST1");
});

test("deployment is explicit, secret-free in exports, and safely handles a rejected key", async t => {
  const calls = t.mock.method(globalThis, "fetch", async () =>
    new Response("private provider diagnostic", { status: 401 }));
  assert.equal((await deployAgent(agent())).ok, false);
  write("relay", base);
  assert.equal((await deployAgent({ revision: agent().revision })).ok, false);
  assert.equal((await deployAgent({ ...agent(), revision: "old" })).ok, false);
  assert.equal(calls.mock.callCount(), 0);
  const result = await deployAgent(agent());
  assert.match(result.message, /401/);
  assert.doesNotMatch(result.message, /diagnostic/);
  assert.equal(read("deployment"), null);
  assert.equal(calls.mock.callCount(), 1);
});

test("deploy once with private credentials and never persist the Bolna API key", async t => {
  write("relay", base);
  const apiKey = agent().apiKey;
  const calls = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://api.bolna.ai/v2/agent");
    assert.equal(init.method, "POST");
    assert.equal(init.redirect, "error");
    assert.ok(init.headers.Authorization === "Bearer " + apiKey);
    assert.ok(!init.body.includes(apiKey));
    const api = JSON.parse(init.body).agent_config.tasks[0].tools_config.api_tools;
    assert.ok(api.tools_params.shop.api_token === "Bearer " + read("key"));
    return Response.json({ agent_id: "agent-test", state: "created" }, { status: 201 });
  });
  const results = await Promise.all([deployAgent(agent()), deployAgent(agent())]);
  assert.equal(results.filter(r => r.ok).length, 1);
  assert.equal(agentState().deployment.id, "agent-test");
  assert.equal((await deployAgent(agent())).ok, false);
  assert.equal(calls.mock.callCount(), 1);
  const publicState = JSON.stringify([downloadAgent(), agentState(), results]);
  assert.ok(!publicState.includes(read("key")) && !publicState.includes(apiKey));
  assert.ok(!JSON.stringify(db.prepare("SELECT v FROM kv").all()).includes(apiKey));
});

test("ambiguous network failures never automatically retry a create", async t => {
  db.prepare("DELETE FROM kv WHERE k='deployment'").run();
  write("relay", base);
  const calls = t.mock.method(globalThis, "fetch", async () => { throw Error("timeout"); });
  assert.equal((await deployAgent(agent())).ok, false);
  assert.equal(agentState().deployment.status, "unknown");
  assert.equal((await deployAgent(agent())).ok, false);
  assert.equal(calls.mock.callCount(), 1);
});
